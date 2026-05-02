import { pgTable, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const authUsers = pgTable("auth_users", {
  id: text("id").primaryKey(),
  username: text("username").unique(),
  passwordHash: text("password_hash"),
  displayName: text("display_name").notNull().default(""),
  isAdmin: boolean("is_admin").notNull().default(false),
  isGuest: boolean("is_guest").notNull().default(false),
  isBanned: boolean("is_banned").notNull().default(false),
  dailyLimit: integer("daily_limit").notNull().default(0),
  guestDailyLimit: integer("guest_daily_limit").notNull().default(10),
  totalMessages: integer("total_messages").notNull().default(0),
  todayMessages: integer("today_messages").notNull().default(0),
  todayDate: text("today_date").notNull().default(""),
  userMemory: text("user_memory").notNull().default(""),
  note: text("note").notNull().default(""),
  rememberToken: text("remember_token"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  lastSeen: timestamp("last_seen", { withTimezone: true }).defaultNow().notNull(),
});

export const insertAuthUserSchema = createInsertSchema(authUsers).omit({ createdAt: true, lastSeen: true });
export type AuthUser = typeof authUsers.$inferSelect;
export type InsertAuthUser = z.infer<typeof insertAuthUserSchema>;
