import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: cloudflare.ignorePatterns,
  overrides: [
    {
      files: ['backend/**/*.js', 'scripts/**/*.js', 'test/**/*.js'],
      env: {
        commonjs: true,
        node: true,
        browser: false,
      },
      rules: {
        // CommonJS backend, scripts, and tests use require() rather than ESM
        'typescript/no-require-imports': 'off',
        // CommonJS scripts cannot use top-level await without converting to ESM
        'unicorn/prefer-top-level-await': 'off',
      },
    },
    {
      files: ['backend/**/*.js', 'scripts/**/*.{js,mjs}', 'test/integration/**/*.js'],
      rules: {
        // Deliberate server, CLI script, and integration-harness logs
        'no-console': 'off',
      },
    },
    {
      files: ['frontend/js/**/*.js'],
      env: {
        browser: true,
        node: false,
      },
      rules: {
        // DOM addEventListener callbacks use async handlers directly
        'typescript/no-misused-promises': 'off',
        // Classic browser scripts wrap page helpers in DOMContentLoaded to avoid window globals
        'unicorn/consistent-function-scoping': 'off',
      },
    },
    {
      files: ['frontend/js/**/*.js'],
      excludeFiles: ['frontend/js/app.js'],
      globals: {
        App: 'readonly',
      },
    },
  ],
});
