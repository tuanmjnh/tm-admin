import { defineConfig } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  {
    ignores: [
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
  {
    extends: [...nextCoreWebVitals],
    rules: {
      // React Compiler rules introduced as errors in eslint-config-next@16.
      // Downgraded to warn for the Next 15 -> 16 upgrade so existing components can be refactored incrementally.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
    },
  },
]);
