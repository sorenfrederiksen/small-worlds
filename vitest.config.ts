import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Entities build THREE materials/textures (no WebGL needed), so a DOM
    // environment lets us exercise the simulation without a renderer.
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
  },
});
