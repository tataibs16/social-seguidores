import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

const rawPort = process.env.PORT;

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH;

if (!basePath) {
  throw new Error(
    "BASE_PATH environment variable is required but was not provided.",
  );
}

// In dev, the proxy routes root-level upsell paths (e.g. /up1) to this Vite
// server which has base "/v1/". Vite rejects non-base paths with 404.
// This plugin rewrites those paths so Vite's SPA fallback serves index.html;
// the browser URL stays unchanged so the dynamic Router base picks it up.
const rootPathFallbackPlugin = {
  name: "root-path-spa-fallback",
  configureServer(server: import("vite").ViteDevServer) {
    server.middlewares.use((req, _res, next) => {
      const url = req.url ?? "/";
      const isViteInternal =
        url.startsWith("/@") || url.startsWith("/node_modules/");
      const isUnderBase = url.startsWith("/v1/") || url === "/v1";
      if (!isViteInternal && !isUnderBase) {
        // Rewrite to base so Vite's SPA fallback serves index.html.
        // The browser URL (and therefore window.location) is untouched.
        req.url = "/v1/" + url.replace(/^\//, "");
      }
      next();
    });
  },
};

const perfPlugin = {
  name: "font-preload-async-css",
  transformIndexHtml: {
    enforce: "post" as const,
    handler(html: string, ctx: { bundle?: Record<string, unknown> }) {
      if (!ctx.bundle) return html;

      const fontKeys = Object.keys(ctx.bundle).filter((k) => k.endsWith(".woff2"));
      const mainFont = fontKeys.find((k) => k.includes("LDIoaomQ"));
      let preloads = "";
      if (mainFont) {
        const href = basePath.endsWith("/")
          ? `${basePath}${mainFont}`
          : `${basePath}/${mainFont}`;
        preloads = `<link rel="preload" as="font" type="font/woff2" href="${href}" crossorigin>`;
      }

      html = html.replace(
        /<link rel="stylesheet" crossorigin href="([^"]+)">/g,
        (_: string, href: string) =>
          `<link rel="preload" as="style" href="${href}" onload="this.onload=null;this.rel='stylesheet'"><noscript><link rel="stylesheet" href="${href}"></noscript>`,
      );

      if (preloads) {
        html = html.replace("</head>", `  ${preloads}\n  </head>`);
      }

      return html;
    },
  },
};

export default defineConfig({
  base: basePath,
  plugins: [
    rootPathFallbackPlugin,
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
    perfPlugin,
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
      "react": "preact/compat",
      "react-dom": "preact/compat",
      "react-dom/client": "preact/compat/client",
      "react/jsx-runtime": "preact/jsx-runtime",
      "react/jsx-dev-runtime": "preact/jsx-runtime",
    },
    dedupe: ["preact"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react") || id.includes("node_modules/react-dom") || id.includes("node_modules/wouter")) {
            return "vendor";
          }
        },
      },
    },
  },
  server: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
