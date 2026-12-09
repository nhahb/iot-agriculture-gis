import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("maplibre-gl") || id.includes("@mapbox/mapbox-gl-draw")) {
            return "vendor-map";
          }
          if (id.includes("@turf")) {
            return "vendor-turf";
          }
          if (id.includes("recharts") || id.includes("d3-")) {
            return "vendor-charts";
          }
          if (id.includes("lucide-react")) {
            return "vendor-icons";
          }
          if (
            id.includes("react-dom") ||
            id.includes("react-router") ||
            id.includes("socket.io-client") ||
            id.includes("axios")
          ) {
            return "vendor-core";
          }
        },
      },
    },
  },
});
