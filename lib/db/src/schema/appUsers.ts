import { pgTable, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const appUsers = pgTable("app_users", {
  userId: text("user_id").primaryKey(),
  ip: text("ip").notNull().default(""),
  lastSeen: timestamp("last_seen", { withTimezone: true }).defaultNow().notNull(),
  totalMessages: integer("total_messages").notNull().default(0),
  todayMessages: integer("today_messages").notNull().default(0),
  todayDate: text("today_date").notNull().default(""),
  isBanned: boolean("is_banned").notNull().default(false),
  dailyLimit: integer("daily_limit").notNull().default(0),
  note: text("note").notNull().default(""),
});

export const insertAppUserSchema = createInsertSchema(appUsers).omit({ lastSeen: true });
export type AppUser = typeof appUsers.$inferSelect;
export type InsertAppUser = z.infer<typeof insertAppUserSchema>;
