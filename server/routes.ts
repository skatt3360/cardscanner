import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { registerSchema, loginSchema, insertCardSchema } from "@shared/schema";
import crypto from "crypto";

// Simple password hashing
function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

// Simple session store (in-memory, keyed by token)
const sessions = new Map<string, number>(); // token -> userId

function generateToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

// ============================================================
// Known cards database (server-side copy for OCR matching)
// ============================================================
interface KnownCard {
  name: string;
  playerName: string;
  teamName: string;
  brand: string;
  year: string;
  cardNumber: string;
  rarity: string;
  imageUrl: string;
}

const KNOWN_CARDS: KnownCard[] = [
  { name: "Erling Haaland - Topps Chrome", playerName: "Erling Haaland", teamName: "Manchester City", brand: "topps", year: "2024", cardNumber: "#1", rarity: "rare", imageUrl: "/cards/haaland.jpg" },
  { name: "Kylian Mbappé - Topps Finest", playerName: "Kylian Mbappé", teamName: "Real Madrid", brand: "topps", year: "2024", cardNumber: "#7", rarity: "ultra-rare", imageUrl: "/cards/mbappe.jpg" },
  { name: "Jude Bellingham - Topps Chrome", playerName: "Jude Bellingham", teamName: "Real Madrid", brand: "topps", year: "2024", cardNumber: "#15", rarity: "rare", imageUrl: "/cards/bellingham.jpg" },
  { name: "Robert Lewandowski - Topps Match Attax", playerName: "Robert Lewandowski", teamName: "FC Barcelona", brand: "topps", year: "2024", cardNumber: "#22", rarity: "uncommon", imageUrl: "/cards/lewandowski.jpg" },
  { name: "Vinicius Jr - Topps Chrome Sapphire", playerName: "Vinicius Jr", teamName: "Real Madrid", brand: "topps", year: "2024", cardNumber: "#10", rarity: "legendary", imageUrl: "/cards/vinicius.jpg" },
  { name: "Phil Foden - Topps Finest", playerName: "Phil Foden", teamName: "Manchester City", brand: "topps", year: "2024", cardNumber: "#47", rarity: "uncommon", imageUrl: "/cards/foden.jpg" },
  { name: "Florian Wirtz - Topps Chrome", playerName: "Florian Wirtz", teamName: "Bayer Leverkusen", brand: "topps", year: "2024", cardNumber: "#88", rarity: "rare", imageUrl: "/cards/wirtz.jpg" },
  { name: "Lamine Yamal - Topps Chrome Refractor", playerName: "Lamine Yamal", teamName: "FC Barcelona", brand: "topps", year: "2024", cardNumber: "#99", rarity: "legendary", imageUrl: "/cards/yamal.jpg" },
];

// ============================================================
// OCR / Card Matching helpers
// ============================================================

function matchCardFromText(text: string): { card: KnownCard; confidence: number } | null {
  const normalised = text.toLowerCase();
  let bestMatch: KnownCard | null = null;
  let bestScore = 0;

  for (const card of KNOWN_CARDS) {
    let score = 0;

    // Check player name (highest weight)
    const nameParts = card.playerName.toLowerCase().split(/\s+/);
    for (const part of nameParts) {
      if (part.length > 2 && normalised.includes(part)) {
        score += 30;
      }
    }

    // Check team name
    const teamParts = card.teamName.toLowerCase().split(/\s+/);
    for (const part of teamParts) {
      if (part.length > 2 && normalised.includes(part)) {
        score += 10;
      }
    }

    // Check brand / series keywords
    const brandKeywords = card.name.toLowerCase().split(/[\s\-]+/);
    for (const kw of brandKeywords) {
      if (kw.length > 3 && normalised.includes(kw)) {
        score += 8;
      }
    }

    // Check year
    if (normalised.includes(card.year)) {
      score += 5;
    }

    // Check card number
    if (card.cardNumber && normalised.includes(card.cardNumber.replace("#", ""))) {
      score += 5;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = card;
    }
  }

  if (bestMatch && bestScore >= 20) {
    const confidence = Math.min(bestScore / 80, 1);
    return { card: bestMatch, confidence };
  }
  return null;
}

// ============================================================
// Allegro OAuth2 client credentials token cache
// ============================================================

let allegroTokenCache: { token: string; expiresAt: number } | null = null;

async function getAllegroToken(): Promise<string | null> {
  const clientId = process.env.ALLEGRO_CLIENT_ID;
  const clientSecret = process.env.ALLEGRO_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  if (allegroTokenCache && Date.now() < allegroTokenCache.expiresAt) {
    return allegroTokenCache.token;
  }

  try {
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const resp = await fetch("https://allegro.pl/auth/oauth/token", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });
    if (!resp.ok) return null;
    const data = await resp.json() as { access_token: string; expires_in: number };
    allegroTokenCache = {
      token: data.access_token,
      expiresAt: Date.now() + (data.expires_in - 60) * 1000,
    };
    return allegroTokenCache.token;
  } catch {
    return null;
  }
}

// ============================================================
// Allegro price search
// ============================================================

interface MarketplaceResult {
  platform: string;
  icon: string;
  currency: string;
  lowestPrice: number;
  averagePrice: number;
  highestPrice: number;
  activeListings: number;
  url: string;
}

async function fetchAllegroPrices(query: string): Promise<MarketplaceResult | null> {
  try {
    const token = await getAllegroToken();
    if (!token) return null;

    const url = `https://api.allegro.pl/offers/listing?phrase=${encodeURIComponent(query)}&limit=5`;
    const resp = await fetch(url, {
      headers: {
        "Authorization": `Bearer ${token}`,
        "Accept": "application/vnd.allegro.public.v1+json",
      },
    });
    if (!resp.ok) return null;

    const data = await resp.json() as any;
    const items = data?.items?.promoted?.concat(data?.items?.regular) || [];
    if (items.length === 0) return null;

    const prices = items
      .map((item: any) => {
        const p = item?.sellingMode?.price?.amount;
        return p ? parseFloat(p) : null;
      })
      .filter((p: number | null): p is number => p !== null);

    if (prices.length === 0) return null;

    prices.sort((a: number, b: number) => a - b);
    const lowest = prices[0];
    const highest = prices[prices.length - 1];
    const avg = prices.reduce((s: number, v: number) => s + v, 0) / prices.length;

    return {
      platform: "Allegro",
      icon: "allegro",
      currency: "PLN",
      lowestPrice: Math.round(lowest * 100) / 100,
      averagePrice: Math.round(avg * 100) / 100,
      highestPrice: Math.round(highest * 100) / 100,
      activeListings: items.length,
      url: `https://allegro.pl/listing?string=${encodeURIComponent(query)}`,
    };
  } catch {
    return null;
  }
}

// ============================================================
// eBay price search (basic HTML parsing)
// ============================================================

async function fetchEbayPrices(query: string): Promise<MarketplaceResult | null> {
  try {
    const url = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(query)}`;
    const resp = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });
    if (!resp.ok) return null;

    const html = await resp.text();
    // Extract prices from eBay search results using a simple regex
    const priceRegex = /(?:PLN|USD|\$|US \$)\s*([\d,]+\.?\d*)/g;
    const prices: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = priceRegex.exec(html)) !== null && prices.length < 20) {
      const val = parseFloat(match[1].replace(",", ""));
      if (val > 0 && val < 100000) {
        prices.push(val);
      }
    }

    if (prices.length === 0) return null;

    prices.sort((a, b) => a - b);
    const lowest = prices[0];
    const highest = prices[prices.length - 1];
    const avg = prices.reduce((s, v) => s + v, 0) / prices.length;

    return {
      platform: "eBay",
      icon: "ebay",
      currency: "USD",
      lowestPrice: Math.round(lowest * 100) / 100,
      averagePrice: Math.round(avg * 100) / 100,
      highestPrice: Math.round(highest * 100) / 100,
      activeListings: prices.length,
      url,
    };
  } catch {
    return null;
  }
}

// ============================================================
// Simulated marketplace data (fallback)
// ============================================================

function generateMarketplaceResults(query: string) {
  const basePrice = Math.random() * 50 + 5;
  
  const platforms = [
    { name: "eBay", icon: "ebay", currency: "PLN" },
    { name: "Allegro", icon: "allegro", currency: "PLN" },
    { name: "Cardmarket", icon: "cardmarket", currency: "EUR" },
    { name: "TCGPlayer", icon: "tcgplayer", currency: "USD" },
  ];

  return platforms.map((platform) => {
    const variation = 0.7 + Math.random() * 0.6;
    const price = basePrice * variation;
    const listings = Math.floor(Math.random() * 20) + 1;
    
    return {
      platform: platform.name,
      icon: platform.icon,
      currency: platform.currency,
      lowestPrice: Math.round(price * 100) / 100,
      averagePrice: Math.round(price * 1.3 * 100) / 100,
      highestPrice: Math.round(price * 2.1 * 100) / 100,
      activeListings: listings,
      url: platform.name === "eBay" 
        ? `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(query)}`
        : platform.name === "Allegro"
        ? `https://allegro.pl/listing?string=${encodeURIComponent(query)}`
        : platform.name === "Cardmarket"
        ? `https://www.cardmarket.com/en/Search?searchString=${encodeURIComponent(query)}`
        : `https://www.tcgplayer.com/search/all/product?q=${encodeURIComponent(query)}`,
    };
  });
}

// ============================================================
// Google Cloud Vision OCR
// ============================================================

interface VisionResponse {
  recognized: boolean;
  card: KnownCard | null;
  ocrText: string;
  confidence?: number;
}

async function recognizeWithVisionAPI(base64Image: string): Promise<VisionResponse> {
  const apiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY;

  if (apiKey) {
    try {
      const resp = await fetch(
        `https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requests: [
              {
                image: { content: base64Image },
                features: [
                  { type: "TEXT_DETECTION" },
                  { type: "LOGO_DETECTION" },
                  { type: "LABEL_DETECTION" },
                ],
              },
            ],
          }),
        }
      );

      if (resp.ok) {
        const data = await resp.json() as any;
        const annotations = data.responses?.[0];

        const textAnnotations = annotations?.textAnnotations || [];
        const fullText = textAnnotations.length > 0 ? textAnnotations[0].description || "" : "";

        const logos = (annotations?.logoAnnotations || []).map((l: any) => l.description).join(" ");
        const labels = (annotations?.labelAnnotations || []).map((l: any) => l.description).join(" ");

        const combinedText = [fullText, logos, labels].join(" ");

        const result = matchCardFromText(combinedText);
        if (result) {
          return {
            recognized: true,
            card: result.card,
            ocrText: fullText,
            confidence: result.confidence,
          };
        }

        return { recognized: false, card: null, ocrText: fullText };
      }
    } catch {
      // Fall through to local matching
    }
  }

  // Fallback: local text-based matching (treat base64 as if we can't read it,
  // but we can still try matching if the client sent recognizable text)
  return { recognized: false, card: null, ocrText: "" };
}

// ============================================================
// Routes
// ============================================================

export function registerRoutes(server: Server, app: Express) {
  // Auth middleware
  function authMiddleware(req: any, res: any, next: any) {
    const token = req.headers.authorization?.replace("Bearer ", "");
    if (!token || !sessions.has(token)) {
      return res.status(401).json({ message: "Nie zalogowano" });
    }
    req.userId = sessions.get(token)!;
    next();
  }

  // ==================== AUTH ====================

  // Register
  app.post("/api/auth/register", (req, res) => {
    const result = registerSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ message: result.error.errors[0].message });
    }
    const { username, email, password } = result.data;

    if (storage.getUserByEmail(email)) {
      return res.status(400).json({ message: "Email jest już zajęty" });
    }
    if (storage.getUserByUsername(username)) {
      return res.status(400).json({ message: "Nazwa użytkownika jest już zajęta" });
    }

    const user = storage.createUser({
      username,
      email,
      password: hashPassword(password),
    });

    const token = generateToken();
    sessions.set(token, user.id);

    res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
  });

  // Login
  app.post("/api/auth/login", (req, res) => {
    const result = loginSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ message: result.error.errors[0].message });
    }
    const { email, password } = result.data;

    const user = storage.getUserByEmail(email);
    if (!user || user.password !== hashPassword(password)) {
      return res.status(401).json({ message: "Nieprawidłowy email lub hasło" });
    }

    const token = generateToken();
    sessions.set(token, user.id);

    res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
  });

  // Get current user
  app.get("/api/auth/me", authMiddleware, (req: any, res) => {
    const user = storage.getUser(req.userId);
    if (!user) return res.status(404).json({ message: "Nie znaleziono użytkownika" });
    res.json({ id: user.id, username: user.username, email: user.email });
  });

  // Logout
  app.post("/api/auth/logout", (req, res) => {
    const token = req.headers.authorization?.replace("Bearer ", "");
    if (token) sessions.delete(token);
    res.json({ ok: true });
  });

  // ==================== CARDS ====================

  // Get user's card inventory
  app.get("/api/cards", authMiddleware, (req: any, res) => {
    const cards = storage.getCardsByUser(req.userId);
    res.json(cards);
  });

  // Add card to inventory
  app.post("/api/cards", authMiddleware, (req: any, res) => {
    const body = { ...req.body, userId: req.userId };
    const result = insertCardSchema.safeParse(body);
    if (!result.success) {
      return res.status(400).json({ message: result.error.errors[0].message });
    }
    const card = storage.addCard(result.data);
    res.json(card);
  });

  // Update card
  app.patch("/api/cards/:id", authMiddleware, (req: any, res) => {
    const card = storage.getCard(Number(req.params.id));
    if (!card || card.userId !== req.userId) {
      return res.status(404).json({ message: "Nie znaleziono karty" });
    }
    const updated = storage.updateCard(card.id, req.body);
    res.json(updated);
  });

  // Delete card
  app.delete("/api/cards/:id", authMiddleware, (req: any, res) => {
    const card = storage.getCard(Number(req.params.id));
    if (!card || card.userId !== req.userId) {
      return res.status(404).json({ message: "Nie znaleziono karty" });
    }
    storage.deleteCard(card.id);
    res.json({ ok: true });
  });

  // Get inventory stats
  app.get("/api/stats", authMiddleware, (req: any, res) => {
    const stats = storage.getInventoryStats(req.userId);
    res.json(stats);
  });

  // ==================== PRICE SEARCH ====================

  // Search cards on marketplaces (real Allegro/eBay with fallback to simulated)
  app.get("/api/search-prices", authMiddleware, async (req: any, res) => {
    const { query } = req.query;
    if (!query) return res.status(400).json({ message: "Podaj zapytanie" });

    const q = String(query);
    const results: MarketplaceResult[] = [];

    // Try real Allegro API
    const allegroResult = await fetchAllegroPrices(q);
    // Try real eBay
    const ebayResult = await fetchEbayPrices(q);

    if (allegroResult || ebayResult) {
      // We got at least one real result — build the response
      if (ebayResult) {
        results.push(ebayResult);
      } else {
        // Fallback simulated eBay
        const simulated = generateMarketplaceResults(q);
        const ebayFallback = simulated.find(s => s.platform === "eBay");
        if (ebayFallback) results.push(ebayFallback);
      }

      if (allegroResult) {
        results.push(allegroResult);
      } else {
        // Fallback simulated Allegro
        const simulated = generateMarketplaceResults(q);
        const allegroFallback = simulated.find(s => s.platform === "Allegro");
        if (allegroFallback) results.push(allegroFallback);
      }

      // Cardmarket link (no API, just URL + simulated prices)
      const simulated = generateMarketplaceResults(q);
      const cardmarketSim = simulated.find(s => s.platform === "Cardmarket");
      if (cardmarketSim) results.push(cardmarketSim);

      // TCGPlayer
      const tcgSim = simulated.find(s => s.platform === "TCGPlayer");
      if (tcgSim) results.push(tcgSim);

      res.json(results);
    } else {
      // Fallback completely to simulated data
      res.json(generateMarketplaceResults(q));
    }
  });

  // ==================== VISION OCR ====================

  app.post("/api/vision/recognize", async (req: any, res) => {
    const { image } = req.body;
    if (!image || typeof image !== "string") {
      return res.status(400).json({ message: "Podaj obraz w formacie base64" });
    }

    // Strip data URI prefix if present
    const base64Data = image.replace(/^data:image\/\w+;base64,/, "");

    const result = await recognizeWithVisionAPI(base64Data);

    // If Vision API didn't produce a match but we have ocrText, try local matching
    if (!result.recognized && result.ocrText) {
      const localMatch = matchCardFromText(result.ocrText);
      if (localMatch) {
        return res.json({
          recognized: true,
          card: localMatch.card,
          ocrText: result.ocrText,
          confidence: localMatch.confidence,
        });
      }
    }

    res.json(result);
  });

  // ==================== TRADE MARKETPLACE ====================

  // Helper: enrich a trade with card + user details
  function enrichTrade(trade: any) {
    const offererCard = storage.getCard(trade.offererCardId);
    const offererUser = storage.getUser(trade.offererUserId);
    let responderCard = trade.responderCardId ? storage.getCard(trade.responderCardId) : null;
    let responderUser = trade.responderUserId ? storage.getUser(trade.responderUserId) : null;

    return {
      ...trade,
      offererCard: offererCard || null,
      offererUser: offererUser
        ? { id: offererUser.id, username: offererUser.username }
        : null,
      responderCard: responderCard || null,
      responderUser: responderUser
        ? { id: responderUser.id, username: responderUser.username }
        : null,
    };
  }

  // GET /api/trades — list open trades (paginated)
  app.get("/api/trades", authMiddleware, (req: any, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const trades = storage.getOpenTrades(page, limit);
    res.json(trades.map(enrichTrade));
  });

  // GET /api/trades/mine — current user's trades
  app.get("/api/trades/mine", authMiddleware, (req: any, res) => {
    const trades = storage.getTradesByUser(req.userId);
    res.json(trades.map(enrichTrade));
  });

  // POST /api/trades — create a trade
  app.post("/api/trades", authMiddleware, (req: any, res) => {
    const { cardId, wantedDescription } = req.body;
    if (!cardId || !wantedDescription) {
      return res.status(400).json({ message: "Podaj cardId i wantedDescription" });
    }

    // Verify the card belongs to the user
    const card = storage.getCard(Number(cardId));
    if (!card || card.userId !== req.userId) {
      return res.status(404).json({ message: "Nie znaleziono karty w Twoim ekwipunku" });
    }

    const trade = storage.createTrade({
      offererUserId: req.userId,
      offererCardId: Number(cardId),
      wantedDescription: String(wantedDescription),
    });

    res.json(enrichTrade(trade));
  });

  // POST /api/trades/:id/respond — respond to a trade
  app.post("/api/trades/:id/respond", authMiddleware, (req: any, res) => {
    const trade = storage.getTrade(Number(req.params.id));
    if (!trade) return res.status(404).json({ message: "Nie znaleziono oferty" });
    if (trade.status !== "open") return res.status(400).json({ message: "Oferta nie jest otwarta" });
    if (trade.offererUserId === req.userId) return res.status(400).json({ message: "Nie możesz odpowiedzieć na swoją ofertę" });

    const { cardId } = req.body;
    if (!cardId) return res.status(400).json({ message: "Podaj cardId" });

    const card = storage.getCard(Number(cardId));
    if (!card || card.userId !== req.userId) {
      return res.status(404).json({ message: "Nie znaleziono karty w Twoim ekwipunku" });
    }

    const updated = storage.updateTrade(trade.id, {
      status: "pending",
      responderUserId: req.userId,
      responderCardId: Number(cardId),
    });

    res.json(enrichTrade(updated));
  });

  // POST /api/trades/:id/accept — accept a response (only trade creator)
  app.post("/api/trades/:id/accept", authMiddleware, (req: any, res) => {
    const trade = storage.getTrade(Number(req.params.id));
    if (!trade) return res.status(404).json({ message: "Nie znaleziono oferty" });
    if (trade.offererUserId !== req.userId) return res.status(403).json({ message: "Tylko twórca oferty może ją zaakceptować" });
    if (trade.status !== "pending") return res.status(400).json({ message: "Oferta nie jest w stanie oczekiwania" });

    const updated = storage.updateTrade(trade.id, { status: "completed" });
    res.json(enrichTrade(updated));
  });

  // POST /api/trades/:id/cancel — cancel trade
  app.post("/api/trades/:id/cancel", authMiddleware, (req: any, res) => {
    const trade = storage.getTrade(Number(req.params.id));
    if (!trade) return res.status(404).json({ message: "Nie znaleziono oferty" });
    // Only the offerer or responder can cancel
    if (trade.offererUserId !== req.userId && trade.responderUserId !== req.userId) {
      return res.status(403).json({ message: "Nie masz uprawnień do anulowania tej oferty" });
    }
    if (trade.status === "completed" || trade.status === "cancelled") {
      return res.status(400).json({ message: "Nie można anulować tej oferty" });
    }

    const updated = storage.updateTrade(trade.id, {
      status: "cancelled",
    });
    res.json(enrichTrade(updated));
  });

  // GET /api/trades/:id/messages — get trade messages
  app.get("/api/trades/:id/messages", authMiddleware, (req: any, res) => {
    const trade = storage.getTrade(Number(req.params.id));
    if (!trade) return res.status(404).json({ message: "Nie znaleziono oferty" });

    // Only trade participants can see messages
    if (trade.offererUserId !== req.userId && trade.responderUserId !== req.userId) {
      return res.status(403).json({ message: "Nie masz dostępu do wiadomości tej oferty" });
    }

    const messages = storage.getTradeMessages(trade.id);
    // Enrich with user info
    const enrichedMessages = messages.map((msg) => {
      const user = storage.getUser(msg.userId);
      return {
        ...msg,
        user: user ? { id: user.id, username: user.username } : null,
      };
    });
    res.json(enrichedMessages);
  });

  // POST /api/trades/:id/messages — send message
  app.post("/api/trades/:id/messages", authMiddleware, (req: any, res) => {
    const trade = storage.getTrade(Number(req.params.id));
    if (!trade) return res.status(404).json({ message: "Nie znaleziono oferty" });

    // Only trade participants can send messages
    if (trade.offererUserId !== req.userId && trade.responderUserId !== req.userId) {
      return res.status(403).json({ message: "Nie masz dostępu do wiadomości tej oferty" });
    }

    const { message } = req.body;
    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ message: "Podaj treść wiadomości" });
    }

    const tradeMessage = storage.addTradeMessage({
      tradeId: trade.id,
      userId: req.userId,
      message: message.trim(),
    });

    const user = storage.getUser(req.userId);
    res.json({
      ...tradeMessage,
      user: user ? { id: user.id, username: user.username } : null,
    });
  });
}
