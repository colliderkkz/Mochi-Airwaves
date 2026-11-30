import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const mode = process.argv.includes("--studio") ? "studio" : "test";
// These are LiveKit's public loopback-only --dev fixtures.
try {
  writeFileSync(
    `.dev.vars.${mode}`,
    "ADMIN_X_ID=test-host\nLIVEKIT_URL=ws://127.0.0.1:7880\nLIVEKIT_API_KEY=devkey\nLIVEKIT_API_SECRET=secret\n",
    { flag: "wx" },
  );
} catch (e) {
  if (e.code !== "EEXIST") throw e;
}
execFileSync(
  process.execPath,
  [
    "node_modules/cf/bin/cf",
    "d1",
    "migrations",
    "apply",
    "00000000-0000-4000-8000-000000000001",
    "--local",
    "--persist-to",
    `.local/${mode}-state`,
  ],
  { stdio: "inherit" },
);
