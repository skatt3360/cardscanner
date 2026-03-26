import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, LogOut, User, BarChart3, Crown, Gem, Sparkles, ImageIcon } from "lucide-react";
import type { Card as CardType } from "@shared/schema";

const RARITY_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  common: { label: "Pospolite", color: "text-zinc-400", icon: null },
  uncommon: { label: "Nieczęste", color: "text-emerald-400", icon: null },
  rare: { label: "Rzadkie", color: "text-blue-400", icon: Gem },
  "ultra-rare": { label: "Ultra Rzadkie", color: "text-purple-400", icon: Sparkles },
  legendary: { label: "Legendarne", color: "text-amber-400", icon: Crown },
};

export default function ProfilePage() {
  const { user, logout } = useAuth();

  const { data: cards = [], isLoading } = useQuery<CardType[]>({
    queryKey: ["/api/cards"],
  });

  const totalValue = cards.reduce((s, c) => s + (c.estimatedValue || 0), 0);
  const rarityBreakdown: Record<string, number> = {};
  for (const c of cards) {
    rarityBreakdown[c.rarity] = (rarityBreakdown[c.rarity] || 0) + 1;
  }

  const bestCard = cards.length > 0
    ? cards.reduce((best, c) => (c.estimatedValue || 0) > (best.estimatedValue || 0) ? c : best)
    : null;

  const level = cards.length < 5 ? "Początkujący" :
    cards.length < 15 ? "Kolekcjoner" :
    cards.length < 30 ? "Ekspert" : "Legenda";

  const [imgError, setImgError] = useState(false);

  return (
    <div className="space-y-4">
      {/* Profile header */}
      <Card className="border-border/50 overflow-hidden">
        <div className="h-16 bg-gradient-to-r from-primary/20 via-primary/10 to-transparent" />
        <CardContent className="relative pt-0 -mt-8">
          <div className="flex items-end gap-3 mb-4">
            <div className="w-16 h-16 rounded-xl bg-primary/10 border-2 border-primary/30 flex items-center justify-center">
              <User className="w-7 h-7 text-primary" />
            </div>
            <div className="pb-1">
              <h2 className="font-bold text-base" data-testid="text-username">{user?.username}</h2>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 mb-4">
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs">{level}</Badge>
            <span className="text-xs text-muted-foreground">{cards.length} kart w kolekcji</span>
          </div>
          <Button variant="ghost" className="w-full text-muted-foreground hover:text-destructive" onClick={logout} data-testid="button-logout">
            <LogOut className="w-4 h-4 mr-2" />Wyloguj się
          </Button>
        </CardContent>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="border-border/50">
          <CardContent className="py-4 px-4 text-center">
            <p className="text-2xl font-bold" data-testid="text-stats-total">{cards.length}</p>
            <p className="text-xs text-muted-foreground">Kart łącznie</p>
          </CardContent>
        </Card>
        <Card className="border-primary/20">
          <CardContent className="py-4 px-4 text-center">
            <p className="text-2xl font-bold text-primary" data-testid="text-stats-value">{totalValue.toFixed(0)} zł</p>
            <p className="text-xs text-muted-foreground">Wartość</p>
          </CardContent>
        </Card>
      </div>

      {/* Most valuable card — with image */}
      {bestCard && bestCard.estimatedValue && bestCard.estimatedValue > 0 && (
        <Card className="border-primary/20 overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
              <Crown className="w-4 h-4 text-primary" />
              Najcenniejsza karta
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-4 items-center">
              {/* Card image */}
              {bestCard.imageUrl && !imgError ? (
                <img
                  src={bestCard.imageUrl}
                  alt={bestCard.name}
                  className="w-20 h-28 rounded-lg object-cover border border-primary/20 shadow-md shadow-primary/10 shrink-0"
                  onError={() => setImgError(true)}
                  data-testid="img-best-card"
                />
              ) : (
                <div className="w-20 h-28 rounded-lg bg-secondary/60 border border-border/50 flex items-center justify-center shrink-0">
                  <ImageIcon className="w-6 h-6 text-muted-foreground/30" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-bold text-base truncate" data-testid="text-best-card">{bestCard.playerName || bestCard.name}</p>
                <p className="text-xs text-muted-foreground mb-2 truncate">
                  {bestCard.brand} {bestCard.year} &middot; {bestCard.teamName}
                </p>
                <p className="text-xl font-bold text-primary">{bestCard.estimatedValue.toFixed(0)} zł</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Rarity breakdown */}
      <Card className="border-border/50">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" />
            Podział rzadkości
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
          ) : cards.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">Zeskanuj swoje karty, aby zobaczyć statystyki</p>
          ) : (
            <div className="space-y-3">
              {["legendary", "ultra-rare", "rare", "uncommon", "common"].map(rarity => {
                const count = rarityBreakdown[rarity] || 0;
                const pct = cards.length > 0 ? (count / cards.length) * 100 : 0;
                const config = RARITY_CONFIG[rarity];
                const Icon = config.icon;
                return (
                  <div key={rarity} data-testid={`rarity-row-${rarity}`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        {Icon && <Icon className={`w-3.5 h-3.5 ${config.color}`} />}
                        <span className={`text-sm font-medium ${config.color}`}>{config.label}</span>
                      </div>
                      <span className="text-sm font-semibold">{count}</span>
                    </div>
                    <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-500 ${
                        rarity === "legendary" ? "bg-amber-400" :
                        rarity === "ultra-rare" ? "bg-purple-400" :
                        rarity === "rare" ? "bg-blue-400" :
                        rarity === "uncommon" ? "bg-emerald-400" : "bg-zinc-500"
                      }`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
