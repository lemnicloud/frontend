import { defineConfig, mergeConfig } from "vite";
import base from "./vite.config.ts";

// Local preview. /api is the live console, so the service page has real data.
export default mergeConfig(
  base,
  defineConfig({
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target: "https://angelcloud.lemniskett.moe",
          changeOrigin: true,
          secure: true,
          ws: true,
          headers: { origin: "https://angelcloud.lemniskett.moe" },
        },
      },
    },
  }),
);
