import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { basename } from "node:path";

// Use only the reviewed static build. Fail on changed Vite references rather
// than shipping a file that silently needs a sibling assets directory.
export function portableHtml(paths) {
  const read = (file) => readFileSync("dist/" + file);
  const asset = (prefix, ext = ".js") =>
    paths.find(
      (p) => p.startsWith("assets/" + prefix + "-") && p.endsWith(ext),
    );
  const script = asset("index");
  const css = asset("index", ".css");
  const analysis = asset("analysis.worker");
  const speed = asset("speed.worker");
  const encoder = asset("lamejs");
  const replace = (text, key, value) => {
    const parts = text.split(key);
    assert.equal(parts.length, 2, "Expected one reference to " + key);
    return parts.join(value);
  };

  // file: pages cannot reliably load module workers from sibling files or
  // blob URLs. Data URLs keep all three modules available without a server.
  const moduleUrl = (file) =>
    "data:text/javascript;base64," + read(file).toString("base64");
  const worker = read(speed).toString();
  assert(worker.includes(basename(encoder)));
  const code = `
// Replace just this data URL to supply another compatible LAME module.
const portableEncoder = "${moduleUrl(encoder)}";
const portableSpeed = "data:text/javascript;charset=utf-8," + encodeURIComponent(
  ${JSON.stringify(worker)}.replace("${basename(encoder)}", portableEncoder)
);
`;
  let app = replace(
    read(script).toString(),
    basename(analysis),
    moduleUrl(analysis),
  );
  const name = basename(speed);
  const literal = ["'", '"', "\`"]
    .map((q) => q + name + q)
    .find((s) => app.includes(s));
  assert(literal, "Missing worker URL for " + name);
  app = replace(app, literal, "portableSpeed");
  assert(!/<\/script/i.test(code + app));
  assert(!/<\/style/i.test(read(css).toString()));
  let html = replace(
    read("index.html").toString(),
    `<script type="module" crossorigin src="./${script}"></script>`,
    `<script type="module">${code}\n${app}</script>`,
  );
  html = replace(
    html,
    `<link rel="stylesheet" crossorigin href="./${css}">`,
    `<style>${read(css)}</style>`,
  );
  const demo = "audio/signal-relay.mp3";
  html = replace(
    html,
    `src="./${demo}"`,
    `src="data:audio/mpeg;base64,${read(demo).toString("base64")}"`,
  );
  const notices = ["LICENSE", "THIRD-PARTY-NOTICES.txt"]
    .map((file) => read(file).toString())
    .join("\n\n");
  const escaped = notices.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  return replace(
    html,
    "</body>",
    `<footer style="width:min(90%,1050px);margin:24px auto">
  <details><summary>License and third-party notices</summary>
  <pre style="white-space:pre-wrap;overflow-wrap:anywhere">${escaped}</pre></details>
</footer></body>`,
  );
}
