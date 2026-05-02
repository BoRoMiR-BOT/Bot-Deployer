import { Router } from "express";
import { db } from "@workspace/db";
import { authUsers } from "@workspace/db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { z } from "zod";

const router = Router();

const ADMIN_USERNAME = "ByteGhost";
const ADMIN_PASSWORD = "123";

function userToResponse(u: typeof authUsers.$inferSelect) {
  return {
    id: u.id,
    username: u.username ?? null,
    displayName: u.displayName,
    isAdmin: u.isAdmin,
    isGuest: u.isGuest,
    isBanned: u.isBanned,
    dailyLimit: u.dailyLimit,
    guestDailyLimit: u.guestDailyLimit,
    totalMessages: u.totalMessages,
    todayMessages: u.todayMessages,
    userMemory: u.userMemory,
  };
}

async function ensureAdminExists() {
  const existing = await db.select().from(authUsers).where(eq(authUsers.username, ADMIN_USERNAME)).limit(1);
  if (existing.length === 0) {
    const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await db.insert(authUsers).values({
      id: randomUUID(),
      username: ADMIN_USERNAME,
      passwordHash: hash,
      displayName: "ByteGhost 👻",
      isAdmin: true,
      isGuest: false,
    }).onConflictDoNothing();
  }
}

ensureAdminExists().catch(console.error);

router.get("/me", async (req, res) => {
  const userId = req.session?.userId;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const [user] = await db.select().from(authUsers).where(eq(authUsers.id, userId)).limit(1);
  if (!user) {
    req.session.destroy(() => {});
    res.status(401).json({ error: "Session expired" });
    return;
  }
  await db.update(authUsers).set({ lastSeen: new Date() }).where(eq(authUsers.id, userId));
  res.json(userToResponse(user));
});

router.post("/register", async (req, res) => {
  try {
    const body = z.object({
      username: z.string().min(3).max(30),
      password: z.string().min(3),
      displayName: z.string().min(1).max(40),
      rememberMe: z.boolean().optional(),
    }).parse(req.body);

    const existing = await db.select().from(authUsers).where(eq(authUsers.username, body.username)).limit(1);
    if (existing.length > 0) {
      res.status(409).json({ error: "Username already taken" });
      return;
    }

    const hash = await bcrypt.hash(body.password, 10);
    const [user] = await db.insert(authUsers).values({
      id: randomUUID(),
      username: body.username,
      passwordHash: hash,
      displayName: body.displayName,
      isAdmin: false,
      isGuest: false,
    }).returning();

    req.session.userId = user.id;
    req.session.isAdmin = false;
    req.session.isGuest = false;
    req.session.rememberMe = body.rememberMe ?? false;
    if (body.rememberMe) {
      req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000;
    }

    res.json(userToResponse(user));
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? "Invalid input" });
      return;
    }
    req.log.error({ err }, "Register error");
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/login", async (req, res) => {
  try {
    const body = z.object({
      username: z.string(),
      password: z.string(),
      rememberMe: z.boolean().optional(),
    }).parse(req.body);

    const [user] = await db.select().from(authUsers).where(eq(authUsers.username, body.username)).limit(1);
    if (!user || !user.passwordHash) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    const valid = await bcrypt.compare(body.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    if (user.isBanned) {
      res.status(403).json({ error: "Account banned" });
      return;
    }

    req.session.userId = user.id;
    req.session.isAdmin = user.isAdmin;
    req.session.isGuest = false;
    req.session.rememberMe = body.rememberMe ?? false;
    if (body.rememberMe) {
      req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000;
    }

    await db.update(authUsers).set({ lastSeen: new Date() }).where(eq(authUsers.id, user.id));
    res.json(userToResponse(user));
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? "Invalid input" });
      return;
    }
    req.log.error({ err }, "Login error");
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/guest", async (req, res) => {
  try {
    const body = z.object({
      displayName: z.string().min(1).max(30),
    }).parse(req.body);

    const [user] = await db.insert(authUsers).values({
      id: randomUUID(),
      username: null,
      passwordHash: null,
      displayName: body.displayName,
      isAdmin: false,
      isGuest: true,
      dailyLimit: 0,
    }).returning();

    req.session.userId = user.id;
    req.session.isAdmin = false;
    req.session.isGuest = true;
    req.session.rememberMe = false;

    res.json(userToResponse(user));
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors[0]?.message ?? "Invalid input" });
      return;
    }
    req.log.error({ err }, "Guest login error");
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("byteghost.sid");
    res.json({ ok: true });
  });
});

export default router;
