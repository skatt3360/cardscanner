import { Switch, Route, Router, Link, useLocation } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { AuthProvider, useAuth } from "./lib/auth";
import { Toaster } from "@/components/ui/toaster";
import { ScanLine, Package, User, ArrowLeftRight } from "lucide-react";
import { PerplexityAttribution } from "@/components/PerplexityAttribution";

// Pages
import AuthPage from "./pages/auth";
import ScannerPage from "./pages/scanner";
import InventoryPage from "./pages/inventory";
import ProfilePage from "./pages/profile";
import TradesPage from "./pages/trades";
import NotFound from "./pages/not-found";

function MobileNav() {
  const [location] = useLocation();
  
  const tabs = [
    { href: "/", icon: ScanLine, label: "Skaner" },
    { href: "/inventory", icon: Package, label: "Ekwipunek" },
    { href: "/trades", icon: ArrowLeftRight, label: "Wymiana" },
    { href: "/profile", icon: User, label: "Profil" },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-md border-t border-border/50">
      <div className="max-w-lg mx-auto flex">
        {tabs.map(tab => {
          const isActive = location === tab.href || 
            (tab.href !== "/" && location.startsWith(tab.href));
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 transition-colors ${
                isActive ? "text-primary" : "text-muted-foreground"
              }`}
              data-testid={`nav-${tab.label.toLowerCase()}`}
            >
              <tab.icon className={`w-5 h-5 ${isActive ? "stroke-[2.5]" : ""}`} />
              <span className="text-[10px] font-medium">{tab.label}</span>
            </Link>
          );
        })}
      </div>
      <div className="pb-[env(safe-area-inset-bottom)]" />
    </nav>
  );
}

function AppHeader() {
  return (
    <header className="sticky top-0 z-40 bg-background/90 backdrop-blur-md border-b border-border/30">
      <div className="max-w-lg mx-auto px-4 h-12 flex items-center">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
            <ScanLine className="w-3.5 h-3.5 text-primary" />
          </div>
          <span className="text-sm font-bold tracking-tight">
            Card<span className="text-primary">Scanner</span>
          </span>
        </div>
      </div>
    </header>
  );
}

function AuthenticatedApp() {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="max-w-lg mx-auto px-4 pt-4 pb-24">
        <Switch>
          <Route path="/" component={ScannerPage} />
          <Route path="/inventory" component={InventoryPage} />
          <Route path="/trades" component={TradesPage} />
          <Route path="/profile" component={ProfilePage} />
          <Route component={NotFound} />
        </Switch>
      </main>
      <MobileNav />
      <div className="max-w-lg mx-auto px-4 pb-20">
        <PerplexityAttribution />
      </div>
    </div>
  );
}

function AppRouter() {
  const { user } = useAuth();

  if (!user) {
    return <AuthPage />;
  }

  return <AuthenticatedApp />;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router hook={useHashLocation}>
          <AppRouter />
          <Toaster />
        </Router>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
