import { FlatCompat } from "@eslint/eslintrc";
import tseslint from "typescript-eslint";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const serverOnlyFromUi = {
  group: ["@/server/infra/db", "@/generated/*", "@prisma/*"],
  message: "UI/routes must go through @/server/domain/* (layer rule, architecture.md §3.1).",
};

export default tseslint.config(
  {
    ignores: [
      "mobile/**",
      ".next/**",
      ".next-build/**",
      ".next-strict/**",
      "node_modules/**",
      "src/generated/**",
      "playwright-report/**",
      "test-results/**",
      "coverage/**",
      "next-env.d.ts",
      "scripts/**/*.mjs",
      "*.config.mjs",
    ],
  },
  ...compat.extends("next/core-web-vitals"),
  ...tseslint.configs.recommendedTypeChecked.map((c) => ({ ...c, files: ["**/*.ts", "**/*.tsx"] })),
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: dirname(fileURLToPath(import.meta.url)) },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/only-throw-error": "off",
      "@typescript-eslint/require-await": "off",
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    files: ["src/app/**", "src/components/**"],
    rules: { "no-restricted-imports": ["error", { patterns: [serverOnlyFromUi] }] },
  },
  {
    files: ["src/server/domain/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["next", "next/*", "react", "react-dom", "@/app/*", "@/components/*"],
              message: "Domain code is framework-free (architecture.md §3.1).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/lib/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/server/*", "server-only"],
              message: "src/lib is isomorphic: no server-only imports.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["prisma/**", "scripts/**", "tests/**", "*.config.ts"],
    rules: { "no-console": "off" },
  },
);
