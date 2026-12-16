import next from "eslint-config-next/core-web-vitals";

const config = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "freebuff-sites-build/**",
      ".open-next/**",
      "next-env.d.ts",
      "freebuff.open-next.config.ts",
    ],
  },
  ...next,
  {
    rules: {
      // Loading persisted settings, resetting the detail tab on symbol change and
      // toggling loading flags are intentional mount/sync effects in this app.
      "react-hooks/set-state-in-effect": "off",
    },
  },
];

export default config;
