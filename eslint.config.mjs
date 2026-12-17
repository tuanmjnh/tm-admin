import { FlatCompat } from "@eslint/eslintrc";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  {
    ignores: [
      "nuxt4-cms-main/**",
      ".next/**",
      ".next-tenants/**",
      ".open-next/**",
      ".wrangler/**",
      ".vercel/**",
      ".netlify/**",
      "out/**",
      "next-env.d.ts",
      "open-next.config.ts",
    ],
  },
  ...compat.extends("next/core-web-vitals"),
];

export default eslintConfig;
