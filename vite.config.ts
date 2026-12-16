import { library } from "./scripts/library.mjs";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const appRoot = fileURLToPath(new URL("./app/", import.meta.url));
const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
);
export default defineConfig({
  root: appRoot,
  plugins: [
    {
      name: "license-notices",
      transformIndexHtml(html) {
        const notices = ["LICENSE", "THIRD-PARTY-NOTICES.txt"]
          .map((file) => readFileSync(new URL(file, import.meta.url), "utf8"))
          .join("\n\n")
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;");
        return html
          .replace("__STEP_CODA_VERSION__", version)
          .replace("__STEP_CODA_NOTICES__", () => notices);
      },
    },
    {
      name: "local-song-library",
      configureServer(server) {
        server.middlewares.use(library());
      },
      configurePreviewServer(server) {
        server.middlewares.use(library());
      },
    },
  ],
  base: "./",
  server: {
    fs: {
      allow: [
        appRoot,
        fileURLToPath(new URL("./node_modules/", import.meta.url)),
      ],
    },
  },
  build: { outDir: "../dist", emptyOutDir: true },
});
