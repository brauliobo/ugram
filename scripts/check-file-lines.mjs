#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {readSubmodulePaths} from './lib/submodules.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const MAX_LINES = 1000;
const SOURCE_EXTENSIONS = new Set([
  '.js',
  '.ts',
  '.tsx',
  '.mjs',
  '.cjs',
  '.vue',
  '.scss',
  '.css',
  '.kt'
]);
const DEFAULT_ROOTS = ['src', 'electron', 'scripts', 'android'];
const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  'build',
  'vendor',
  '.git',
  '.gradle',
  'out'
]);
const IGNORED_FILES = new Set([
  'src/layer.d.ts',
  'src/lib/mtproto/schema.js',
  'src/lang.ts',
  'src/lang.js',
  'src/scripts/out/langPack.strings'
]);

function isTestFile(relPath) {
  return /(?:^|\/)tests?\//.test(relPath) ||
    /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(relPath);
}

function countLines(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  if(!content) return 0;
  let lines = 1;
  for(let i = 0; i < content.length; ++i) {
    if(content.charCodeAt(i) === 10) lines++;
  }
  return content.endsWith('\n') ? lines - 1 : lines;
}

function walk(targetPath, rootDir, submodulePaths, out) {
  if(!fs.existsSync(targetPath)) return;
  const stat = fs.statSync(targetPath);
  const rel = path.relative(rootDir, targetPath).replaceAll(path.sep, '/');
  if(stat.isFile()) {
    const ext = path.extname(targetPath);
    if(SOURCE_EXTENSIONS.has(ext) && !IGNORED_FILES.has(rel) && !isTestFile(rel)) {
      out.push({abs: targetPath, rel});
    }
    return;
  }
  if(!stat.isDirectory()) return;
  if(submodulePaths.has(rel)) return;
  for(const entry of fs.readdirSync(targetPath, {withFileTypes: true})) {
    if(entry.isDirectory() && IGNORED_DIRS.has(entry.name)) continue;
    walk(path.join(targetPath, entry.name), rootDir, submodulePaths, out);
  }
}

export function checkFileLines({rootDir = ROOT_DIR, targets = DEFAULT_ROOTS} = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const submodulePaths = readSubmodulePaths(resolvedRoot);
  const files = [];
  for(const target of targets) {
    walk(path.resolve(resolvedRoot, target), resolvedRoot, submodulePaths, files);
  }

  const violations = [];
  for(const file of files) {
    const lines = countLines(file.abs);
    if(lines > MAX_LINES) {
      violations.push({file: file.rel, lines, excess: lines - MAX_LINES});
    }
  }

  violations.sort((a, b) => b.lines - a.lines);

  return {
    maxLines: MAX_LINES,
    scannedFiles: files.length,
    violationCount: violations.length,
    violations
  };
}

if(process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  let rootDir = ROOT_DIR;
  const targets = [];
  for(let i = 0; i < args.length; ++i) {
    if(args[i] === '--root' && i + 1 < args.length) {
      rootDir = args[++i];
    } else {
      targets.push(args[i]);
    }
  }
  const summary = checkFileLines({
    rootDir,
    targets: targets.length ? targets : DEFAULT_ROOTS
  });
  console.log(JSON.stringify(summary, null, 2));
  process.exit(summary.violationCount === 0 ? 0 : 1);
}
