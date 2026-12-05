import node from '@repo/eslint-config/node';

export default [
  ...node,
  {
    ignores: ['playwright-report/**', 'test-results/**', '.auth/**'],
  },
];
