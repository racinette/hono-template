// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// Types and the language. What belongs where, and what may import what, is the espalier's (espalier/).
export default tseslint.config(
  {
    ignores: [
      'src/database/types.gen.ts',
      'src/routes.gen.ts',
      'node_modules',
      'dist',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true },
      ],
      // node:test runs what describe and test return; nothing is left floating.
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          allowForKnownSafeCalls: [
            {
              from: 'package',
              package: 'node:test',
              name: ['describe', 'test', 'it', 'suite'],
            },
          ],
        },
      ],
    },
  },
  {
    files: ['test/**/*.ts'],
    rules: {
      // Fakes answer at once yet must keep the async signatures they stand in for.
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    // Here and not in the espalier since a line that needs one says why, in the comment that lets it.
    files: ['src/routes/**', 'src/shared/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'MemberExpression[property.name=/OrThrow/]',
          message:
            'Only where a missing row is a mistake, said in a comment here: otherwise read the row or undefined.',
        },
      ],
    },
  },
);
