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
      MEDIA: bindings.r2({ name: "mochi-airwaves-private" }),
      STUDIO: bindings.durableObject({
        worker: "mochi-airwaves",
        exportName: "Studio",
      }),
    },
  },
}));
