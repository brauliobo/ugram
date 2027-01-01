export const contracts = [
  'src/tests/backendContract.test.js',
  'src/backends/memory/conformance.test.js',
  'src/backends/memory/uiContract.test.js'
];

export function suiteFor(file) {
  if(contracts.includes(file)) return 'contracts';
  if(file.startsWith('src/tests/integration/') && file.endsWith('.test.js')) return 'integration';
  if(file.startsWith('e2e/integration/') && file.endsWith('.spec.js')) return 'browser';
  if(file.startsWith('e2e-electron/') && file.endsWith('.spec.js')) return 'electron';
  if(file.startsWith('src/tests/api/') && file.endsWith('.test.js')) return 'api';
}
