import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

// PORT and BASE_PATH are only needed for the dev/preview server, not for `vite build`.
// Default to safe values so production CI builds succeed without these vars set.
const port = Number(process.env.PORT || "3000");
const basePath = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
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
    },
    // react-query is peered to React. Because the monorepo resolves two React
    // versions (web on 19.1.0, driver-app/Expo on 19.2.3), pnpm installs two
    // physical copies of @tanstack/react-query. Without deduping it here, Vite
    // bundles both: App.tsx's QueryClientProvider registers the client in one
    // copy's context while @workspace/api-client-react's useQuery/useMutation
    // read the other, throwing "No QueryClient set" and tripping the
    // ErrorBoundary on every data-fetching page. Force a single copy.
    dedupe: ["react", "react-dom", "@tanstack/react-query", "react-helmet-async"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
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
