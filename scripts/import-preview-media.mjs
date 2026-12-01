import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const mode = process.argv[2];
if (!["studio", "test"].includes(mode)) throw new Error("Choose studio or test");
const state = [ "--local", "--persist-to", ".local/" + mode + "-state" ];
function cf(...args) {
  return execFileSync(process.execPath, ["node_modules/cf/bin/cf", ...args, ...state], { maxBuffer: 40 * 1024 * 1024 });
}
const sql = (statement) => JSON.parse(cf("d1", "raw", "00000000-0000-4000-8000-000000000001", "--sql", statement))[0].results.rows;
const items = sql("SELECT media,mime FROM items WHERE media IS NOT NULL AND NOT EXISTS(SELECT 1 FROM media_objects WHERE key=media)");
const dir = ".local/" + mode + "-media";
mkdirSync(dir, { recursive: true });
for (const [key, mime] of items) {
  if (!/^[a-f0-9-]{36}$/.test(key) || !["audio/wav","audio/mpeg","audio/ogg","audio/flac"].includes(mime))
    throw new Error("Unexpected legacy media metadata");
  const bytes = cf("r2", "objects", "get", key, "--bucket-name", "mochi-airwaves-private");
  if (!bytes.length) throw new Error("Missing local audio");
  const path = dir + "/" + key;
  try { writeFileSync(path, bytes, { flag: "wx" }); }
  catch (err) { if (err.code !== "EEXIST" || !readFileSync(path).equals(bytes)) throw err; }
  sql(`INSERT INTO media_objects VALUES('${key}',${bytes.length},'${mime}',unixepoch())`);
}
console.log("Imported local preview media:", items.length);
