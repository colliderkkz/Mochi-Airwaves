import { randomUUID } from "node:crypto";
import { parseEnv } from "node:util";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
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
const file = ".dev.vars." + mode;
const vars = parseEnv(readFileSync(file, "utf8"));
const endpoint = "http://127.0.0.1:" + (mode === "test" ? 5179 : 5180);
if (vars.SUPABASE_URL && vars.SUPABASE_URL !== endpoint)
  throw new Error("Local previews require the loopback storage fixture.");
if (!vars.SUPABASE_URL) appendFileSync(file, "\nSUPABASE_URL=" + endpoint + "\n");
if (!vars.SUPABASE_SERVICE_ROLE_KEY) appendFileSync(file, "\nSUPABASE_SERVICE_ROLE_KEY=" + randomUUID() + "\n");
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
