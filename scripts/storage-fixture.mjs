import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import { parseEnv } from "node:util";

// Only registered by the test and studio Vite dev servers, both bound to loopback.
export function privateStorageFixture(mode) {
  return {
    name: "local-private-storage-fixture",
    apply: "serve",
    async configureServer(server) {
      const vars = parseEnv(await readFile(".dev.vars." + mode, "utf8"));
      const dir = ".local/" + mode + "-media";
      await mkdir(dir, { recursive: true });
      server.middlewares.use("/storage/v1/", async (req, res) => {
        if (!vars.SUPABASE_SERVICE_ROLE_KEY || req.headers.authorization !== "Bearer " + vars.SUPABASE_SERVICE_ROLE_KEY) {
          res.writeHead(401).end(); return;
        }
        if (req.method === "GET" && req.url === "/bucket/mochi-private") {
          res.writeHead(200, { "Content-Type": "application/json" }).end('{"public":false}'); return;
        }
        const match = /^\/object\/(authenticated\/)?mochi-private\/([0-9a-f-]{36})$/.exec(req.url);
        if (!match) { res.writeHead(404).end(); return; }
        const path = dir + "/" + match[2];
        try {
          if (req.method === "POST" && !match[1]) {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            await writeFile(path, Buffer.concat(chunks), { flag: "wx" });
            res.writeHead(200).end();
          } else if (req.method === "DELETE" && !match[1]) {
            await unlink(path);
            res.writeHead(200).end();
          } else if (["GET", "HEAD"].includes(req.method) && match[1]) {
            const data = await readFile(path);
            const range = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || "");
            if (range) {
              const part = data.subarray(Number(range[1]), Number(range[2]) + 1);
              res.writeHead(206, { "Content-Length": part.length, "Content-Range": `bytes ${range[1]}-${range[2]}/${data.length}` }).end(part);
            } else res.writeHead(200, { "Content-Length": data.length }).end(data);
          } else res.writeHead(405).end();
        } catch (err) { res.writeHead(err.code === "ENOENT" ? 404 : 500).end(); }
      });
    },
  };
}
