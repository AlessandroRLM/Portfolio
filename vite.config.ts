import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/Portfolio/",
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        en: resolve(__dirname, "en/index.html"),
      },
    },
  },
});
