import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: fileURLToPath(new URL("../../", import.meta.url)),
  test: {
    projects: [
      {
        test: {
          name: "capabilities",
          root: "capabilities",
          include: ["*/test/**/*.test.ts"],
          environment: "node",
        },
      },
    ],
  },
});
