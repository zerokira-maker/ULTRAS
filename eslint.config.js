import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

// Simulation code (src/core, src/sim) must be deterministic and DOM-free:
// no wall clock, no Math.random, no UI imports. Use the engine RNG and the game date.
const determinismRules = {
  'no-restricted-properties': [
    'error',
    { object: 'Math', property: 'random', message: 'Use the engine RNG (src/core/rng.ts).' },
    { object: 'Date', property: 'now', message: 'Use the game date (world.date).' },
    { object: 'performance', property: 'now', message: 'Wall clock is not allowed in simulation.' },
  ],
  'no-restricted-syntax': [
    'error',
    {
      selector: "NewExpression[callee.name='Date']",
      message: 'Use src/core/date.ts (game dates are YYYY-MM-DD strings).',
    },
  ],
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        { group: ['react', 'react-dom', 'react/*'], message: 'Simulation must not depend on the UI.' },
        { group: ['**/ui/**', '@/ui/*', '**/render/**', '@/render/*'], message: 'Simulation must not depend on the UI.' },
        { group: ['dexie', '**/save/**', '@/save/*'], message: 'Persistence lives outside the simulation.' },
      ],
    },
  ],
};

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', 'node_modules', 'coverage', 'prove.local'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.worker },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/ui/**/*.{ts,tsx}', 'src/main.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    files: ['src/core/**/*.ts', 'src/sim/**/*.ts'],
    rules: determinismRules,
  },
  {
    files: ['tests/**/*.ts', 'e2e/**/*.ts', 'vite.config.ts', 'playwright.config.ts', 'eslint.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
);
