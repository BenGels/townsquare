import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [
    vue({
      template: {
        transformAssetUrls: {
          audio: ["src"], // not one of the defaults
          img: ["src"],
          source: ["src"],
          video: ["src", "poster"],
          image: ["xlink:href", "href"],
        },
      },
    }),
  ],
  build: {
    // the Storyteller may play on an older tablet
    target: ["es2020", "safari14"],
    sourcemap: true,
    chunkSizeWarningLimit: 1500,
  },
  css: {
    preprocessorOptions: { scss: { silenceDeprecations: ["import"] } },
  },
  server: {
    port: 8080,
    // accounts API of the local server, see server/README.md
    proxy: { "/api/": "http://localhost:8081" },
  },
});
