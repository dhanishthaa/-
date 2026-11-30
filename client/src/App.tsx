// Quiet Atelier style reminder: routes preserve the slow landing ritual, clear storefront escape, and private admin room.
import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Landing from "./pages/Landing";
import MotionRoot from "./components/MotionRoot";
import SeoHead from "./components/SeoHead";
import { ShopifyProvider } from "./contexts/ShopifyContext";

const Home = lazy(() => import("./pages/Home"));
const About = lazy(() => import("./pages/About"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const Cart = lazy(() => import("./pages/Cart"));
const ChoosingAFragrance = lazy(() => import("./pages/ChoosingAFragrance"));
const Admin = lazy(() => import("./pages/Admin"));

function Router() {
  return <Suspense fallback={<main className="route-loading" aria-live="polite" aria-label="Loading isth" />}><Switch>
    <Route path="/" component={Landing} />
    <Route path="/home" component={Home} />
    <Route path="/about" component={About} />
    <Route path="/products/:productId" component={ProductDetail} />
    <Route path="/cart" component={Cart} />
    <Route path="/guides/choosing-a-fragrance" component={ChoosingAFragrance} />
    <Route path="/isth/frag/minda" component={Admin} />
    <Route path="/404" component={NotFound} />
    <Route component={NotFound} />
  </Switch></Suspense>;
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="light"><TooltipProvider><ShopifyProvider><MotionRoot><SeoHead /><Toaster /><Router /></MotionRoot></ShopifyProvider></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
