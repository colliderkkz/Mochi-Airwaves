import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";
export default defineConfig(({ mode }) => ({
  plugins: [
    cloudflare({
      persistState: {
        path: mode === "test" ? ".local/test-state" : ".local/state",
      },
    }),
  ],
  server: {
    host: "127.0.0.1",
    port: mode === "test" ? 5179 : 5173,
    strictPort: true,
  },
}));
