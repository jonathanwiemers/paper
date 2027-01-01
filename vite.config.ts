import { defineConfig } from "vite";

const notice = `/*! Paper, MIT, https://github.com/jonathanwiemers/paper
 * Font: Schibsted Grotesk, Copyright 2023 The Schibsted-Grotesk Project Authors
 * (https://github.com/schibsted/schibsted-grotesk), SIL Open Font License 1.1, https://scripts.sil.org/OFL */`;

/* Two builds from one source: the file Home Assistant loads, and the web page that shows the cards. */
export default defineConfig(({ mode }) => ({
  base: "./",
  root: mode == "site" ? "site" : undefined,
  publicDir: false,
  css: { transformer: "lightningcss" },
  build: {
    target: "safari18.2",
    cssTarget: "safari18.2",
    license: false,
    ...(mode == "site"
      ? {
          outDir: "../dist-site",
          emptyOutDir: true,
          rollupOptions: { input: ["site/index.html", "site/board.html", "site/energy.html"] },
        }
      : {
          lib: { entry: "src/paper.ts", formats: ["es"], fileName: () => "paper.js" },
          rolldownOptions: { output: { minify: true, postBanner: notice } },
        }),
  },
}));
