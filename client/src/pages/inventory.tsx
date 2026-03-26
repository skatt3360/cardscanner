import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  Package, Search, Trash2, Loader2, Star, ImageIcon
} from "lucide-react";
import type { Card as CardType } from "@shared/schema";

const RARITY_CONFIG: Record<string, { label: string; bgClass: string; order: number }> = {
  common: { label: "Pospolita", bgClass: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20", order: 0 },
  uncommon: { label: "Nieczęsta", bgClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20", order: 1 },
  rare: { label: "Rzadka", bgClass: "bg-blue-500/10 text-blue-400 border-blue-500/20", order: 2 },
  "ultra-rare": { label: "Ultra Rzadka", bgClass: "bg-purple-500/10 text-purple-400 border-purple-500/20", order: 3 },
  legendary: { label: "Legendarna", bgClass: "bg-amber-500/10 text-amber-400 border-amber-500/20", order: 4 },
};

function CardImage({ src, alt, size = "sm" }: { src?: string | null; alt: string; size?: "sm" | "lg" }) {
  const [error, setError] = useState(false);
  const dims = size === "lg" ? "w-16 h-20" : "w-12 h-16";

  if (!src || error) {
    return (
      <div className={`${dims} rounded-lg bg-secondary/80 border border-border/50 flex items-center justify-center shrink-0`}>
        <ImageIcon className="w-4 h-4 text-muted-foreground/40" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={`${dims} rounded-lg object-cover border border-border/30 shrink-0 shadow-sm`}
      onError={() => setError(true)}
    />
  );
}

export default function InventoryPage() {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRarity, setFilterRarity] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "value" | "rarity">("newest");
  const [expandedCard, setExpandedCard] = useState<number | null>(null);

  const { data: cards = [], isLoading } = useQuery<CardType[]>({
    queryKey: ["/api/cards"],
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/cards/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/cards"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: "Usunięto kartę z ekwipunku" });
    },
  });

  let filteredCards = cards.filter(c => {
    const matchesSearch = !searchQuery ||
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.playerName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.teamName || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRarity = filterRarity === "all" || c.rarity === filterRarity;
    return matchesSearch && matchesRarity;
  });

  filteredCards = [...filteredCards].sort((a, b) => {
    if (sortBy === "value") return (b.estimatedValue || 0) - (a.estimatedValue || 0);
    if (sortBy === "rarity") return (RARITY_CONFIG[b.rarity]?.order || 0) - (RARITY_CONFIG[a.rarity]?.order || 0);
    return (b.id || 0) - (a.id || 0);
  });

  const totalValue = cards.reduce((s, c) => s + (c.estimatedValue || 0), 0);

  return (
    <div className="space-y-4">
      {/* Stats bar */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="border-border/50">
          <CardContent className="py-3 px-4">
            <p className="text-xs text-muted-foreground">Kart w kolekcji</p>
            <p className="text-xl font-bold" data-testid="text-total-cards">{cards.length}</p>
          </CardContent>
        </Card>
        <Card className="border-primary/20">
          <CardContent className="py-3 px-4">
            <p className="text-xs text-muted-foreground">Wartość kolekcji</p>
            <p className="text-xl font-bold text-primary" data-testid="text-total-value">{totalValue.toFixed(0)} PLN</p>
          </CardContent>
        </Card>
      </div>

      {/* Search and filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input data-testid="input-search-inventory" placeholder="Szukaj w ekwipunku..." value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)} className="pl-9" />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[
            { key: "all", label: "Wszystkie" },
            { key: "legendary", label: "Legendarne" },
            { key: "ultra-rare", label: "Ultra Rzadkie" },
            { key: "rare", label: "Rzadkie" },
            { key: "uncommon", label: "Nieczęste" },
            { key: "common", label: "Pospolite" },
          ].map(f => (
            <button key={f.key} onClick={() => setFilterRarity(f.key)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                filterRarity === f.key ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"
              }`} data-testid={`filter-${f.key}`}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          {(["newest", "value", "rarity"] as const).map(s => (
            <button key={s} onClick={() => setSortBy(s)}
              className={`text-xs px-2.5 py-1 rounded transition-colors ${sortBy === s ? "text-primary font-semibold" : "text-muted-foreground hover:text-foreground"}`}
              data-testid={`sort-${s}`}>
              {s === "newest" ? "Najnowsze" : s === "value" ? "Wartość" : "Rzadkość"}
            </button>
          ))}
        </div>
      </div>

      {/* Cards list */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
        </div>
      ) : filteredCards.length === 0 ? (
        <Card className="border-dashed border-border/50">
          <CardContent className="py-12 text-center">
            <Package className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">
              {cards.length === 0 ? "Ekwipunek jest pusty. Zeskanuj swoją pierwszą kartę!" : "Brak kart pasujących do filtrów"}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {filteredCards.map(card => {
            const rarity = RARITY_CONFIG[card.rarity] || RARITY_CONFIG.common;
            const isExpanded = expandedCard === card.id;

            return (
              <Card key={card.id} className="border-border/30 hover:border-border/60 transition-all overflow-hidden"
                data-testid={`card-item-${card.id}`}>
                <CardContent className="py-0 px-0">
                  {/* Main row - clickable to expand */}
                  <button
                    className="w-full flex items-center gap-3 p-3 text-left"
                    onClick={() => setExpandedCard(isExpanded ? null : card.id)}
                    data-testid={`button-expand-${card.id}`}
                  >
                    {/* Card thumbnail */}
                    <CardImage src={card.imageUrl} alt={card.name} />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="text-sm font-semibold truncate">{card.playerName || card.name}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className={`${rarity.bgClass} text-[10px] shrink-0`}>
                          {rarity.label}
                        </Badge>
                        <p className="text-xs text-muted-foreground truncate">
                          {card.teamName} &middot; {card.year}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {card.estimatedValue && (
                        <span className="text-sm font-bold text-primary" data-testid={`value-${card.id}`}>
                          {card.estimatedValue.toFixed(0)} zł
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Expanded view with larger image */}
                  {isExpanded && (
                    <div className="px-3 pb-3 animate-fade-in">
                      {card.imageUrl && (
                        <div className="flex justify-center mb-3 bg-secondary/20 rounded-lg p-3">
                          <img
                            src={card.imageUrl}
                            alt={card.name}
                            className="max-h-64 w-auto rounded-md shadow-lg object-contain"
                            data-testid={`img-card-expanded-${card.id}`}
                          />
                        </div>
                      )}
                      <div className="grid grid-cols-3 gap-2 mb-3 text-center">
                        <div className="bg-secondary/40 rounded-md py-1.5 px-2">
                          <p className="text-[10px] text-muted-foreground">Marka</p>
                          <p className="text-xs font-semibold capitalize">{card.brand}</p>
                        </div>
                        <div className="bg-secondary/40 rounded-md py-1.5 px-2">
                          <p className="text-[10px] text-muted-foreground">Nr</p>
                          <p className="text-xs font-semibold">{card.cardNumber || "—"}</p>
                        </div>
                        <div className="bg-secondary/40 rounded-md py-1.5 px-2">
                          <p className="text-[10px] text-muted-foreground">Stan</p>
                          <p className="text-xs font-semibold capitalize">{card.condition || "NM"}</p>
                        </div>
                      </div>
                      <Button variant="ghost" size="sm"
                        className="w-full text-muted-foreground hover:text-destructive text-xs"
                        onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(card.id); }}
                        disabled={deleteMutation.isPending}
                        data-testid={`button-delete-${card.id}`}>
                        <Trash2 className="w-3.5 h-3.5 mr-1.5" />Usuń z ekwipunku
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
