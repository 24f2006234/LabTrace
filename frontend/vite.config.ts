import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": process.env.LABTRACE_API_PROXY || "http://127.0.0.1:8000",
    },
  },
  preview: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": process.env.LABTRACE_API_PROXY || "http://127.0.0.1:8000",
    },
  },
  plugins: [react(), tailwind()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("/node_modules/react-dom/") ||
            id.includes("/node_modules/scheduler/")
          )
            return "react-dom";
          if (
            id.includes("/node_modules/motion") ||
            id.includes("/node_modules/framer-motion/")
          )
            return "animation";
        },
      },
    },
  },
  test: { environment: "jsdom", env: { VITE_USE_MOCKS: "true" } },
});
