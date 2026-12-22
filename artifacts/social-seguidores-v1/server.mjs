import http from "http";
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "dist/public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

const COMPRESSIBLE = new Set([".html", ".js", ".mjs", ".css", ".svg", ".json", ".txt"]);

function getCacheControl(filePath) {
  const base = path.basename(filePath);
  if (base.endsWith(".woff2")) return "public, max-age=31536000, immutable";
  if (/\-[A-Za-z0-9_-]{8,}\.(js|css|webp|png|jpg|jpeg)$/.test(base)) {
    return "public, max-age=31536000, immutable";
  }
  if (base.endsWith(".html")) return "no-cache, no-store, must-revalidate";
  return "public, max-age=86400";
}

const cache = new Map();

function readFile(filePath) {
  if (cache.has(filePath)) return cache.get(filePath);
  const data = fs.readFileSync(filePath);
  if (cache.size < 200) cache.set(filePath, data);
  return data;
}

const server = http.createServer((req, res) => {
  let urlPath = req.url.split("?")[0].split("#")[0];

  const BASE = "/v1";

  // Strip /v1 prefix when present so the file lookup works correctly.
  // Paths without the prefix (e.g. /up1, /down1) fall through as-is —
  // the SPA fallback below will serve index.html for any unknown path.
  if (urlPath.startsWith(BASE)) {
    urlPath = urlPath.slice(BASE.length) || "/";
  }

  let filePath = path.normalize(path.join(PUBLIC_DIR, decodeURIComponent(urlPath)));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end();
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(PUBLIC_DIR, "index.html");
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] || "application/octet-stream";
  const cc = getCacheControl(filePath);

  // When serving the HTML entry point, rescue UTMs that the Replit proxy dropped.
  // The proxy intercepts GET / and 302s to /v1/ without query params.
  // However, browsers send the full original URL in the Referer header when
  // following a same-origin redirect — so we can read UTMs from there and
  // set a short-lived cookie that the React app picks up before any injections.
  const UTM_KEYS = ["utm_source","utm_medium","utm_campaign","utm_term","utm_content","src","fbclid","gclid","front"];
  let utmCookie = null;
  if (ext === "" || ext === ".html") {
    try {
      const referer = req.headers["referer"] || req.headers["referrer"] || "";
      if (referer) {
        const refUrl = new URL(referer);
        // Only rescue when coming from the root path (the proxy redirect scenario)
        if (refUrl.pathname === "/" || refUrl.pathname === "") {
          const parts = [];
          for (const key of UTM_KEYS) {
            const val = refUrl.searchParams.get(key);
            if (val && val.length > 0) parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(val));
          }
          if (parts.length > 0) utmCookie = parts.join("&");
        }
      }
    } catch { /* ignore */ }
  }

  const responseHeaders = utmCookie
    ? { "Set-Cookie": "vy_utm_ref=" + encodeURIComponent(utmCookie) + "; Path=/; Max-Age=30; SameSite=Lax" }
    : {};

  const headers = {
    "Content-Type": mime,
    "Cache-Control": cc,
    ...responseHeaders,
    "X-Content-Type-Options": "nosniff",
  };

  const acceptsGzip = (req.headers["accept-encoding"] || "").includes("gzip");

  if (COMPRESSIBLE.has(ext) && acceptsGzip) {
    const raw = readFile(filePath);
    zlib.gzip(raw, { level: 6 }, (err, compressed) => {
      if (err) {
        headers["Content-Length"] = raw.length;
        res.writeHead(200, headers);
        res.end(raw);
        return;
      }
      headers["Content-Encoding"] = "gzip";
      headers["Content-Length"] = compressed.length;
      res.writeHead(200, headers);
      res.end(compressed);
    });
  } else {
    const data = readFile(filePath);
    headers["Content-Length"] = data.length;
    res.writeHead(200, headers);
    res.end(data);
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Static server running on port ${PORT}`);
});
