import { defineConfig } from "vite";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./manifest.json";

export default defineConfig({
  plugins: [
    crx({
      manifest,
      // Bundle the content script as a self-contained IIFE so Chrome never
      // dynamic-imports chrome-extension:// assets from the YouTube page
      // (that path logs "Unsafe attempt to load URL … Domains must match").
      contentScripts: {
        standaloneFiles: ["src/content/main.ts"],
      },
    }),
  ],
  test: {
    environment: "node",
    globals: true,
  },
});
