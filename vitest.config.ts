import { defineConfig, configDefaults } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
  test: { exclude: [...configDefaults.exclude, ".claude/**", "tests/**"] },
});
