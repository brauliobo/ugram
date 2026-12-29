#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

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

function walk(targetPath, out) {
  if(!fs.existsSync(targetPath)) return;
  const stat = fs.statSync(targetPath);
  if(stat.isFile()) {
    const rel = path.relative(ROOT_DIR, targetPath).replaceAll(path.sep, '/');
    const ext = path.extname(targetPath);
    if(SOURCE_EXTENSIONS.has(ext) && !IGNORED_FILES.has(rel) && !isTestFile(rel)) {
      out.push({abs: targetPath, rel});
    }
    return;
  }
  if(!stat.isDirectory()) return;
  for(const entry of fs.readdirSync(targetPath, {withFileTypes: true})) {
    if(entry.isDirectory() && IGNORED_DIRS.has(entry.name)) continue;
    walk(path.join(targetPath, entry.name), out);
  }
}

const args = process.argv.slice(2);
const targets = args.length ? args : DEFAULT_ROOTS;
const files = [];
for(const target of targets) {
  walk(path.resolve(ROOT_DIR, target), files);
}

const violations = [];
for(const file of files) {
  const lines = countLines(file.abs);
  if(lines > MAX_LINES) {
    violations.push({file: file.rel, lines, excess: lines - MAX_LINES});
  }
}

violations.sort((a, b) => b.lines - a.lines);

const summary = {
  maxLines: MAX_LINES,
  scannedFiles: files.length,
  violationCount: violations.length,
  violations
};

console.log(JSON.stringify(summary, null, 2));
process.exit(violations.length === 0 ? 0 : 1);
