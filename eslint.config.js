import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'default-case-last': 'error',
      eqeqeq: 'error',
      'no-nested-ternary': 'error',
      'no-shadow': 'error',
      'no-unused-vars': 'error',
      'no-use-before-define': ['error', { functions: false, variables: false }],
      'no-var': 'error',
      'object-shorthand': 'error',
      'prefer-const': 'error',
    },
  },
  { files: ['public/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['host/**/*.mjs', 'test/**/*.js', '*.js'], languageOptions: { globals: globals.node } },
  {
    files: ['src/**/*.js'],
    languageOptions: { globals: globals['shared-node-browser'] },
  },
  prettier,
];
