import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import noUnsanitized from 'eslint-plugin-no-unsanitized';
import security from 'eslint-plugin-security';
import globals from 'globals';
import ts from 'typescript-eslint';

const drawn = { methods: ['backSvg', 'faceSvg', 'symbolAt'] };

export default ts.config(
  { ignores: ['dist/'] },
  js.configs.recommended,
  security.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      // These two flag every array index and every file name held in a variable.
      'security/detect-non-literal-fs-filename': 'off',
      'security/detect-object-injection': 'off',
      'default-case-last': 'error',
      eqeqeq: 'error',
      'no-nested-ternary': 'error',
      'no-var': 'error',
      'object-shorthand': 'error',
      'prefer-const': 'error',
    },
  },
  {
    files: ['**/*.ts'],
    extends: [ts.configs.recommendedTypeChecked, ts.configs.stylisticTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      // An error that is safe to ignore is handled by an empty function.
      '@typescript-eslint/no-empty-function': ['error', { allow: ['arrowFunctions'] }],
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/no-use-before-define': ['error', { functions: false, variables: false }],
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: true },
      ],
    },
  },
  {
    // Markup may only come from the functions that draw cards and symbols, never from players.
    files: ['src/client/**/*.ts'],
    plugins: { 'no-unsanitized': noUnsanitized },
    rules: {
      'no-unsanitized/method': ['error', { escape: drawn }, { setHtml: { properties: [1] } }],
      'no-unsanitized/property': ['error', { escape: drawn }],
    },
  },
  {
    files: ['test/**/*.ts'],
    rules: {
      // node:test runs the tests it is given, so their promises need no handling.
      '@typescript-eslint/no-floating-promises': [
        'error',
        { allowForKnownSafeCalls: [{ from: 'package', name: 'test', package: 'node:test' }] },
      ],
    },
  },
  { files: ['*.js'], languageOptions: { globals: globals.node } },
  prettier,
);
