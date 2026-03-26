import {
  users, cards, trades, tradeMessages,
  type User, type InsertUser, type Card, type InsertCard,
  type Trade, type InsertTrade, type TradeMessage, type InsertTradeMessage,
} from "@shared/schema";
import { db } from "./db";
import { eq, and, or, desc } from "drizzle-orm";

export interface IStorage {
  // Users
  getUser(id: number): User | undefined;
  getUserByEmail(email: string): User | undefined;
  getUserByUsername(username: string): User | undefined;
  createUser(user: InsertUser): User;

  // Cards (inventory)
  getCardsByUser(userId: number): Card[];
  getCard(id: number): Card | undefined;
  addCard(card: InsertCard): Card;
  updateCard(id: number, data: Partial<InsertCard>): Card | undefined;
  deleteCard(id: number): void;
  getInventoryStats(userId: number): { totalCards: number; totalValue: number; rarityBreakdown: Record<string, number> };

  // Trades
  createTrade(trade: InsertTrade): Trade;
  getTrade(id: number): Trade | undefined;
  getOpenTrades(page: number, limit: number): Trade[];
  getTradesByUser(userId: number): Trade[];
  updateTrade(id: number, data: Partial<Trade>): Trade | undefined;
  deleteTrade(id: number): void;

  // Trade messages
  addTradeMessage(msg: InsertTradeMessage): TradeMessage;
  getTradeMessages(tradeId: number): TradeMessage[];
}

export class DatabaseStorage implements IStorage {
  getUser(id: number): User | undefined {
    return db.select().from(users).where(eq(users.id, id)).get();
  }

  getUserByEmail(email: string): User | undefined {
    return db.select().from(users).where(eq(users.email, email)).get();
  }

  getUserByUsername(username: string): User | undefined {
    return db.select().from(users).where(eq(users.username, username)).get();
  }

  createUser(user: InsertUser): User {
    return db.insert(users).values({
      ...user,
      createdAt: new Date().toISOString(),
    }).returning().get();
  }

  getCardsByUser(userId: number): Card[] {
    return db.select().from(cards).where(eq(cards.userId, userId)).all();
  }

  getCard(id: number): Card | undefined {
    return db.select().from(cards).where(eq(cards.id, id)).get();
  }

  addCard(card: InsertCard): Card {
    return db.insert(cards).values({
      ...card,
      addedAt: new Date().toISOString(),
    }).returning().get();
  }

  updateCard(id: number, data: Partial<InsertCard>): Card | undefined {
    return db.update(cards).set(data).where(eq(cards.id, id)).returning().get();
  }

  deleteCard(id: number): void {
    db.delete(cards).where(eq(cards.id, id)).run();
  }

  getInventoryStats(userId: number): { totalCards: number; totalValue: number; rarityBreakdown: Record<string, number> } {
    const userCards = this.getCardsByUser(userId);
    const totalCards = userCards.length;
    const totalValue = userCards.reduce((sum, c) => sum + (c.estimatedValue || 0), 0);
    const rarityBreakdown: Record<string, number> = {};
    for (const c of userCards) {
      rarityBreakdown[c.rarity] = (rarityBreakdown[c.rarity] || 0) + 1;
    }
    return { totalCards, totalValue, rarityBreakdown };
  }

  // --- Trades ---
  createTrade(trade: InsertTrade): Trade {
    return db.insert(trades).values({
      ...trade,
      status: "open",
      createdAt: new Date().toISOString(),
    }).returning().get();
  }

  getTrade(id: number): Trade | undefined {
    return db.select().from(trades).where(eq(trades.id, id)).get();
  }

  getOpenTrades(page: number, limit: number): Trade[] {
    const offset = (page - 1) * limit;
    return db.select().from(trades)
      .where(eq(trades.status, "open"))
      .orderBy(desc(trades.createdAt))
      .limit(limit)
      .offset(offset)
      .all();
  }

  getTradesByUser(userId: number): Trade[] {
    return db.select().from(trades)
      .where(
        or(
          eq(trades.offererUserId, userId),
          eq(trades.responderUserId, userId),
        )
      )
      .orderBy(desc(trades.createdAt))
      .all();
  }

  updateTrade(id: number, data: Partial<Trade>): Trade | undefined {
    return db.update(trades).set(data).where(eq(trades.id, id)).returning().get();
  }

  deleteTrade(id: number): void {
    db.delete(trades).where(eq(trades.id, id)).run();
  }

  // --- Trade messages ---
  addTradeMessage(msg: InsertTradeMessage): TradeMessage {
    return db.insert(tradeMessages).values({
      ...msg,
      createdAt: new Date().toISOString(),
    }).returning().get();
  }

  getTradeMessages(tradeId: number): TradeMessage[] {
    return db.select().from(tradeMessages)
      .where(eq(tradeMessages.tradeId, tradeId))
      .orderBy(tradeMessages.createdAt)
      .all();
  }
}

export const storage = new DatabaseStorage();
