import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

const appRoot = fileURLToPath(new URL("./app/", import.meta.url));
export default defineConfig({
  root: appRoot,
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
