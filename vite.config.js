import { existsSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// O manifesto é a referência do resource, mesmo quando a interface usa dist/.
const isFiveM = existsSync(fileURLToPath(new URL("../fxmanifest.lua", import.meta.url)));

export default defineConfig({
  plugins: [
    svelte({
      // NUI de jogo é mouse-only → a11y de teclado não se aplica; e `params` é
      // injetado pelo svelte-spa-router (declarado mas nem sempre usado).
      onwarn(warning, handler) {
        if (warning.code.startsWith('a11y-')) return;
        if (warning.code === 'unused-export-let') return;
        handler(warning);
      },
    }),
  ],
  base: "./",
  resolve: {
    extensions: [".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx", ".json", ".svelte"],
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    outDir: isFiveM ? "../dist" : "dist",
    // Preserva dist/build, usado pela integração com o servidor.
    emptyOutDir: !isFiveM,
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    minify: "terser",
    terserOptions: {
      format: { comments: false },
    },
    rollupOptions: {
      output: {
        format: "iife",
        inlineDynamicImports: true,
        entryFileNames: "app.js",
        chunkFileNames: "[name].js",
        assetFileNames: (assetInfo) =>
          assetInfo.name && assetInfo.name.endsWith(".css")
            ? "style.css"
            : "[name].[ext]",
      },
    },
  },
});
