import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'infra/cdk.out/**',
      'frontend/playwright-report/**',
      'frontend/test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // `_name` marks a value that is deliberately unused (e.g. omitted when destructuring).
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' },
      ],
    },
  },
  {
    // Tests read loosely-typed JSON responses and mock bodies.
    files: [
      '**/test/**/*.ts',
      '**/*.test.{ts,tsx}',
      'frontend/e2e/**/*.ts',
      'frontend/src/test/**/*.{ts,tsx}',
    ],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    files: ['backend/**/*.ts', 'infra/**/*.{ts,mjs}', '*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // Plain scripts served as-is to the browser (e.g. the pre-render theme script).
    files: ['frontend/public/**/*.js'],
    languageOptions: { globals: globals.browser, sourceType: 'script' },
  },
  {
    files: ['frontend/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['frontend/playwright.config.ts', 'frontend/vite.config.ts', 'frontend/e2e/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
);
