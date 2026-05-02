import { Router } from "express";
import { db } from "@workspace/db";
import { conversations, messages, authUsers } from "@workspace/db";
import { eq, desc, and } from "drizzle-orm";
import { openai } from "@workspace/integrations-openai-ai-server";
import { z } from "zod";
import { getSystemPrompt } from "../admin/index";

const router = Router();

async function requireAuth(req: any, res: any): Promise<string | null> {
  const userId = req.session?.userId;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return null;
  }
  return userId;
}

async function checkUserLimits(userId: string, req: any, res: any): Promise<boolean> {
  const [user] = await db.select().from(authUsers).where(eq(authUsers.id, userId)).limit(1);
  if (!user) {
    res.status(401).json({ error: "User not found" });
    return false;
  }
  if (user.isBanned) {
    res.status(403).json({ error: "BANNED", message: "Ai fost banat. Contactează adminul. 🚫" });
    return false;
  }

  const today = new Date().toISOString().split("T")[0];
  const isSameDay = user.todayDate === today;
  const todayCount = isSameDay ? user.todayMessages : 0;

  if (user.isGuest) {
    const [limitRow] = await db.select().from(authUsers).where(eq(authUsers.id, userId)).limit(1);
    const guestLimit = limitRow?.guestDailyLimit ?? 10;
    if (todayCount >= guestLimit) {
      res.status(429).json({ error: "GUEST_LIMIT", message: "Ai atins limita de guest. Înregistrează-te pentru mai multe mesaje! 🔓" });
      return false;
    }
  } else if (user.dailyLimit > 0 && todayCount >= user.dailyLimit) {
    res.status(429).json({ error: "LIMIT", message: "Ai atins limita zilnică. 💤" });
    return false;
  }

  return true;
}

async function incrementMessages(userId: string) {
  const today = new Date().toISOString().split("T")[0];
  const [user] = await db.select().from(authUsers).where(eq(authUsers.id, userId)).limit(1);
  if (!user) return;
  const isSameDay = user.todayDate === today;
  await db.update(authUsers).set({
    totalMessages: user.totalMessages + 1,
    todayMessages: isSameDay ? user.todayMessages + 1 : 1,
    todayDate: today,
    lastSeen: new Date(),
  }).where(eq(authUsers.id, userId));
}

router.get("/conversations", async (req, res) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  try {
    const result = await db.select().from(conversations)
      .where(and(eq(conversations.userId, userId), eq(conversations.isIncognito, false)))
      .orderBy(desc(conversations.createdAt));
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Failed to list conversations");
    res.status(500).json({ error: "Failed to list conversations" });
  }
});

router.post("/conversations", async (req, res) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  try {
    const body = z.object({ title: z.string(), isIncognito: z.boolean().optional() }).parse(req.body);
    const [convo] = await db.insert(conversations).values({
      title: body.title,
      userId,
      isIncognito: body.isIncognito ?? false,
    }).returning();
    res.status(201).json(convo);
  } catch (err) {
    req.log.error({ err }, "Failed to create conversation");
    res.status(500).json({ error: "Failed to create conversation" });
  }
});

router.get("/conversations/:id", async (req, res) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  try {
    const id = parseInt(req.params.id, 10);
    const [convo] = await db.select().from(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
    if (!convo) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    const msgs = await db.select().from(messages).where(eq(messages.conversationId, id)).orderBy(messages.createdAt);
    res.json({ ...convo, messages: msgs });
  } catch (err) {
    req.log.error({ err }, "Failed to get conversation");
    res.status(500).json({ error: "Failed to get conversation" });
  }
});

router.delete("/conversations/:id", async (req, res) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  try {
    const id = parseInt(req.params.id, 10);
    await db.delete(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Failed to delete conversation");
    res.status(500).json({ error: "Failed to delete conversation" });
  }
});

router.post("/conversations/:id/messages", async (req, res) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;

  const canProceed = await checkUserLimits(userId, req, res);
  if (!canProceed) return;

  try {
    const id = parseInt(req.params.id, 10);
    const body = z.object({ content: z.string() }).parse(req.body);

    const [convo] = await db.select().from(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
    if (!convo) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    const [user] = await db.select().from(authUsers).where(eq(authUsers.id, userId)).limit(1);
    const isIncognito = convo.isIncognito;

    if (!isIncognito) {
      await db.insert(messages).values({ conversationId: id, role: "user", content: body.content });
    }

    const history = isIncognito
      ? [{ role: "user" as const, content: body.content }]
      : await db.select().from(messages).where(eq(messages.conversationId, id)).orderBy(messages.createdAt)
          .then(rows => rows.map(m => ({ role: m.role as "user" | "assistant", content: m.content })));

    let systemPrompt = await getSystemPrompt();
    if (user?.userMemory) {
      systemPrompt += `\n\nCe știi despre acest user: ${user.userMemory}`;
    }
    if (user?.displayName) {
      systemPrompt += `\n\nNumel userului este: ${user.displayName}`;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    let fullResponse = "";
    const stream = await openai.chat.completions.create({
      model: "gpt-5.1",
      max_completion_tokens: 8192,
      messages: [{ role: "system", content: systemPrompt }, ...history],
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        fullResponse += content;
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    if (!isIncognito) {
      await db.insert(messages).values({ conversationId: id, role: "assistant", content: fullResponse });
    }

    await incrementMessages(userId);

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    req.log.error({ err }, "Failed to send message");
    if (!res.headersSent) {
      res.status(500).json({ error: "Failed to send message" });
    } else {
      res.write(`data: ${JSON.stringify({ error: "Stream error" })}\n\n`);
      res.end();
    }
  }
});

export default router;
