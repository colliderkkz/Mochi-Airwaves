import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
export const origin = "http://127.0.0.1:5180";
export async function studioSession(host) {
  const id = host ? "test-host" : "studio-listener",
    session = randomUUID();
  const response = await fetch(origin + "/api/station").catch(() => null);
  if (!response?.ok) throw new Error("请先运行 npm run dev:studio");
  const name = host ? "电台主" : "小岬",
    digest = createHash("sha256").update(session).digest("base64url");
  execFileSync(
    process.execPath,
    [
      "node_modules/cf/bin/cf",
      "d1",
      "raw",
      "00000000-0000-4000-8000-000000000001",
      "--local",
      "--persist-to",
      ".local/studio-state",
      "--sql",
      `INSERT OR IGNORE INTO users(id,name,handle) VALUES('${id}','${name}','local_preview'); INSERT INTO sessions VALUES('${digest}','${id}',unixepoch()+3600);`,
    ],
    { stdio: "ignore" },
  );
  return {
    name: "mochi_sid",
    value: session,
    url: origin,
    httpOnly: true,
    sameSite: "Lax",
  };
}
