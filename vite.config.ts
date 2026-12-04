import { defineConfig } from "vite";

export default defineConfig({
  // Relative base so the build works when published under a subpath
  base: "./",
  server: {
    host: "0.0.0.0",
    port: 5173,
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
  },
});
