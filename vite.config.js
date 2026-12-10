import { privateStorageFixture } from "./scripts/storage-fixture.mjs";
import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";
export default defineConfig(({ mode }) => ({
  plugins: [
    ...(["test", "studio"].includes(mode) ? [privateStorageFixture(mode)] : []),
    cloudflare({
      inspectorPort: mode === "test" ? 9230 : undefined,
      persistState: {
        path: ["studio", "test"].includes(mode)
          ? `.local/${mode}-state`
          : ".local/state",
      },
    }),
  ],
  server: {
    host: "127.0.0.1",
    port: mode === "test" ? 5179 : mode === "studio" ? 5180 : 5173,
    strictPort: true,
    fs: { deny: [".env", ".env.*", ".dev.vars*", "**/.local/**", "**/.cloudflare/**", "**/.wrangler/**", "*.{crt,pem}", "**/.git/**"] },
  },
}));
