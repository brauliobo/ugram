import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import path from 'node:path';

const STYLE_EXTENSIONS = ['.scss', '.css'];
const SCRIPT_EXTENSIONS = ['.js', '.jsx', '.ts', '.tsx', '.vue'];
const DEFAULT_EXTENSIONS = [...SCRIPT_EXTENSIONS, ...STYLE_EXTENSIONS];

function resolvePath(relPath, baseDir = process.cwd()) {
  return path.isAbsolute(relPath) ? relPath : path.resolve(baseDir, relPath);
}

function getExtensionsForEntry(entryFile) {
  const ext = path.extname(entryFile);
  if(STYLE_EXTENSIONS.includes(ext)) {
    return STYLE_EXTENSIONS;
  }
  if(SCRIPT_EXTENSIONS.includes(ext)) {
    return SCRIPT_EXTENSIONS;
  }
  return DEFAULT_EXTENSIONS;
}

function getDefaultSplitDir(entryFile) {
  const dir = path.dirname(entryFile);
  const ext = path.extname(entryFile);
  let stem = path.basename(entryFile, ext);
  if(STYLE_EXTENSIONS.includes(ext) && stem.startsWith('_')) {
    stem = stem.slice(1);
  }
  const candidate = path.join(dir, stem);
  return existsSync(candidate) && statSync(candidate).isDirectory() ? candidate : null;
}

export function listDirSourceFiles(dirPath, options = {}) {
  const {
    baseDir = process.cwd(),
    extensions = DEFAULT_EXTENSIONS,
    includeTests = false,
    recursive = true
  } = options;
  const resolvedDir = resolvePath(dirPath, baseDir);
  if(!existsSync(resolvedDir) || !statSync(resolvedDir).isDirectory()) {
    return [];
  }
  const files = [];
  for(const name of readdirSync(resolvedDir).sort()) {
    const fullPath = path.join(resolvedDir, name);
    const stat = statSync(fullPath);
    if(stat.isDirectory()) {
      if(recursive) {
        files.push(...listDirSourceFiles(fullPath, {extensions, includeTests, recursive}));
      }
      continue;
    }
    if(!includeTests && /\.test\.[jt]sx?$/.test(name)) {
      continue;
    }
    if(extensions.includes(path.extname(name))) {
      files.push(fullPath);
    }
  }
  return files;
}

export function readDirSources(dirPath, options = {}) {
  return listDirSourceFiles(dirPath, options)
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
}

export function readSourceBundleEntries(relPath, extraDir, options = {}) {
  const {
    baseDir = process.cwd(),
    extensions,
    includeTests = false,
    recursive = true
  } = options;
  const entryFile = resolvePath(relPath, baseDir);
  const resolvedExtensions = extensions || getExtensionsForEntry(entryFile);
  const files = [];
  const seen = new Set();
  const addFile = (file) => {
    if(!seen.has(file)) {
      seen.add(file);
      files.push(file);
    }
  };
  addFile(entryFile);

  const extraDirs = extraDir === undefined ?
    [getDefaultSplitDir(entryFile)].filter(Boolean) :
    (Array.isArray(extraDir) ? extraDir : [extraDir]).filter(Boolean);

  for(const dir of extraDirs) {
    const resolved = resolvePath(dir, baseDir);
    if(existsSync(resolved) && statSync(resolved).isFile()) {
      addFile(resolved);
    } else {
      for(const file of listDirSourceFiles(resolved, {
        extensions: resolvedExtensions,
        includeTests,
        recursive
      })) {
        addFile(file);
      }
    }
  }

  return files.map((file) => ({
    file,
    source: readFileSync(file, 'utf8')
  }));
}

export function readFileOrBundle(relPath, extraDir, options = {}) {
  return readSourceBundleEntries(relPath, extraDir, options)
    .map(({source}) => source)
    .join('\n');
}
