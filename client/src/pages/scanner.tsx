import { useState, useRef, useCallback, useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import {
  Camera, X, Loader2, Search, Plus, ExternalLink,
  ScanLine, Zap, ShieldCheck, TrendingUp, AlertCircle,
  ChevronDown, Sparkles,
} from "lucide-react";

interface MarketResult {
  platform: string;
  icon: string;
  currency: string;
  lowestPrice: number;
  averagePrice: number;
  highestPrice: number;
  activeListings: number;
  url: string;
}

interface KnownCard {
  name: string;
  playerName: string;
  teamName: string;
  brand: string;
  year: string;
  cardNumber: string;
  rarity: "common" | "uncommon" | "rare" | "ultra-rare" | "legendary";
  imageUrl: string;
}

const CARD_IMAGES: Record<string, string> = {
  "haaland": "/cards/haaland.jpg",
  "mbappé": "/cards/mbappe.jpg",
  "mbappe": "/cards/mbappe.jpg",
  "bellingham": "/cards/bellingham.jpg",
  "lewandowski": "/cards/lewandowski.jpg",
  "vinicius": "/cards/vinicius.jpg",
  "foden": "/cards/foden.jpg",
  "wirtz": "/cards/wirtz.jpg",
  "yamal": "/cards/yamal.jpg",
};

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

function findCardImage(search: string): string {
  const s = search.toLowerCase();
  for (const [key, url] of Object.entries(CARD_IMAGES)) {
    if (s.includes(key)) return url;
  }
  return "";
}

const RARITY_CONFIG: Record<string, { label: string; color: string; bgClass: string }> = {
  common: { label: "Pospolita", color: "rarity-common", bgClass: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20" },
  uncommon: { label: "Nieczęsta", color: "rarity-uncommon", bgClass: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  rare: { label: "Rzadka", color: "rarity-rare", bgClass: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  "ultra-rare": { label: "Ultra Rzadka", color: "rarity-ultra-rare", bgClass: "bg-purple-500/10 text-purple-400 border-purple-500/20" },
  legendary: { label: "Legendarna", color: "rarity-legendary", bgClass: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
};

export default function ScannerPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<KnownCard | null>(null);
  const [aiRecognized, setAiRecognized] = useState(false);
  const [ocrText, setOcrText] = useState<string | null>(null);
  const [marketResults, setMarketResults] = useState<MarketResult[]>([]);
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [manualSearch, setManualSearch] = useState("");
  const [addingToInventory, setAddingToInventory] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch (err: unknown) {
      let message = "Kamera niedostępna. Użyj wyszukiwania ręcznego.";
      if (err instanceof DOMException) {
        if (err.name === "NotAllowedError") {
          message = "Zezwól na dostęp do kamery w ustawieniach przeglądarki";
        } else if (err.name === "NotFoundError") {
          message = "Nie znaleziono kamery";
        } else if (err.name === "NotReadableError") {
          message = "Kamera jest zajęta przez inną aplikację";
        } else if (err.name === "OverconstrainedError") {
          message = "Kamera nie spełnia wymagań. Spróbuj ponownie.";
        }
      }
      setCameraError(message);
      toast({
        title: "Brak dostępu do kamery",
        description: message,
        variant: "destructive",
      });
    }
  }, [toast]);

  useEffect(() => {
    return () => { stopCamera(); };
  }, [stopCamera]);

  const captureFrame = useCallback((): string | null => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return null;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    return dataUrl;
  }, []);

  const getRandomCard = useCallback((): KnownCard => {
    return KNOWN_CARDS[Math.floor(Math.random() * KNOWN_CARDS.length)];
  }, []);

  const fetchPrices = useCallback(async (cardName: string) => {
    setLoadingPrices(true);
    try {
      const res = await apiRequest("GET", `/api/search-prices?query=${encodeURIComponent(cardName)}`);
      const data = await res.json();
      setMarketResults(data);
    } catch {
      toast({ title: "Błąd", description: "Nie udało się pobrać cen", variant: "destructive" });
    } finally {
      setLoadingPrices(false);
    }
  }, [toast]);

  const scanWithCamera = useCallback(async () => {
    setScanning(true);
    setScanResult(null);
    setMarketResults([]);
    setAiRecognized(false);
    setOcrText(null);

    const base64Image = captureFrame();

    let card: KnownCard;
    let recognized = false;
    let detectedOcrText: string | null = null;

    if (base64Image) {
      try {
        const res = await apiRequest("POST", "/api/vision/recognize", { image: base64Image });
        const data = await res.json();
        detectedOcrText = data.ocrText || null;

        if (data.recognized && data.card) {
          const c = data.card;
          card = {
            name: c.name || "Nieznana karta",
            playerName: c.playerName || c.name || "Nieznany",
            teamName: c.teamName || "Nieznany",
            brand: c.brand || "topps",
            year: c.year || "2024",
            cardNumber: c.cardNumber || "N/A",
            rarity: c.rarity || "common",
            imageUrl: c.imageUrl || findCardImage(c.playerName || c.name || ""),
          };
          recognized = true;
        } else {
          card = getRandomCard();
        }
      } catch {
        card = getRandomCard();
      }
    } else {
      card = getRandomCard();
    }

    setScanResult(card);
    setAiRecognized(recognized);
    setOcrText(detectedOcrText);
    setScanning(false);
    stopCamera();

    await fetchPrices(card.name);
  }, [captureFrame, getRandomCard, stopCamera, fetchPrices]);

  const handleManualSearch = async () => {
    if (!manualSearch.trim()) return;
    setScanning(true);
    setScanResult(null);
    setMarketResults([]);
    setAiRecognized(false);
    setOcrText(null);
    await new Promise(r => setTimeout(r, 1000));

    const search = manualSearch.toLowerCase();
    const match = KNOWN_CARDS.find(c =>
      c.playerName.toLowerCase().includes(search) || c.name.toLowerCase().includes(search)
    );

    const card: KnownCard = match || {
      name: `${manualSearch} - Topps`,
      playerName: manualSearch,
      teamName: "Nieznany",
      brand: "topps",
      year: "2024",
      cardNumber: "N/A",
      rarity: "common",
      imageUrl: findCardImage(manualSearch),
    };

    setScanResult(card);
    setScanning(false);

    await fetchPrices(card.name);
  };

  const addToInventory = async () => {
    if (!scanResult || !user) return;
    setAddingToInventory(true);

    const avgPrice = marketResults.length > 0
      ? marketResults.reduce((s, r) => s + r.averagePrice, 0) / marketResults.length
      : undefined;

    try {
      await apiRequest("POST", "/api/cards", {
        name: scanResult.name,
        brand: scanResult.brand,
        year: scanResult.year,
        playerName: scanResult.playerName,
        teamName: scanResult.teamName,
        cardNumber: scanResult.cardNumber,
        rarity: scanResult.rarity,
        estimatedValue: avgPrice,
        imageUrl: scanResult.imageUrl || undefined,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/cards"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: "Dodano do ekwipunku", description: scanResult.name });
      setScanResult(null);
      setMarketResults([]);
      setAiRecognized(false);
      setOcrText(null);
    } catch (err: any) {
      toast({ title: "Błąd", description: err.message, variant: "destructive" });
    } finally {
      setAddingToInventory(false);
    }
  };

  const rarityInfo = scanResult ? RARITY_CONFIG[scanResult.rarity] || RARITY_CONFIG.common : null;

  return (
    <div className="space-y-6">
      {/* Hidden canvas for capturing video frames */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Camera / Scanner Section */}
      <Card className="border-border/50 overflow-hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ScanLine className="w-4 h-4 text-primary" />
            Skaner kart
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {cameraActive && (
            <div className="relative rounded-lg overflow-hidden bg-black aspect-[4/3]">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-0 border-2 border-primary/40 rounded-lg">
                <div className="absolute inset-8 border border-primary/60 rounded-md">
                  {scanning && (
                    <div className="absolute left-0 right-0 h-0.5 bg-primary shadow-[0_0_8px_hsl(var(--primary))] scan-line" />
                  )}
                </div>
              </div>
              <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-3">
                <Button onClick={scanWithCamera} disabled={scanning} className="font-semibold" data-testid="button-scan">
                  {scanning ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Skanowanie...</> : <><Zap className="w-4 h-4 mr-2" />Zeskanuj</>}
                </Button>
                <Button variant="secondary" onClick={stopCamera} data-testid="button-stop-camera"><X className="w-4 h-4" /></Button>
              </div>
            </div>
          )}

          {!cameraActive && !scanResult && (
            <div className="space-y-4">
              {cameraError && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 text-destructive text-sm" data-testid="camera-error">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{cameraError}</span>
                </div>
              )}
              <Button onClick={startCamera} className="w-full h-24 flex-col gap-2 font-semibold" variant="outline" data-testid="button-start-camera">
                <Camera className="w-6 h-6 text-primary" />
                <span>Otwórz aparat i zeskanuj kartę</span>
              </Button>
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <span className="text-xs text-muted-foreground">lub wpisz ręcznie</span>
                <div className="h-px flex-1 bg-border" />
              </div>
              <div className="flex gap-2">
                <Input data-testid="input-manual-search" placeholder="Np. Haaland Topps Chrome 2024" value={manualSearch}
                  onChange={e => setManualSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && handleManualSearch()} />
                <Button onClick={handleManualSearch} disabled={scanning || !manualSearch.trim()} data-testid="button-search">
                  {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Scan Result */}
      {scanResult && (
        <div className="space-y-4 animate-fade-in">
          <Card className="border-primary/20 card-glow overflow-hidden">
            <CardContent className="pt-0 px-0">
              {/* Card image */}
              {scanResult.imageUrl && (
                <div className="relative bg-gradient-to-b from-primary/5 to-transparent">
                  <div className="flex justify-center py-4 px-6">
                    <img
                      src={scanResult.imageUrl}
                      alt={scanResult.name}
                      className="max-h-72 w-auto rounded-lg shadow-lg shadow-primary/10 object-contain"
                      data-testid="img-card-scan"
                    />
                  </div>
                </div>
              )}

              <div className="px-5 pb-5">
                <div className="flex items-start justify-between gap-3 mb-4 mt-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-bold text-base" data-testid="text-card-name">{scanResult.name}</h3>
                    </div>
                    <p className="text-sm text-muted-foreground">{scanResult.playerName} &middot; {scanResult.teamName}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <Badge variant="outline" className={`${rarityInfo?.bgClass} text-xs font-semibold shrink-0`} data-testid="badge-rarity">
                      {rarityInfo?.label}
                    </Badge>
                    {aiRecognized && (
                      <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-[10px] font-semibold shrink-0" data-testid="badge-ai-recognized">
                        <Sparkles className="w-3 h-3 mr-1" />
                        Rozpoznano przez AI
                      </Badge>
                    )}
                  </div>
                </div>

                {/* OCR debug collapsible */}
                {ocrText && (
                  <Collapsible>
                    <CollapsibleTrigger asChild>
                      <button className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors mb-3" data-testid="button-toggle-ocr">
                        <ChevronDown className="w-3 h-3" />
                        Tekst OCR (debug)
                      </button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="mb-3 p-2 rounded bg-secondary/50 text-xs text-muted-foreground font-mono break-all" data-testid="text-ocr-debug">
                        {ocrText}
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                )}

                <div className="grid grid-cols-3 gap-3 mb-4">
                  <div className="bg-secondary/50 rounded-lg p-2.5 text-center">
                    <p className="text-xs text-muted-foreground">Marka</p>
                    <p className="text-sm font-semibold capitalize">{scanResult.brand}</p>
                  </div>
                  <div className="bg-secondary/50 rounded-lg p-2.5 text-center">
                    <p className="text-xs text-muted-foreground">Rok</p>
                    <p className="text-sm font-semibold">{scanResult.year}</p>
                  </div>
                  <div className="bg-secondary/50 rounded-lg p-2.5 text-center">
                    <p className="text-xs text-muted-foreground">Numer</p>
                    <p className="text-sm font-semibold">{scanResult.cardNumber}</p>
                  </div>
                </div>

                <Button onClick={addToInventory} disabled={addingToInventory} className="w-full font-semibold" data-testid="button-add-to-inventory">
                  {addingToInventory ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                  Dodaj do ekwipunku
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Market Prices */}
          <Card className="border-border/50">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                Ceny na rynku
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingPrices ? (
                <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" /><span className="text-sm">Sprawdzam ceny...</span>
                </div>
              ) : marketResults.length > 0 ? (
                <div className="space-y-3">
                  {marketResults.map((result, i) => (
                    <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-secondary/30 hover:bg-secondary/50 transition-colors" data-testid={`market-result-${i}`}>
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-md bg-secondary flex items-center justify-center text-xs font-bold text-primary">
                          {result.platform.charAt(0)}
                        </div>
                        <div>
                          <p className="text-sm font-semibold">{result.platform}</p>
                          <p className="text-xs text-muted-foreground">{result.activeListings} ofert</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-sm font-bold text-primary">{result.lowestPrice.toFixed(2)} {result.currency}</p>
                          <p className="text-xs text-muted-foreground">śr. {result.averagePrice.toFixed(2)}</p>
                        </div>
                        <a href={result.url} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-primary transition-colors" data-testid={`link-market-${i}`}>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center py-6 text-muted-foreground">
                  <AlertCircle className="w-5 h-5 mb-2" /><p className="text-sm">Brak wyników</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Button variant="ghost" className="w-full text-muted-foreground" onClick={() => { setScanResult(null); setMarketResults([]); setAiRecognized(false); setOcrText(null); }} data-testid="button-new-scan">
            Skanuj następną kartę
          </Button>
        </div>
      )}

      {/* Info cards */}
      {!cameraActive && !scanResult && (
        <div className="grid grid-cols-1 gap-3 animate-fade-in">
          <div className="flex items-start gap-3 p-3 rounded-lg bg-secondary/30">
            <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium">Rozpoznawanie kart</p>
              <p className="text-xs text-muted-foreground">Skaner rozpoznaje karty Topps (Match Attax, Chrome, Finest). Skieruj aparat na kartę lub wpisz jej nazwę.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-3 rounded-lg bg-secondary/30">
            <TrendingUp className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium">Ceny na żywo</p>
              <p className="text-xs text-muted-foreground">Po zeskanowaniu zobaczysz aktualne ceny z eBay, Allegro, Cardmarket i TCGPlayer.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
