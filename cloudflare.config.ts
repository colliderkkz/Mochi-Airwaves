import { defineConfig, bindings, exports, triggers } from "cf/config";
export default defineConfig(({ mode }) => ({
  worker: {
    name: "mochi-airwaves",
    entrypoint: "./src/worker.js",
    compatibilityDate: "2026-06-01",
    triggers: [triggers.scheduled({ schedule: "7 * * * *" })],
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: [
        "/api/*",
        "/admin",
        "/podcast",
        "/live",
        "/letters",
        "/voice",
      ],
    },
    compatibilityFlags: ["nodejs_compat"],
    exports: { Studio: exports.durableObject({ storage: "sqlite" }) },
    env: {
      ASSETS: bindings.assets(),
      ...Object.fromEntries(
        [
          "SUPABASE_URL",
          "SUPABASE_SERVICE_ROLE_KEY",
          "X_LOGIN_VERIFIED",
          "LIVEKIT_BUILD_VERIFIED",
          "X_CLIENT_ID",
          "X_CLIENT_SECRET",
          "ADMIN_X_ID",
          "LIVEKIT_URL",
          "LIVEKIT_API_KEY",
          "LIVEKIT_API_SECRET",
        ].map((key) => [key, bindings.secret()]),
      ),
      DB: bindings.d1({
        name: "mochi-airwaves",
        id: ["development", "test", "studio"].includes(mode)
          ? "00000000-0000-4000-8000-000000000001"
          : process.env.MOCHI_D1_ID,
      }),
      API_LIMIT: bindings.rateLimit({ namespace: "47291", simple: { limit: 300, period: 60 } }),
      STUDIO: bindings.durableObject({
        worker: "mochi-airwaves",
        exportName: "Studio",
      }),
    },
  },
}));
