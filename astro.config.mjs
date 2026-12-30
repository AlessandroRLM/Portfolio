import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://alessandrorlm.github.io",
  base: "/Portfolio",
  output: "static",
  vite: {
    envPrefix: ["PUBLIC_", "VITE_"],
  },
});
