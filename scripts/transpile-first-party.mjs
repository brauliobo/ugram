#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(SCRIPT_PATH), '..');
const DEFAULT_ROOT = path.join(REPO_ROOT, 'src');
const ALWAYS_EXCLUDED_DIRECTORIES = new Set(['node_modules', 'dist', 'public']);
const EXCLUDED_SOURCE_DIRECTORIES = new Set(['vendor', 'solid', 'opus-recorder']);

const TRANSPILE_OPTIONS = {
  target: ts.ScriptTarget.ES2015,
  module: ts.ModuleKind.ESNext,
  jsx: ts.JsxEmit.Preserve,
  jsxImportSource: 'solid-js',
  isolatedModules: true,
  removeComments: false,
  sourceMap: false,
  useDefineForClassFields: false,
  verbatimModuleSyntax: false,
  newLine: ts.NewLineKind.LineFeed
};

export class TranspileDiagnosticsError extends Error {
  constructor(diagnostics) {
    super(`TypeScript reported ${diagnostics.length} diagnostic(s)`);
    this.name = 'TranspileDiagnosticsError';
    this.diagnostics = diagnostics;
  }
}

export class TranspileConflictError extends Error {
  constructor(conflicts) {
    super(`Refusing to overwrite ${conflicts.length} existing output file(s)`);
    this.name = 'TranspileConflictError';
    this.conflicts = conflicts;
  }
}

function compareNames(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function isDeclarationFile(filePath) {
  return filePath.endsWith('.d.ts') || filePath.endsWith('.d.tsx');
}

function isExcludedDirectory(directory, repoRoot) {
  const relative = path.relative(repoRoot, directory);
  const parts = relative ? relative.split(path.sep) : [];

  if(parts.some((part) => ALWAYS_EXCLUDED_DIRECTORIES.has(part))) return true;
  return parts[0] === 'src' && parts[1] && EXCLUDED_SOURCE_DIRECTORIES.has(parts[1]);
}

function collectFiles(directory, repoRoot, files) {
  if(isExcludedDirectory(directory, repoRoot)) return;

  const entries = fs.readdirSync(directory, {withFileTypes: true});
  entries.sort((left, right) => compareNames(left.name, right.name));

  for(const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if(entry.isDirectory()) {
      collectFiles(entryPath, repoRoot, files);
      continue;
    }

    if(!entry.isFile() || isDeclarationFile(entryPath)) continue;
    if(entryPath.endsWith('.ts') || entryPath.endsWith('.tsx')) files.push(entryPath);
  }
}

export function discoverFiles({roots = [DEFAULT_ROOT], repoRoot = REPO_ROOT} = {}) {
  const files = [];
  const resolvedRoots = roots.map((root) => path.resolve(root));

  for(const root of resolvedRoots) {
    const stat = fs.statSync(root);
    if(!stat.isDirectory()) throw new Error(`Migration root is not a directory: ${displayPath(root)}`);
    collectFiles(root, repoRoot, files);
  }

  return [...new Set(files)].sort(compareNames);
}

export function outputPathFor(sourcePath) {
  if(sourcePath.endsWith('.tsx')) return sourcePath.slice(0, -4) + '.jsx';
  if(sourcePath.endsWith('.ts')) return sourcePath.slice(0, -3) + '.js';
  throw new Error(`Unsupported source extension: ${displayPath(sourcePath)}`);
}

function diagnosticLocation(diagnostic, sourceFile) {
  if(diagnostic.start === undefined) return '';
  const position = sourceFile.getLineAndCharacterOfPosition(diagnostic.start);
  return `:${position.line + 1}:${position.character + 1}`;
}

function formatDiagnostic(diagnostic, sourceFile, filePath) {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
  return {
    filePath,
    location: diagnosticLocation(diagnostic, sourceFile),
    message
  };
}

export function transpileSource(source, filePath, compilerOptions = {}) {
  const sourceFile = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );
  const result = ts.transpileModule(source, {
    compilerOptions: {...TRANSPILE_OPTIONS, ...compilerOptions},
    fileName: filePath,
    reportDiagnostics: true
  });
  const diagnostics = (result.diagnostics || []).map((diagnostic) => formatDiagnostic(diagnostic, sourceFile, filePath));

  return {output: result.outputText, diagnostics};
}

export function createPlan({roots = [DEFAULT_ROOT], repoRoot = REPO_ROOT} = {}) {
  const files = discoverFiles({roots, repoRoot});
  const plan = [];
  const diagnostics = [];

  for(const sourcePath of files) {
    const source = fs.readFileSync(sourcePath, 'utf8');
    const result = transpileSource(source, sourcePath);
    diagnostics.push(...result.diagnostics);
    plan.push({sourcePath, targetPath: outputPathFor(sourcePath), output: result.output});
  }

  if(diagnostics.length) throw new TranspileDiagnosticsError(diagnostics);

  const conflicts = plan
  .map((item) => item.targetPath)
  .filter((targetPath) => fs.existsSync(targetPath));
  if(conflicts.length) throw new TranspileConflictError(conflicts);

  return plan;
}

function temporaryPathFor(targetPath) {
  return path.join(
    path.dirname(targetPath),
    `.${path.basename(targetPath)}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`
  );
}

export function writePlan(plan, onRename = () => {}) {
  for(const item of plan) {
    const temporaryPath = temporaryPathFor(item.targetPath);
    try {
      fs.writeFileSync(temporaryPath, item.output, {encoding: 'utf8', flag: 'wx'});
      fs.renameSync(temporaryPath, item.targetPath);
      fs.unlinkSync(item.sourcePath);
      onRename(item);
    } catch(error) {
      if(fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
      throw error;
    }
  }
}

function displayPath(filePath) {
  const relative = path.relative(process.cwd(), filePath);
  return (relative || path.basename(filePath)).split(path.sep).join('/');
}

function printDiagnostics(diagnostics) {
  for(const diagnostic of diagnostics) {
    console.error(`${displayPath(diagnostic.filePath)}${diagnostic.location}: ${diagnostic.message}`);
  }
}

function printRenames(plan, verb) {
  for(const item of plan) {
    console.log(`${verb} ${displayPath(item.sourcePath)} -> ${displayPath(item.targetPath)}`);
  }
}

function parseArguments(arguments_) {
  let mode = 'check';
  let modeSpecified = false;
  const roots = [];

  for(let index = 0; index < arguments_.length; ++index) {
    const argument = arguments_[index];
    if(argument === '--help' || argument === '-h') return {help: true};
    if(argument === '--check' || argument === '--dry-run') {
      if(modeSpecified && mode !== 'check') throw new Error('--check/--dry-run and --write are mutually exclusive');
      mode = 'check';
      modeSpecified = true;
      continue;
    }
    if(argument === '--write') {
      if(modeSpecified && mode !== 'write') throw new Error('--check/--dry-run and --write are mutually exclusive');
      mode = 'write';
      modeSpecified = true;
      continue;
    }
    if(argument === '--root') {
      const root = arguments_[++index];
      if(!root || root.startsWith('-')) throw new Error('--root requires a directory');
      roots.push(root);
      continue;
    }
    if(argument.startsWith('-')) throw new Error(`Unknown option: ${argument}`);
    roots.push(argument);
  }

  return {mode, roots: roots.length ? roots : [DEFAULT_ROOT]};
}

function printHelp() {
  console.log(
    'Usage: node scripts/transpile-first-party.mjs [--check|--write] [--root <directory>] [directory ...]\n' +
    '\n' +
    'Transpile first-party .ts/.tsx files to .js/.jsx. The default is read-only check mode.\n' +
    'Excluded: src/vendor, src/solid, src/opus-recorder, node_modules, dist, public, and declarations.'
  );
}

export function run(arguments_) {
  const options = parseArguments(arguments_);
  if(options.help) {
    printHelp();
    return;
  }

  const plan = createPlan({roots: options.roots});
  if(options.mode === 'write') writePlan(plan, (item) => printRenames([item], 'renamed'));
  else printRenames(plan, 'would rename');
  console.log(`${options.mode === 'write' ? 'renamed' : 'checked'} ${plan.length} file(s)`);
}

if(path.resolve(process.argv[1] || '') === SCRIPT_PATH) {
  try {
    run(process.argv.slice(2));
  } catch(error) {
    if(error instanceof TranspileDiagnosticsError) {
      printDiagnostics(error.diagnostics);
    } else if(error instanceof TranspileConflictError) {
      for(const conflict of error.conflicts) console.error(`output already exists: ${displayPath(conflict)}`);
    } else {
      console.error(error instanceof Error ? error.message : error);
    }
    process.exitCode = 1;
  }
}
