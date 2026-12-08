import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: cloudflare.ignorePatterns,
  rules: {
    'no-promise-executor-return': 'off',
    'no-throw-literal': 'off',
    'no-useless-assignment': 'off',
    'quality/no-array-filter-map': 'off',
    'quality/no-conditional-empty-object-spread': 'off',
    'typescript/no-floating-promises': 'off',
    'typescript/no-misused-promises': 'off',
    'typescript/require-array-sort-compare': 'off',
    'typescript/unbound-method': 'off',
    'unicorn/catch-error-name': 'off',
    'unicorn/consistent-function-scoping': 'off',
    'unicorn/numeric-separators-style': 'off',
    'unicorn/prefer-at': 'off',
    'unicorn/prefer-dom-node-append': 'off',
    'unicorn/prefer-node-protocol': 'off',
    'unicorn/prefer-number-properties': 'off',
    'unicorn/prefer-set-has': 'off',
    'unicorn/prefer-string-raw': 'off',
    'unicorn/prefer-string-replace-all': 'off',
    'unicorn/prefer-top-level-await': 'off',
  },
  overrides: [
    {
      files: ['backend/**/*.js', 'scripts/**/*.js', 'test/**/*.js'],
      env: {
        commonjs: true,
        node: true,
        browser: false,
      },
      rules: {
        'typescript/no-require-imports': 'off',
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
