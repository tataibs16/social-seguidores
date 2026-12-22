import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Router, Switch, Route, useLocation } from "wouter";
import App from "./App";
import { captureUtmsFromUrl } from "./lib/tracking";
import { captureUtmsFromReferrerCookie, injectFrontParam, injectFunnelUtm, injectOrganicFallback } from "./lib/utm-storage";
import "./index.css";

const Obrigado  = lazy(() => import("./pages/Obrigado"));
const Refund    = lazy(() => import("./pages/Refund"));
const Upsell02  = lazy(() => import("./pages/Upsell02"));
const Up1       = lazy(() => import("./pages/Up1"));
const Up2       = lazy(() => import("./pages/Up2"));
const Up3       = lazy(() => import("./pages/Up3"));
const Down1     = lazy(() => import("./pages/Down1"));
const Up4       = lazy(() => import("./pages/Up4"));
const Up5       = lazy(() => import("./pages/Up5"));
const Up6       = lazy(() => import("./pages/Up6"));
const White          = lazy(() => import("./pages/White"));
const EngagementTips = lazy(() => import("./pages/EngagementTips"));

// Capture raw URL search BEFORE any injections for diagnostic logging.
try { sessionStorage.setItem("vy_raw_url_search", window.location.search || ""); } catch { /* ignore */ }

captureUtmsFromUrl();
captureUtmsFromReferrerCookie(); // rescue UTMs dropped by Replit proxy redirect at /
injectOrganicFallback();
injectFrontParam("v1");
injectFunnelUtm("funilv1");

function makeRedirect(to: string) {
  return function Redirect() {
    const [, setLocation] = useLocation();
    useEffect(() => { setLocation(to, { replace: true }); }, [setLocation]);
    return null;
  };
}

function BioRedirect() {
  useEffect(() => {
    window.location.replace("https://follow-me.chat/v1/?utm_source=instagram&utm_medium=bio&utm_campaign=instapop");
  }, []);
  return null;
}

function AdminRedirect() {
  useEffect(() => { window.location.replace("/v2/admin"); }, []);
  return null;
}

function StatsRedirect() {
  useEffect(() => { window.location.replace("/v2/stats"); }, []);
  return null;
}


const Upsell01Redirect  = makeRedirect("/up1");
const Up1AltRedirect    = makeRedirect("/up1");
const Up2AltRedirect    = makeRedirect("/up2");
const Up3AltRedirect    = makeRedirect("/up3");
const Up4AltRedirect    = makeRedirect("/up4");
const Up5AltRedirect    = makeRedirect("/up5");
const Up6AltRedirect    = makeRedirect("/up6");
const Down1AltRedirect  = makeRedirect("/down1");
const Upsell01Alt       = makeRedirect("/upsell01");
const Upsell02Alt       = makeRedirect("/upsell02");

createRoot(document.getElementById("root")!).render(
  <Router base={window.location.pathname.startsWith("/v1") ? "/v1" : ""}>
  <Suspense fallback={null}>
  <Switch>
    <Route path="/bio" component={BioRedirect} />
    <Route path="/obrigado" component={Obrigado} />
    <Route path="/refund" component={Refund} />
    <Route path="/up1" component={Up1} />
    <Route path="/up1-1" component={Up1AltRedirect} />
    <Route path="/up2" component={Up2} />
    <Route path="/up2-1" component={Up2AltRedirect} />
    <Route path="/up3" component={Up3} />
    <Route path="/up3-1" component={Up3AltRedirect} />
    <Route path="/up4" component={Up4} />
    <Route path="/up4-1" component={Up4AltRedirect} />
    <Route path="/up5" component={Up5} />
    <Route path="/up5-1" component={Up5AltRedirect} />
    <Route path="/up6" component={Up6} />
    <Route path="/up6-1" component={Up6AltRedirect} />
    <Route path="/down1" component={Down1} />
    <Route path="/down1-1" component={Down1AltRedirect} />
    <Route path="/upsell01" component={Upsell01Redirect} />
    <Route path="/upsell01-1" component={Upsell01Alt} />
    <Route path="/upsell02" component={Upsell02} />
    <Route path="/upsell02-1" component={Upsell02Alt} />
    <Route path="/white" component={White} />
    <Route path="/admin" component={AdminRedirect} />
    <Route path="/stats" component={StatsRedirect} />
    <Route path="/instagram-engagement-tips" component={EngagementTips} />
    <Route path="/real" component={App} />
    <Route path="/niche" component={App} />
    <Route component={App} />
  </Switch>
  </Suspense>
  </Router>
);
