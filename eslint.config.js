import js from '@eslint/js';
import hooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// Imports go down only: web -> render -> physics -> core (docs/ARCHITECTURE.md).
const ban = (...names) => ({
  'no-restricted-imports': ['error', { patterns: names.map((n) => ({ group: [n, `${n}/*`] })) }],
});
const ui = ['react', 'react-dom', 'zustand', 'i18next', '@ultrasim/web'];
const noScreen = {
  'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'navigator', 'location'],
};

export default defineConfig(
  { ignores: ['**/dist/**', 'legacy/**', 'docs/**', 'playwright-report/**', 'test-results/**'] },
  js.configs.recommended,
  tseslint.configs.strict,
  hooks.configs.flat.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
  {
    files: ['packages/core/src/**'],
    rules: { ...noScreen, ...ban('@ultrasim/physics', '@ultrasim/render', ...ui) },
  },
  { files: ['packages/physics/src/**'], rules: { ...noScreen, ...ban('@ultrasim/render', ...ui) } },
  { files: ['packages/render/src/**'], rules: ban(...ui) },
);
