import baseConfig from '../../eslint.config.mjs';

export default [
  ...baseConfig,
  {
    // Ignore generated Prisma contract declarations and hand-written JS in src
    ignores: [
      'src/prisma/contract.d.ts',
      'src/**/*.js',
      'dist/**',
    ],
  },
  {
    files: ['**/*.json'],
    rules: {
      '@nx/dependency-checks': [
        'error',
        {
          ignoredFiles: ['{projectRoot}/eslint.config.{js,cjs,mjs,ts,cts,mts}'],
        },
      ],
    },
    languageOptions: {
      parser: await import('jsonc-eslint-parser'),
    },
  },
];
