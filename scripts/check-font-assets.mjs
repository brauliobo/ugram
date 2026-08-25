import assert from 'node:assert/strict';
import {readdir, readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const FONT_ASSET_PATH = path.join('assets', 'fonts');
const TGICO_FONT_FILES = ['tgico.ttf', 'tgico.woff', 'tgico.svg'];

async function listFiles(directory) {
  const entries = await readdir(directory, {withFileTypes: true});
  return entries.filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
}

async function listCssFiles(directory) {
  const entries = await readdir(directory, {withFileTypes: true});
  const files = [];

  for(const entry of entries) {
    const entryPath = path.join(directory, entry.name);

    if(entry.isDirectory()) {
      files.push(...await listCssFiles(entryPath));
    } else if(entry.name.endsWith('.css')) {
      files.push(entryPath);
    }
  }

  return files;
}

function resolveOutputReference(outputDir, cssPath, reference) {
  const pathname = reference.split(/[?#]/, 1)[0];
  return pathname.startsWith('/') ? path.join(outputDir, pathname) : path.resolve(path.dirname(cssPath), pathname);
}

export async function checkFontAssets(outputDir, projectRoot) {
  const sourceDir = path.join(projectRoot, 'public', FONT_ASSET_PATH);
  const emittedDir = path.join(outputDir, FONT_ASSET_PATH);
  const sourceFiles = await listFiles(sourceDir);
  const emittedFiles = await listFiles(emittedDir);

  assert.deepEqual(emittedFiles, sourceFiles, 'production font files must match the public font source');

  for(const fileName of sourceFiles) {
    const source = await readFile(path.join(sourceDir, fileName));
    const emitted = await readFile(path.join(emittedDir, fileName));
    assert(source.equals(emitted), `production font differs from source: ${fileName}`);
  }

  const cssFiles = await listCssFiles(outputDir);
  let tgicoFace;

  for(const cssPath of cssFiles) {
    const css = await readFile(cssPath, 'utf8');
    const blocks = css.match(/@font-face\{[^{}]*\}/g) || [];
    const block = blocks.find((value) => /font-family:(?:["']?tgico["']?)/.test(value));

    if(block) {
      tgicoFace = {block, cssPath};
      break;
    }
  }

  assert(tgicoFace, 'production CSS must contain the tgico font face');

  const references = [...tgicoFace.block.matchAll(/url\((?:["']?)([^"')]+)(?:["']?)\)/g)]
  .map((match) => match[1]);

  for(const fontFile of TGICO_FONT_FILES) {
    const reference = references.find((value) => value.includes(`/assets/fonts/${fontFile}`));
    assert(reference, `tgico font face must reference ${fontFile}`);
    assert.equal(
      resolveOutputReference(outputDir, tgicoFace.cssPath, reference),
      path.join(emittedDir, fontFile),
      `tgico font reference must resolve to the emitted ${fontFile}`
    );
  }

  return sourceFiles.length;
}

const scriptPath = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href;

if(import.meta.url === scriptPath) {
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const outputDir = path.resolve(projectRoot, process.argv[2] || 'dist');
  const fontCount = await checkFontAssets(outputDir, projectRoot);
  console.log(`checked ${fontCount} production fonts and the tgico font face`);
}
