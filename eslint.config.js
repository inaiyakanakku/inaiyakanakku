import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

const reactCompilerWarnRules = Object.fromEntries(
  Object.keys(reactHooks.configs.recommended.rules || {})
    .filter((name) => name !== 'react-hooks/rules-of-hooks' && name !== 'react-hooks/exhaustive-deps')
    .map((name) => [name, 'warn'])
);

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      'dist-ssr/**',
      'build/**',
      'data/**',
      'scratch/**',
      'mobile/.expo/**',
      'mobile/android/**',
      'prisma/generated/**',
      'public/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Frontend React + Vite (src/) and Mobile React Native (mobile/)
  {
    files: ['src/**/*.{ts,tsx,js,jsx}', 'mobile/**/*.{ts,tsx,js,jsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.es2022,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactCompilerWarnRules,
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },

  // Node.js backend, serverless API handlers, Expo/Node build plugins, scripts, and tests
  {
    files: [
      'server/**/*.{js,mjs,cjs,ts}',
      'api/**/*.{js,mjs,cjs,ts}',
      'scripts/**/*.{js,mjs,cjs,ts}',
      'tests/**/*.{js,mjs,cjs,ts}',
      'mobile/plugins/**/*.{js,cjs}',
      'mobile/*.config.{js,cjs,mjs}',
      'vite.config.ts',
      'eslint.config.js',
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.node,
        ...globals.es2022,
      },
    },
  },

  // Chrome Extension scripts
  {
    files: ['extension/src/**/*.{js,mjs,ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.browser,
        ...globals.webextensions,
        ...globals.es2022,
      },
    },
  },

  // Shared baseline rules tuned to keep real hazards as errors and noisy checks as warnings
  {
    rules: {
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'no-useless-escape': 'warn',
      'no-useless-assignment': 'warn',
      'no-control-regex': 'warn',
      'no-extra-boolean-cast': 'warn',
      'preserve-caught-error': 'warn',
      'prefer-const': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-require-imports': 'warn',
      '@typescript-eslint/no-empty-object-type': 'warn',
      '@typescript-eslint/no-unused-expressions': [
        'warn',
        { allowShortCircuit: true, allowTernary: true },
      ],
      '@typescript-eslint/ban-ts-comment': 'warn',
      '@typescript-eslint/no-this-alias': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_|^err$|^e$',
        },
      ],
    },
  }
);
