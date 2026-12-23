import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'infra/', 'node_modules/', 'coverage/'] },
  js.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-restricted-properties': [
        'error',
        {
          property: 'outerHTML',
          message: 'Build markup through the escaping helpers and innerHTML on a known container.',
        },
        {
          property: 'insertAdjacentHTML',
          message: 'Build markup through the escaping helpers and innerHTML on a known container.',
        },
        {
          object: 'document',
          property: 'write',
          message: 'document.write is not allowed.',
        },
      ],
    },
  },
  {
    files: ['site/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['scripts/**/*.mjs', 'test/**/*.js', '*.js'],
    languageOptions: { globals: globals.node },
  },
];
