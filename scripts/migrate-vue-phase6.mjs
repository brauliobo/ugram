#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {babelParse, compileScript, parse as parseSfc, registerTS} from '@vue/compiler-sfc';
import ts from 'typescript';
import {
  discoverFiles,
  outputPathFor,
  transpileSource,
  writePlan
} from './transpile-first-party.mjs';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const SFC_ROOTS = [path.join(REPO_ROOT, 'src/vue'), path.join(REPO_ROOT, 'src/components')];
const VUE_ROOT = path.join(REPO_ROOT, 'src/vue');
const TYPE_BASELINE_REVISION = '749652ed9';
const MIGRATION_EXCLUSIONS = [
  (filePath) => filePath.endsWith('E2eHarness.ts'),
  (filePath) => filePath.endsWith('.test.ts'),
  (filePath) => filePath.endsWith('.spec.ts'),
  (filePath) => filePath.endsWith('.d.ts')
];

registerTS(() => ts);

const baselineFiles = new Set(
  execFileSync('git', ['ls-tree', '-r', '--name-only', TYPE_BASELINE_REVISION], {cwd: REPO_ROOT, encoding: 'utf8'})
  .trim()
  .split('\n')
  .filter(Boolean)
);
const baselineContent = new Map();

function getBaselinePath(filePath) {
  const relativePath = path.relative(REPO_ROOT, filePath).split(path.sep).join('/');
  return baselineFiles.has(relativePath) ? relativePath : undefined;
}

function readBaselineFile(filePath) {
  const relativePath = getBaselinePath(filePath);
  if(!relativePath) return undefined;
  if(!baselineContent.has(relativePath)) {
    baselineContent.set(relativePath, execFileSync(
      'git',
      ['show', `${TYPE_BASELINE_REVISION}:${relativePath}`],
      {cwd: REPO_ROOT, encoding: 'utf8'}
    ));
  }
  return baselineContent.get(relativePath);
}

const COMPILER_FS = {
  fileExists: (filePath) => fs.existsSync(filePath) || !!getBaselinePath(filePath),
  readFile: (filePath) => {
    try {
      return fs.readFileSync(filePath, 'utf8');
    } catch{
      return readBaselineFile(filePath);
    }
  },
  realpath: (filePath) => fs.existsSync(filePath) ? fs.realpathSync.native(filePath) : filePath
};

function compareNames(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function collectVueFiles() {
  return SFC_ROOTS
  .flatMap((root) => collectFiles(root))
  .sort(compareNames);
}

function collectFiles(directory) {
  const files = [];
  const entries = fs.readdirSync(directory, {withFileTypes: true});
  entries.sort((left, right) => compareNames(left.name, right.name));

  for(const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if(entry.isDirectory()) files.push(...collectFiles(entryPath));
    else if(entry.isFile() && entryPath.endsWith('.vue')) files.push(entryPath);
  }

  return files;
}

function getGlobalTypeFiles() {
  const configPath = path.join(REPO_ROOT, 'src/vue/tsconfig.json');
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if(config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));

  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, path.dirname(configPath));
  return parsed.fileNames.filter((filePath) => filePath.endsWith('.d.ts'));
}

function getMacroName(node) {
  return ts.isIdentifier(node.expression) ? node.expression.text : undefined;
}

function getTypeArguments(node) {
  return node.typeArguments || node.typeParameters;
}

function getExportedComponentObject(content, filePath) {
  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const exportAssignment = sourceFile.statements.find((statement) => ts.isExportAssignment(statement));
  if(!exportAssignment) throw new Error(`Cannot find the default export in ${filePath}`);

  let expression = exportAssignment.expression;
  if(ts.isCallExpression(expression)) expression = expression.arguments[0];
  if(!expression || !ts.isObjectLiteralExpression(expression)) {
    throw new Error(`Cannot find the component options object in ${filePath}`);
  }

  return {sourceFile, object: expression};
}

function getComponentOption(content, filePath, optionName) {
  const {sourceFile, object} = getExportedComponentObject(content, filePath);
  const property = object.properties.find((candidate) => {
    if(!ts.isPropertyAssignment(candidate) && !ts.isMethodDeclaration(candidate)) return false;
    const name = candidate.name;
    return !!name && ((ts.isIdentifier(name) || ts.isStringLiteral(name)) && name.text === optionName);
  });
  if(!property || !ts.isPropertyAssignment(property)) {
    throw new Error(`Cannot find ${optionName} in the generated component options for ${filePath}`);
  }

  return property.initializer.getText(sourceFile);
}

function collectTypedMacroReplacements(source, compiledContent, filePath) {
  const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const replacements = [];
  let propsRuntime;
  let emitsRuntime;

  function getPropsRuntime() {
    return propsRuntime || (propsRuntime = getComponentOption(compiledContent, filePath, 'props'));
  }

  function getEmitsRuntime() {
    return emitsRuntime || (emitsRuntime = getComponentOption(compiledContent, filePath, 'emits'));
  }

  function visit(node) {
    if(ts.isCallExpression(node)) {
      const macroName = getMacroName(node);
      const typeArguments = getTypeArguments(node);
      if(macroName === 'withDefaults' && node.arguments.length === 2) {
        const propsCall = node.arguments[0];
        if(ts.isCallExpression(propsCall) && getMacroName(propsCall) === 'defineProps' && getTypeArguments(propsCall)) {
          replacements.push({
            start: node.getStart(sourceFile),
            end: node.getEnd(),
            text: `defineProps(${getPropsRuntime()})`
          });
          return;
        }
      }

      if(macroName === 'defineProps' && typeArguments) {
        replacements.push({
          start: node.getStart(sourceFile),
          end: node.getEnd(),
          text: `defineProps(${getPropsRuntime()})`
        });
        return;
      }

      if(macroName === 'defineEmits' && typeArguments) {
        replacements.push({
          start: node.getStart(sourceFile),
          end: node.getEnd(),
          text: `defineEmits(${getEmitsRuntime()})`
        });
        return;
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  replacements.sort((left, right) => right.start - left.start);
  return replacements;
}

function removeScriptLang(source, descriptor) {
  const start = descriptor.scriptSetup.loc.start.offset;
  const openingStart = source.lastIndexOf('<script', start);
  const openingEnd = source.indexOf('>', openingStart);
  if(openingStart < 0 || openingEnd < 0) throw new Error('Cannot locate the script setup opening tag');

  const openingTag = source.slice(openingStart, openingEnd + 1);
  const nextOpeningTag = openingTag.replace(/\s+lang\s*=\s*(['"])ts\1/, '');
  if(nextOpeningTag === openingTag) throw new Error('The script setup block does not have lang="ts"');
  return source.slice(0, openingStart) + nextOpeningTag + source.slice(openingEnd + 1);
}

function applyReplacements(source, replacements) {
  let output = source;
  for(const replacement of replacements) {
    output = output.slice(0, replacement.start) + replacement.text + output.slice(replacement.end);
  }
  return output;
}

function removeTypeOnlyImports(source, filePath) {
  const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const replacements = [];

  for(const statement of sourceFile.statements) {
    if(!ts.isImportDeclaration(statement) || !statement.importClause) continue;
    const importClause = statement.importClause;
    if(importClause.isTypeOnly) {
      replacements.push({start: statement.getStart(sourceFile), end: statement.getEnd()});
      continue;
    }

    const namedBindings = importClause.namedBindings;
    if(!namedBindings || !ts.isNamedImports(namedBindings)) continue;
    const valueSpecifiers = namedBindings.elements.filter((specifier) => !specifier.isTypeOnly);
    if(valueSpecifiers.length === namedBindings.elements.length) continue;

    if(!valueSpecifiers.length && !importClause.name) {
      replacements.push({start: statement.getStart(sourceFile), end: statement.getEnd()});
      continue;
    }

    const bindingsStart = namedBindings.getStart(sourceFile);
    const bindingsEnd = namedBindings.getEnd();
    if(!valueSpecifiers.length) {
      replacements.push({start: importClause.name.getEnd(), end: bindingsEnd});
      continue;
    }

    const replacement = `{${valueSpecifiers.map((specifier) => specifier.getText(sourceFile)).join(', ')}}`;
    replacements.push({start: bindingsStart, end: bindingsEnd, text: replacement});
  }

  replacements.sort((left, right) => right.start - left.start);
  let output = source;
  for(const replacement of replacements) {
    output = output.slice(0, replacement.start) + (replacement.text || '') + output.slice(replacement.end);
  }
  return output;
}

function transpileVueScript(source, filePath) {
  const sourceWithoutTypeImports = removeTypeOnlyImports(source, `${filePath}.ts`);
  const transpiled = transpileSource(sourceWithoutTypeImports, `${filePath}.ts`, {verbatimModuleSyntax: true});
  if(transpiled.diagnostics.length) {
    const diagnostic = transpiled.diagnostics[0];
    throw new Error(`${filePath}${diagnostic.location}: ${diagnostic.message}`);
  }
  return transpiled.output.replace(/\nexport \{\};\s*$/, '\n');
}

function getCompiledScript(source, filePath, globalTypeFiles) {
  const parsed = parseSfc(source, {filename: filePath});
  if(parsed.errors.length) throw new Error(parsed.errors.map((error) => error.message || String(error)).join('\n'));
  if(!parsed.descriptor.scriptSetup) throw new Error(`Missing <script setup> in ${filePath}`);
  if(parsed.descriptor.scriptSetup.lang !== 'ts') throw new Error(`Expected <script setup lang="ts"> in ${filePath}`);

  const compiled = compileScript(parsed.descriptor, {
    id: filePath,
    globalTypeFiles,
    fs: COMPILER_FS,
    sourceMap: false
  });
  return {descriptor: parsed.descriptor, compiled};
}

export function convertSfcSource(source, filePath, globalTypeFiles = getGlobalTypeFiles()) {
  const {descriptor, compiled} = getCompiledScript(source, filePath, globalTypeFiles);
  const replacements = collectTypedMacroReplacements(source, compiled.content, filePath);
  const transformed = applyReplacements(source, replacements);
  const withoutLang = removeScriptLang(transformed, parseSfc(transformed, {filename: filePath}).descriptor);
  const finalDescriptor = parseSfc(withoutLang, {filename: filePath}).descriptor;
  const script = finalDescriptor.scriptSetup;
  const transpiled = transpileVueScript(script.content, filePath);
  return withoutLang.slice(0, script.loc.start.offset) + transpiled.trimEnd() + withoutLang.slice(script.loc.end.offset);
}

function createSfcPlan(globalTypeFiles) {
  return collectVueFiles().map((sourcePath) => {
    const source = fs.readFileSync(sourcePath, 'utf8');
    return {
      sourcePath,
      output: convertSfcSource(source, sourcePath, globalTypeFiles)
    };
  });
}

function isVueSourceExcluded(filePath) {
  return MIGRATION_EXCLUSIONS.some((isExcluded) => isExcluded(filePath));
}

function createVueSourcePlan() {
  const sourceFiles = discoverFiles({roots: [VUE_ROOT], repoRoot: REPO_ROOT})
  .filter((filePath) => !isVueSourceExcluded(filePath));
  const diagnostics = [];
  const plan = sourceFiles.map((sourcePath) => {
    const source = fs.readFileSync(sourcePath, 'utf8');
    const result = transpileSource(source, sourcePath);
    diagnostics.push(...result.diagnostics);
    return {sourcePath, targetPath: outputPathFor(sourcePath), output: result.output};
  });
  if(diagnostics.length) {
    throw new Error(diagnostics.map((diagnostic) => `${diagnostic.filePath}${diagnostic.location}: ${diagnostic.message}`).join('\n'));
  }

  const conflicts = plan.filter((item) => fs.existsSync(item.targetPath));
  if(conflicts.length) throw new Error(`Output already exists: ${conflicts.map((item) => item.targetPath).join(', ')}`);
  return plan;
}

function checkScriptJavaScript(script, filePath) {
  try {
    babelParse(script, {
      sourceType: 'module',
      sourceFilename: filePath,
      plugins: ['topLevelAwait']
    });
  } catch(error) {
    throw new Error(`${filePath}: script is not JavaScript: ${error.message}`);
  }
}

function repairVueScripts() {
  let repaired = 0;
  for(const filePath of collectVueFiles()) {
    const source = fs.readFileSync(filePath, 'utf8');
    const descriptor = parseSfc(source, {filename: filePath}).descriptor;
    const script = descriptor.scriptSetup;
    if(!script || !/\nexport \{\};\s*$/.test(script.content)) continue;
    const replacement = script.content.replace(/\nexport \{\};\s*$/, '\n');
    fs.writeFileSync(filePath, source.slice(0, script.loc.start.offset) + replacement + source.slice(script.loc.end.offset));
    repaired++;
  }
  console.log(`repaired ${repaired} Vue SFC scripts`);
}

function remigrateVueSfcScripts() {
  const globalTypeFiles = getGlobalTypeFiles();
  let remigrated = 0;
  for(const filePath of collectVueFiles()) {
    const source = readBaselineFile(filePath);
    if(source === undefined) throw new Error(`Cannot load the baseline SFC ${filePath}`);
    fs.writeFileSync(filePath, convertSfcSource(source, filePath, globalTypeFiles));
    remigrated++;
  }
  console.log(`remigrated ${remigrated} Vue SFCs`);
}

export function checkSfcSource(source, filePath) {
  const parsed = parseSfc(source, {filename: filePath});
  if(parsed.errors.length) throw new Error(parsed.errors.map((error) => error.message || String(error)).join('\n'));
  const {scriptSetup} = parsed.descriptor;
  if(!scriptSetup) throw new Error(`Missing <script setup> in ${filePath}`);
  if(scriptSetup.lang === 'ts') throw new Error(`Script setup still declares lang="ts" in ${filePath}`);
  if(/\b(?:defineProps|defineEmits|withDefaults)\s*<|\b(?:defineProps|defineEmits|withDefaults)\s*\(/.test(scriptSetup.content)) {
    const compiled = compileScript(parsed.descriptor, {id: filePath, fs: COMPILER_FS, sourceMap: false});
    if(/\b(?:defineProps|defineEmits|withDefaults)\s*\(/.test(compiled.content)) {
      throw new Error(`Vue macros did not compile in ${filePath}`);
    }
  }
  checkScriptJavaScript(scriptSetup.content, filePath);
}

export function checkMigration() {
  const sfcFiles = collectVueFiles();
  if(sfcFiles.length !== 120) throw new Error(`Expected 120 Vue SFCs, found ${sfcFiles.length}`);
  for(const filePath of sfcFiles) checkSfcSource(fs.readFileSync(filePath, 'utf8'), filePath);

  const remainingSources = discoverFiles({roots: [VUE_ROOT], repoRoot: REPO_ROOT})
  .filter((filePath) => !isVueSourceExcluded(filePath));
  if(remainingSources.length) throw new Error(`Vue TypeScript sources remain: ${remainingSources.join(', ')}`);
  console.log(`checked ${sfcFiles.length} Vue SFCs and ${remainingSources.length} Vue TypeScript sources`);
}

function parseArguments(arguments_) {
  if(arguments_.length === 0 || arguments_[0] === '--check') return {mode: 'check'};
  if(arguments_.length === 1 && arguments_[0] === '--write') return {mode: 'write'};
  if(arguments_.length === 1 && arguments_[0] === '--repair') return {mode: 'repair'};
  if(arguments_.length === 1 && arguments_[0] === '--remigrate') return {mode: 'remigrate'};
  throw new Error('Usage: node scripts/migrate-vue-phase6.mjs [--check|--write|--repair|--remigrate]');
}

function writeMigration() {
  const globalTypeFiles = getGlobalTypeFiles();
  const sfcPlan = createSfcPlan(globalTypeFiles);
  for(const item of sfcPlan) fs.writeFileSync(item.sourcePath, item.output);
  const sourcePlan = createVueSourcePlan();
  writePlan(sourcePlan, (item) => console.log(`renamed ${item.sourcePath} -> ${item.targetPath}`));
  console.log(`migrated ${sfcPlan.length} Vue SFCs and ${sourcePlan.length} Vue TypeScript sources`);
}

export function run(arguments_) {
  const options = parseArguments(arguments_);
  if(options.mode === 'write') writeMigration();
  else if(options.mode === 'repair') repairVueScripts();
  else if(options.mode === 'remigrate') remigrateVueSfcScripts();
  else checkMigration();
}

if(path.resolve(process.argv[1] || '') === SCRIPT_PATH) {
  try {
    run(process.argv.slice(2));
  } catch(error) {
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exitCode = 1;
  }
}
