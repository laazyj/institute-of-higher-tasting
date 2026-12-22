// @ts-check
import eslint from "@eslint/js";
import composurecdk from "@composurecdk/eslint-plugin";
import eslintConfigPrettier from "eslint-config-prettier/flat";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["node_modules/", "cdk.out/", "test/__snapshots__/"] },
  {
    files: ["**/*.{ts,mjs}"],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ["eslint.config.mjs"] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }],
    },
  },
  // composureCDK's builder invariants apply to app source; an application takes `recommended` alone.
  { files: ["src/**/*.ts"], extends: [composurecdk.configs.recommended] },
  { files: ["eslint.config.mjs"], extends: [tseslint.configs.disableTypeChecked] },
  eslintConfigPrettier,
);
