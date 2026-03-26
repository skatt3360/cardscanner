import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  avatarUrl: text("avatar_url"),
  createdAt: text("created_at").notNull().default("datetime('now')"),
});

export const cards = sqliteTable("cards", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id),
  name: text("name").notNull(),
  brand: text("brand").notNull(), // "topps", "panini", etc.
  year: text("year"),
  playerName: text("player_name"),
  teamName: text("team_name"),
  cardNumber: text("card_number"),
  rarity: text("rarity").notNull().default("common"), // common, uncommon, rare, ultra-rare, legendary
  condition: text("condition").default("near-mint"), // poor, good, very-good, near-mint, mint
  estimatedValue: real("estimated_value"),
  imageUrl: text("image_url"),
  notes: text("notes"),
  addedAt: text("added_at").notNull().default("datetime('now')"),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  avatarUrl: true,
});

export const insertCardSchema = createInsertSchema(cards).omit({
  id: true,
  addedAt: true,
});

export const loginSchema = z.object({
  email: z.string().email("Podaj poprawny email"),
  password: z.string().min(6, "Hasło musi mieć min. 6 znaków"),
});

export const registerSchema = z.object({
  username: z.string().min(3, "Nazwa użytkownika musi mieć min. 3 znaki"),
  email: z.string().email("Podaj poprawny email"),
  password: z.string().min(6, "Hasło musi mieć min. 6 znaków"),
});

// Trades marketplace
export const trades = sqliteTable("trades", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  offererUserId: integer("offerer_user_id").notNull().references(() => users.id),
  offererCardId: integer("offerer_card_id").notNull().references(() => cards.id),
  wantedDescription: text("wanted_description").notNull(),
  status: text("status").notNull().default("open"), // open, pending, completed, cancelled
  responderUserId: integer("responder_user_id"),
  responderCardId: integer("responder_card_id"),
  createdAt: text("created_at").notNull().default("datetime('now')"),
});

export const tradeMessages = sqliteTable("trade_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tradeId: integer("trade_id").notNull().references(() => trades.id),
  userId: integer("user_id").notNull().references(() => users.id),
  message: text("message").notNull(),
  createdAt: text("created_at").notNull().default("datetime('now')"),
});

export const insertTradeSchema = createInsertSchema(trades).omit({
  id: true,
  createdAt: true,
  status: true,
  responderUserId: true,
  responderCardId: true,
});

export const insertTradeMessageSchema = createInsertSchema(tradeMessages).omit({
  id: true,
  createdAt: true,
});

export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Card = typeof cards.$inferSelect;
export type InsertCard = z.infer<typeof insertCardSchema>;
export type Trade = typeof trades.$inferSelect;
export type InsertTrade = z.infer<typeof insertTradeSchema>;
export type TradeMessage = typeof tradeMessages.$inferSelect;
export type InsertTradeMessage = z.infer<typeof insertTradeMessageSchema>;
