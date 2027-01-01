#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {loadParser, memberName, parseSource, ROOT, walk} from './api-registry/extractor.mjs';
import {evaluateBaseline, writeBaseline} from './lib/baseline.mjs';
import {checkHandlers} from './lib/telegram-handlers.mjs';
import {suiteFor} from './lib/test-suites.mjs';

const guidance = {
  location: 'Use src/tests/integration/*.test.js, e2e/integration/*.spec.js or e2e-electron/*.spec.js.',
  moduleMock: 'Exercise the real app module.',
  fakeService: 'Use the real managers and provider.',
  sourceText: 'Assert visible behaviour and server requests instead of reading app source.',
  timer: 'Wait for a visible change or a server request.',
  extraBoot: 'The page outlives each Vitest scenario: keep one boot per file and put a separate scenario in its own file.'
};
const protectedFiles = new Set([
  'e2e-electron/badgeAlignmentProbe.spec.js',
  'src/tests/chatSelectionInteraction.test.js',
  'src/components/chat/bubblesSetLoaded.test.js',
  'src/components/chat/chatInputParameterContract.test.js'
]);
const parser = loadParser();
const baselinePath = join(ROOT, 'scripts/test-baseline.json');
const counts = {};
const totals = Object.fromEntries(Object.keys(guidance).map((rule) => [rule, 0]));
const locations = new Map();
const fakeName = /(?:mock|fake|stub)\w*(?:managers?|backend|provider)|(?:managers?|backend|provider)(?:mock|fake|stub)/i;
const serviceName = /^(?:backend|provider|managers?|(?:app|api)\w*Manager)$/i;
const readSource = /^(?:readSourceBundle(?:Entries)?|readDirSources|readFileOrBundle|collectSourceGraph|readSource|readSourceFile)$/;
const waits = /^(?:setTimeout|setInterval|sleep|delay|waitForTimeout|waitForDelay|requestAnimationFrame|requestIdleCallback)$/;

function isDataFile(value) {
  if(value?.type === 'LogicalExpression') return isDataFile(value.left) && isDataFile(value.right);
  return /^TG_API_SEED(?:_\w+)?$/.test(memberName(value)) ||
    /\.(?:json|png|jpe?g|webp|mp[34]|ogg|webm|zip|pdf)$/.test(value?.value);
}

function analyze(file) {
  const suite = suiteFor(file);
  const report = (rule, line = 1) => {
    const entry = counts[file] ??= {};
    entry[rule] = (entry[rule] ?? 0) + 1;
    ++totals[rule];
    locations.set(file + ':' + rule, line);
  };
  if(!suite) report('location');
  const source = readFileSync(join(ROOT, file), 'utf8');
  const ast = parseSource(source, file, parser);
  const aliases = new Map();
  const dataFiles = new Set();
  let boots = 0;
  walk(ast, (node) => {
    const line = node.loc?.start.line;
    if(node.type === 'ImportSpecifier') aliases.set(node.local.name, node.imported.name);
    if(node.type === 'ImportExpression' && node.source.value?.includes('?raw')) report('sourceText', line);
    if(node.type === 'ImportDeclaration') {
      if(fakeName.test(node.source.value)) report('fakeService', line);
      if(node.source.value.includes('?raw')) report('sourceText', line);
    }
    if(node.type === 'VariableDeclarator' || node.type === 'ObjectProperty') {
      const name = node.id?.name ?? node.key?.name ?? node.key?.value;
      const value = node.init ?? node.value;
      if(node.id?.name && (isDataFile(value) ||
        (value?.type === 'AwaitExpression' && memberName(value.argument.callee) === 'path'))) dataFiles.add(name);
      if(fakeName.test(name) || (serviceName.test(name) &&
        (value?.type === 'ObjectExpression' || memberName(value?.callee) === 'fn'))) report('fakeService', line);
    }
    if(node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') {
      if(fakeName.test(node.id?.name)) report('fakeService', line);
    }
    if(node.type === 'NewExpression' && node.callee.name === 'Promise' && waits.test(node.arguments[0]?.name)) {
      report('timer', line);
    }
    if(node.type !== 'CallExpression' && node.type !== 'OptionalCallExpression') return;
    const {callee, arguments: [arg]} = node;
    const name = callee.type === 'Import' ? 'import' : aliases.get(callee.name) ?? callee.name ?? memberName(callee);
    const owner = aliases.get(callee.object?.name) ?? callee.object?.name;
    if(['vi', 'vitest'].includes(owner) && ['mock', 'doMock'].includes(name)) {
      const target = arg?.value ?? arg?.source?.value ?? arg?.arguments?.[0]?.value;
      if(!target || /^(?:@|\.|\/|src\/)/.test(target)) report('moduleMock', line);
    }
    if(fakeName.test(name) || (name === 'require' && fakeName.test(arg?.value))) report('fakeService', line);
    if(['import', 'require'].includes(name) && arg?.value?.includes('?raw')) report('sourceText', line);
    if(readSource.test(name) || (suite !== 'electron' && ['readFile', 'readFileSync'].includes(name) &&
      !dataFiles.has(arg?.name) && !isDataFile(arg))) {
      report('sourceText', line);
    }
    if(waits.test(name) || (name === 'wait' && arg?.type === 'NumericLiteral')) report('timer', line);
    if(suite === 'integration' && ['boot', 'chatWithBob'].includes(name) && ++boots > 1) {
      report('extraBoot', line);
    }
  });
}

const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--deduplicate', '-z', '--',
  '*.test.*', '*.spec.*', '__tests__/**', '**/__tests__/**'], {cwd: ROOT, encoding: 'utf8'}).split('\0')
.filter((file) => /\.[cm]?[jt]sx?$/.test(file) && !protectedFiles.has(file) && existsSync(join(ROOT, file))).sort();
for(const file of files) analyze(file);

const {issues, count} = checkHandlers(parser);
const previous = JSON.parse(readFileSync(baselinePath, 'utf8'));
const stale = [];
for(const file of new Set([...Object.keys(previous), ...Object.keys(counts)])) {
  const result = evaluateBaseline(counts[file] ?? {}, previous[file], guidance);
  for(const {rule, guidance: hint} of result.regressions) {
    issues.push(`${file}:${locations.get(file + ':' + rule)} [${rule}] ${hint} Write a scenario against the Telegram API mock.`);
  }
  if(result.staleHigh.length) stale.push(file);
}
console.log(`Test rules: ${files.length} files, ${count} Telegram API handlers`, totals);
if(issues.length) {
  console.error(issues.join('\n'));
  process.exitCode = 1;
} else if(process.argv.includes('--update-baseline')) {
  writeBaseline(baselinePath, counts);
} else if(stale.length) {
  console.error(`Removed violations in ${stale.length} files. Lower the baseline with pnpm run lint:tests --update-baseline.`);
  process.exitCode = 1;
}
