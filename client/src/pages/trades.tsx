import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeftRight,
  Plus,
  Loader2,
  Search,
  MessageCircle,
  ImageIcon,
  Check,
  X,
} from "lucide-react";
import type { Card as CardType } from "@shared/schema";

// ------- Types -------

interface TradeUser {
  id: number;
  username: string;
}

interface EnrichedTrade {
  id: number;
  offererUserId: number;
  offererCardId: number;
  wantedDescription: string;
  status: string;
  responderUserId: number | null;
  responderCardId: number | null;
  createdAt: string;
  offererCard: CardType | null;
  offererUser: TradeUser | null;
  responderCard: CardType | null;
  responderUser: TradeUser | null;
}

// ------- Rarity config (shared with inventory) -------

const RARITY_CONFIG: Record<string, { label: string; bgClass: string }> = {
  common: { label: "Pospolita", bgClass: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20" },
  uncommon: { label: "Nieczęsta", bgClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  rare: { label: "Rzadka", bgClass: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  "ultra-rare": { label: "Ultra Rzadka", bgClass: "bg-purple-500/10 text-purple-400 border-purple-500/20" },
  legendary: { label: "Legendarna", bgClass: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
};

const STATUS_CONFIG: Record<string, { label: string; bgClass: string }> = {
  open: { label: "Otwarta", bgClass: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  pending: { label: "Oczekuje", bgClass: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  completed: { label: "Zakończona", bgClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  cancelled: { label: "Anulowana", bgClass: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20" },
};

// ------- Small card image component -------

function CardThumbnail({ src, alt }: { src?: string | null; alt: string }) {
  const [error, setError] = useState(false);
  if (!src || error) {
    return (
      <div className="w-12 h-16 rounded-lg bg-secondary/80 border border-border/50 flex items-center justify-center shrink-0">
        <ImageIcon className="w-4 h-4 text-muted-foreground/40" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className="w-12 h-16 rounded-lg object-cover border border-border/30 shrink-0 shadow-sm"
      onError={() => setError(true)}
    />
  );
}

// ------- Card selector for dialogs -------

function CardSelector({
  cards,
  selectedId,
  onSelect,
  isLoading,
}: {
  cards: CardType[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  isLoading: boolean;
}) {
  const [search, setSearch] = useState("");

  const filtered = cards.filter(c => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.playerName || "").toLowerCase().includes(q) ||
      (c.teamName || "").toLowerCase().includes(q)
    );
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-5 h-5 animate-spin text-primary" />
      </div>
    );
  }

  if (cards.length === 0) {
    return (
      <div className="text-center py-6 text-sm text-muted-foreground">
        Brak kart w ekwipunku. Zeskanuj kartę, aby dodać ją do kolekcji.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Szukaj karty..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
          data-testid="input-card-selector-search"
        />
      </div>
      <div className="max-h-60 overflow-y-auto space-y-1.5">
        {filtered.map((card) => {
          const rarity = RARITY_CONFIG[card.rarity] || RARITY_CONFIG.common;
          const isSelected = selectedId === card.id;
          return (
            <button
              key={card.id}
              onClick={() => onSelect(card.id)}
              className={`w-full flex items-center gap-3 p-2 rounded-lg text-left transition-colors ${
                isSelected
                  ? "bg-primary/10 border border-primary/30"
                  : "bg-secondary/30 hover:bg-secondary/50 border border-transparent"
              }`}
              data-testid={`card-select-${card.id}`}
            >
              <CardThumbnail src={card.imageUrl} alt={card.name} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{card.playerName || card.name}</p>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className={`${rarity.bgClass} text-[10px] shrink-0`}>
                    {rarity.label}
                  </Badge>
                  <span className="text-xs text-muted-foreground truncate">
                    {card.teamName} &middot; {card.year}
                  </span>
                </div>
              </div>
              {isSelected && (
                <Check className="w-4 h-4 text-primary shrink-0" />
              )}
            </button>
          );
        })}
        {filtered.length === 0 && (
          <p className="text-center text-sm text-muted-foreground py-4">
            Brak wyników
          </p>
        )}
      </div>
    </div>
  );
}

// ------- Main page -------

export default function TradesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"open" | "mine">("open");
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [respondDialogOpen, setRespondDialogOpen] = useState(false);
  const [respondingToTrade, setRespondingToTrade] = useState<EnrichedTrade | null>(null);

  // Create trade form state
  const [createCardId, setCreateCardId] = useState<number | null>(null);
  const [createWanted, setCreateWanted] = useState("");

  // Respond trade form state
  const [respondCardId, setRespondCardId] = useState<number | null>(null);
  const [respondMessage, setRespondMessage] = useState("");

  // ------- Data fetching -------

  const {
    data: openTrades = [],
    isLoading: loadingOpen,
  } = useQuery<EnrichedTrade[]>({
    queryKey: ["/api/trades"],
  });

  const {
    data: myTrades = [],
    isLoading: loadingMine,
  } = useQuery<EnrichedTrade[]>({
    queryKey: ["/api/trades/mine"],
  });

  const {
    data: myCards = [],
    isLoading: loadingCards,
  } = useQuery<CardType[]>({
    queryKey: ["/api/cards"],
  });

  // ------- Mutations -------

  const createTradeMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/trades", {
        cardId: createCardId,
        wantedDescription: createWanted,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trades"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trades/mine"] });
      toast({ title: "Oferta wystawiona" });
      setCreateDialogOpen(false);
      setCreateCardId(null);
      setCreateWanted("");
    },
    onError: (err: Error) => {
      toast({ title: "Błąd", description: err.message, variant: "destructive" });
    },
  });

  const respondTradeMutation = useMutation({
    mutationFn: async ({ tradeId, cardId, message }: { tradeId: number; cardId: number; message?: string }) => {
      await apiRequest("POST", `/api/trades/${tradeId}/respond`, {
        cardId,
        message: message || undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trades"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trades/mine"] });
      toast({ title: "Propozycja wysłana" });
      setRespondDialogOpen(false);
      setRespondingToTrade(null);
      setRespondCardId(null);
      setRespondMessage("");
    },
    onError: (err: Error) => {
      toast({ title: "Błąd", description: err.message, variant: "destructive" });
    },
  });

  const acceptTradeMutation = useMutation({
    mutationFn: async (tradeId: number) => {
      await apiRequest("POST", `/api/trades/${tradeId}/accept`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trades"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trades/mine"] });
      toast({ title: "Wymiana zaakceptowana!" });
    },
    onError: (err: Error) => {
      toast({ title: "Błąd", description: err.message, variant: "destructive" });
    },
  });

  const cancelTradeMutation = useMutation({
    mutationFn: async (tradeId: number) => {
      await apiRequest("POST", `/api/trades/${tradeId}/cancel`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/trades"] });
      queryClient.invalidateQueries({ queryKey: ["/api/trades/mine"] });
      toast({ title: "Oferta anulowana" });
    },
    onError: (err: Error) => {
      toast({ title: "Błąd", description: err.message, variant: "destructive" });
    },
  });

  // ------- Handlers -------

  const openRespondDialog = (trade: EnrichedTrade) => {
    setRespondingToTrade(trade);
    setRespondCardId(null);
    setRespondMessage("");
    setRespondDialogOpen(true);
  };

  const isMyTrade = (trade: EnrichedTrade) => trade.offererUserId === user?.id;

  // ------- Render helpers -------

  const renderTradeCard = (trade: EnrichedTrade, isMineTab: boolean) => {
    const card = trade.offererCard;
    const rarity = card ? RARITY_CONFIG[card.rarity] || RARITY_CONFIG.common : null;
    const status = STATUS_CONFIG[trade.status] || STATUS_CONFIG.open;
    const mine = isMyTrade(trade);

    return (
      <Card key={trade.id} className="border-border/30 overflow-hidden" data-testid={`trade-${trade.id}`}>
        <CardContent className="p-3">
          <div className="flex gap-3">
            {/* Card thumbnail */}
            <CardThumbnail src={card?.imageUrl} alt={card?.name || "Karta"} />

            {/* Trade info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate" data-testid={`trade-player-${trade.id}`}>
                    {card?.playerName || card?.name || "Nieznana karta"}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                    {rarity && (
                      <Badge variant="outline" className={`${rarity.bgClass} text-[10px] shrink-0`}>
                        {rarity.label}
                      </Badge>
                    )}
                    {isMineTab && (
                      <Badge variant="outline" className={`${status.bgClass} text-[10px] shrink-0`}>
                        {status.label}
                      </Badge>
                    )}
                    {!isMineTab && mine && (
                      <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-[10px] shrink-0" data-testid={`badge-my-trade-${trade.id}`}>
                        Twoja oferta
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              {/* Wanted description */}
              <div className="mt-2 flex items-start gap-1.5">
                <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground" data-testid={`trade-wanted-${trade.id}`}>
                  <span className="font-medium text-foreground/70">Szuka: </span>
                  {trade.wantedDescription}
                </p>
              </div>

              {/* Username */}
              <p className="text-[11px] text-muted-foreground mt-1.5" data-testid={`trade-user-${trade.id}`}>
                {trade.offererUser?.username || "Nieznany użytkownik"}
              </p>

              {/* Responder info for mine tab */}
              {isMineTab && trade.status === "pending" && trade.responderCard && trade.responderUser && (
                <div className="mt-2 p-2 rounded-md bg-blue-500/5 border border-blue-500/10">
                  <p className="text-xs text-muted-foreground mb-1">
                    <MessageCircle className="w-3 h-3 inline mr-1" />
                    Propozycja od <span className="font-medium text-foreground/80">{trade.responderUser.username}</span>:
                  </p>
                  <div className="flex items-center gap-2">
                    <CardThumbnail src={trade.responderCard.imageUrl} alt={trade.responderCard.name} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{trade.responderCard.playerName || trade.responderCard.name}</p>
                      {trade.responderCard.rarity && (
                        <Badge variant="outline" className={`${(RARITY_CONFIG[trade.responderCard.rarity] || RARITY_CONFIG.common).bgClass} text-[10px]`}>
                          {(RARITY_CONFIG[trade.responderCard.rarity] || RARITY_CONFIG.common).label}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Action buttons */}
              <div className="mt-2.5 flex gap-2 flex-wrap">
                {!isMineTab && !mine && trade.status === "open" && (
                  <Button
                    size="sm"
                    onClick={() => openRespondDialog(trade)}
                    className="text-xs h-7 font-semibold"
                    data-testid={`button-respond-${trade.id}`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 mr-1" />
                    Zaproponuj wymianę
                  </Button>
                )}

                {isMineTab && mine && trade.status === "pending" && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => acceptTradeMutation.mutate(trade.id)}
                      disabled={acceptTradeMutation.isPending}
                      className="text-xs h-7 font-semibold bg-emerald-600 hover:bg-emerald-700"
                      data-testid={`button-accept-${trade.id}`}
                    >
                      <Check className="w-3.5 h-3.5 mr-1" />
                      Akceptuj
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => cancelTradeMutation.mutate(trade.id)}
                      disabled={cancelTradeMutation.isPending}
                      className="text-xs h-7 text-muted-foreground hover:text-destructive"
                      data-testid={`button-cancel-${trade.id}`}
                    >
                      <X className="w-3.5 h-3.5 mr-1" />
                      Odrzuć
                    </Button>
                  </>
                )}

                {isMineTab && mine && trade.status === "open" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => cancelTradeMutation.mutate(trade.id)}
                    disabled={cancelTradeMutation.isPending}
                    className="text-xs h-7 text-muted-foreground hover:text-destructive"
                    data-testid={`button-cancel-${trade.id}`}
                  >
                    <X className="w-3.5 h-3.5 mr-1" />
                    Anuluj ofertę
                  </Button>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  const currentTrades = activeTab === "open" ? openTrades : myTrades;
  const isLoading = activeTab === "open" ? loadingOpen : loadingMine;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between" data-testid="trades-header">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="w-5 h-5 text-primary" />
          <h1 className="text-lg font-bold">Rynek Wymian</h1>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setCreateCardId(null);
            setCreateWanted("");
            setCreateDialogOpen(true);
          }}
          className="font-semibold"
          data-testid="button-create-trade"
        >
          <Plus className="w-4 h-4 mr-1" />
          Wystaw kartę
        </Button>
      </div>

      {/* Tab toggle */}
      <div className="flex bg-secondary/30 rounded-lg p-1" data-testid="trades-tabs">
        <button
          onClick={() => setActiveTab("open")}
          className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === "open"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
          data-testid="tab-open-trades"
        >
          Otwarte oferty
        </button>
        <button
          onClick={() => setActiveTab("mine")}
          className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === "mine"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
          data-testid="tab-my-trades"
        >
          Moje oferty
        </button>
      </div>

      {/* Trade listings */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
        </div>
      ) : currentTrades.length === 0 ? (
        <Card className="border-dashed border-border/50">
          <CardContent className="py-12 text-center">
            <ArrowLeftRight className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">
              {activeTab === "open"
                ? "Brak otwartych ofert wymiany. Bądź pierwszy!"
                : "Nie masz jeszcze żadnych ofert."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2" data-testid="trades-list">
          {currentTrades.map((trade) => renderTradeCard(trade, activeTab === "mine"))}
        </div>
      )}

      {/* ------- Create Trade Dialog ------- */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto" data-testid="dialog-create-trade">
          <DialogHeader>
            <DialogTitle>Wystaw kartę na wymianę</DialogTitle>
            <DialogDescription>
              Wybierz kartę z ekwipunku i opisz czego szukasz w zamian.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Wybierz kartę do wymiany</label>
              <CardSelector
                cards={myCards}
                selectedId={createCardId}
                onSelect={setCreateCardId}
                isLoading={loadingCards}
              />
            </div>

            <div>
              <label className="text-sm font-medium mb-2 block" htmlFor="wanted-desc">
                Czego szukasz w zamian?
              </label>
              <Input
                id="wanted-desc"
                placeholder="Np. Karta Messiego z kolekcji Topps Chrome 2024"
                value={createWanted}
                onChange={(e) => setCreateWanted(e.target.value)}
                data-testid="input-wanted-description"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              onClick={() => createTradeMutation.mutate()}
              disabled={!createCardId || !createWanted.trim() || createTradeMutation.isPending}
              className="w-full font-semibold"
              data-testid="button-submit-trade"
            >
              {createTradeMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <ArrowLeftRight className="w-4 h-4 mr-2" />
              )}
              Wystaw ofertę
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------- Respond to Trade Dialog ------- */}
      <Dialog open={respondDialogOpen} onOpenChange={setRespondDialogOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto" data-testid="dialog-respond-trade">
          <DialogHeader>
            <DialogTitle>Zaproponuj wymianę</DialogTitle>
            <DialogDescription>
              {respondingToTrade?.offererUser?.username
                ? `Wybierz kartę, którą chcesz zaoferować użytkownikowi ${respondingToTrade.offererUser.username}.`
                : "Wybierz kartę do zaoferowania w zamian."}
            </DialogDescription>
          </DialogHeader>

          {respondingToTrade && (
            <div className="p-2.5 rounded-lg bg-secondary/30 border border-border/30">
              <p className="text-xs text-muted-foreground mb-1">Szuka:</p>
              <p className="text-sm font-medium">{respondingToTrade.wantedDescription}</p>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Twoja karta do wymiany</label>
              <CardSelector
                cards={myCards}
                selectedId={respondCardId}
                onSelect={setRespondCardId}
                isLoading={loadingCards}
              />
            </div>

            <div>
              <label className="text-sm font-medium mb-2 block" htmlFor="respond-msg">
                Wiadomość (opcjonalna)
              </label>
              <Input
                id="respond-msg"
                placeholder="Np. Karta w idealnym stanie, chętnie wymienię"
                value={respondMessage}
                onChange={(e) => setRespondMessage(e.target.value)}
                data-testid="input-respond-message"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              onClick={() => {
                if (!respondingToTrade || !respondCardId) return;
                respondTradeMutation.mutate({
                  tradeId: respondingToTrade.id,
                  cardId: respondCardId,
                  message: respondMessage || undefined,
                });
              }}
              disabled={!respondCardId || respondTradeMutation.isPending}
              className="w-full font-semibold"
              data-testid="button-submit-respond"
            >
              {respondTradeMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <MessageCircle className="w-4 h-4 mr-2" />
              )}
              Wyślij propozycję
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
