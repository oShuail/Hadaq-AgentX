const env = import.meta.env;

export const API_URL = env.VITE_API_URL || "http://localhost:8000";
export const AGENTS_URL = env.VITE_AGENTS_URL || "http://localhost:8100";
export const WS_URL = `${API_URL.replace(/^http/, "ws")}/ws/live`;
// The core API (Spring, services/core): v2 inspections, the site priority list. Its /ws/live adds the v2 channels.
export const CORE_URL = env.VITE_CORE_URL || "http://localhost:8080";
export const CORE_WS = `${CORE_URL.replace(/^http/, "ws")}/ws/live`;
// Our own 3D model of the focus building (GLB in public/models/, with <name>.footprint.json next to it).
export const FOCUS_MODEL_URL = env.VITE_FOCUS_MODEL_URL ?? "/models/b01_v3.glb";

export const BUILDING_ID = "B01";
export const SITE = { lon: 46.5725, lat: 24.7336 }; // At-Turaif, origin of the 3D twin (public/site/site.json)

// A backend on the visitor's own machine (localhost) is only usable when the page itself is opened locally (npm run dev,
// or a phone on the laptop's network). On the hosted site (hadaq.vercel.app) such a URL is skipped: the app answers from
// its built-in fallbacks at once, with no failed request and no browser prompt for local network access.
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i;
const PRIVATE_HOST = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/i;
const pageHost = typeof window !== "undefined" ? window.location.hostname : "localhost";
const pageIsLocal = LOCAL_HOST.test(pageHost) || PRIVATE_HOST.test(pageHost);

/** False for a localhost / LAN backend when the page is served from the internet. */
export function reachable(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return pageIsLocal || !(LOCAL_HOST.test(host) || PRIVATE_HOST.test(host));
  } catch {
    return false;
  }
}

export const CORE_ON = reachable(CORE_URL);
export const API_ON = reachable(API_URL);
export const AGENTS_ON = reachable(AGENTS_URL);
