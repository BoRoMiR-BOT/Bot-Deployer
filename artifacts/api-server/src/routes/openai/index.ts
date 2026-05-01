import { Router } from "express";
import { db } from "@workspace/db";
import { conversations, messages, appUsers } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { openai } from "@workspace/integrations-openai-ai-server";
import { CreateConversationBody, SendMessageBody, GetConversationParams, DeleteConversationParams } from "@workspace/api-zod";
import { z } from "zod";
import { getSystemPrompt } from "../admin/index";

const router = Router();

async function trackUser(userId: string, ip: string): Promise<{ isBanned: boolean; overLimit: boolean }> {
  if (!userId) return { isBanned: false, overLimit: false };

  const today = new Date().toISOString().split("T")[0];

  const existing = await db.select().from(appUsers).where(eq(appUsers.userId, userId)).limit(1);

  if (existing.length === 0) {
    await db.insert(appUsers).values({
      userId,
      ip,
      todayDate: today,
      todayMessages: 0,
      totalMessages: 0,
      isBanned: false,
      dailyLimit: 0,
      note: "",
    }).onConflictDoNothing();
    return { isBanned: false, overLimit: false };
  }

  const user = existing[0];
  return {
    isBanned: user.isBanned,
    overLimit: user.dailyLimit > 0 && (user.todayDate === today ? user.todayMessages >= user.dailyLimit : false),
  };
}

async function incrementUserMessages(userId: string): Promise<void> {
  if (!userId) return;
  const today = new Date().toISOString().split("T")[0];
  const existing = await db.select().from(appUsers).where(eq(appUsers.userId, userId)).limit(1);
  if (existing.length === 0) return;
  const user = existing[0];
  const isSameDay = user.todayDate === today;
  await db.update(appUsers).set({
    lastSeen: new Date(),
    totalMessages: user.totalMessages + 1,
    todayMessages: isSameDay ? user.todayMessages + 1 : 1,
    todayDate: today,
  }).where(eq(appUsers.userId, userId));
}

async function updateUserIp(userId: string, ip: string): Promise<void> {
  if (!userId) return;
  await db.update(appUsers).set({ ip, lastSeen: new Date() }).where(eq(appUsers.userId, userId));
}

router.get("/conversations", async (req, res) => {
  try {
    const result = await db.select().from(conversations).orderBy(desc(conversations.createdAt));
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Failed to list conversations");
    res.status(500).json({ error: "Failed to list conversations" });
  }
});

router.post("/conversations", async (req, res) => {
  try {
    const body = CreateConversationBody.parse(req.body);
    const [convo] = await db.insert(conversations).values({ title: body.title }).returning();
    res.status(201).json(convo);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors });
      return;
    }
    req.log.error({ err }, "Failed to create conversation");
    res.status(500).json({ error: "Failed to create conversation" });
  }
});

router.get("/conversations/:id", async (req, res) => {
  try {
    const { id } = GetConversationParams.parse({ id: req.params.id });
    const [convo] = await db.select().from(conversations).where(eq(conversations.id, id));
    if (!convo) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    const msgs = await db.select().from(messages).where(eq(messages.conversationId, id)).orderBy(messages.createdAt);
    res.json({ ...convo, messages: msgs });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors });
      return;
    }
    req.log.error({ err }, "Failed to get conversation");
    res.status(500).json({ error: "Failed to get conversation" });
  }
});

router.delete("/conversations/:id", async (req, res) => {
  try {
    const { id } = DeleteConversationParams.parse({ id: req.params.id });
    await db.delete(conversations).where(eq(conversations.id, id));
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Failed to delete conversation");
    res.status(500).json({ error: "Failed to delete conversation" });
  }
});

router.post("/conversations/:id/messages", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const body = SendMessageBody.parse(req.body);

    const userId = (req.headers["x-user-id"] as string) ?? "";
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ?? req.socket.remoteAddress ?? "";

    if (userId) {
      const { isBanned, overLimit } = await trackUser(userId, ip);
      if (isBanned) {
        res.status(403).json({ error: "BANNED", message: "Ai fost banat. Contact admin." });
        return;
      }
      if (overLimit) {
        res.status(429).json({ error: "LIMIT", message: "Ai atins limita zilnică de mesaje." });
        return;
      }
      await updateUserIp(userId, ip);
    }

    const [convo] = await db.select().from(conversations).where(eq(conversations.id, id));
    if (!convo) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    await db.insert(messages).values({ conversationId: id, role: "user", content: body.content });

    const history = await db.select().from(messages).where(eq(messages.conversationId, id)).orderBy(messages.createdAt);
    const chatMessages = history.map((m) => ({ role: m.role as "user" | "assistant" | "system", content: m.content }));

    const systemPrompt = await getSystemPrompt();

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    let fullResponse = "";
    const stream = await openai.chat.completions.create({
      model: "gpt-5.1",
      max_completion_tokens: 8192,
      messages: [{ role: "system", content: systemPrompt }, ...chatMessages],
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        fullResponse += content;
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    await db.insert(messages).values({ conversationId: id, role: "assistant", content: fullResponse });
    if (userId) await incrementUserMessages(userId);

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors });
      return;
    }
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
