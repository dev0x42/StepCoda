// A local, read-only catalogue for the Vite dev and preview servers.
// The browser can request only an ID from a scan, never a filesystem path.
import { createHash } from "node:crypto";
import { lstat, open, readdir, realpath } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export function library(
  root = fileURLToPath(new URL("../Songs", import.meta.url)),
) {
  const prefix = "/__ddr_songs";
  let files = new Map();
  async function scan() {
    const found = new Map();
    async function visit(dir, prefix) {
      for (const item of await readdir(dir, { withFileTypes: true })) {
        if (item.name.startsWith(".") || item.name === "__MACOSX") continue;
        const path = join(dir, item.name);
        const name = prefix + item.name;
        if (item.isDirectory()) await visit(path, name + "/");
        else if (
          item.isFile() &&
          /\.(mp3|ogg|wav|sm|ssc|zip|ddr(pack)?\.json|png|jpe?g|mp4|webm|mpe?g)$/i.test(
            name,
          )
        ) {
          const id = createHash("sha256").update(name).digest("hex");
          found.set(id, { path, name });
        }
      }
    }
    try {
      if ((await lstat(root)).isDirectory()) await visit(root, "");
    } catch (error) {
      if (error.code !== "ENOENT" || error.path !== root) throw error;
    }
    files = found;
    return Array.from(found, ([id, entry]) => ({ id, path: entry.name }));
  }
  return async (req, res, next) => {
    if (!req.url.startsWith(prefix)) return next();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const fail = (code) => {
      res.statusCode = code;
      res.end();
    };
    const host = req.headers.host;
    if (
      req.method !== "GET" ||
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        req.socket.remoteAddress,
      ) ||
      !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
      req.headers["sec-fetch-site"] !== "same-origin" ||
      req.headers["x-ddr-library"] !== "1" ||
      (req.headers.origin &&
        req.headers.origin !== "http://" + host &&
        req.headers.origin !== "https://" + host)
    )
      return fail(403);
    try {
      if (req.url === prefix) {
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify(await scan()));
      }
      const file = files.get(req.url.slice(prefix.length + 1));
      if (
        !file ||
        req.url[prefix.length] !== "/" ||
        (await realpath(file.path)) !== file.path
      )
        return fail(404);
      const handle = await open(file.path, "r");
      try {
        const stat = await handle.stat();
        if (!stat.isFile()) return fail(404);
        res.setHeader("Content-Type", "application/octet-stream");
        res.setHeader("Content-Length", stat.size);
        await pipeline(handle.createReadStream(), res);
      } finally {
        await handle.close();
      }
    } catch {
      if (!res.headersSent) fail(404);
    }
  };
}
