#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SOURCE_SVG_PATH = path.join(ROOT_DIR, 'docs/brand/ugram-logo.svg');
const PUBLIC_IMG_DIR = path.join(ROOT_DIR, 'public/assets/img');
const ANDROID_RES_DIR = path.join(ROOT_DIR, 'android/app/src/main/res');

const MONOCHROME_LATTICE_CELLS = [
  {x: 116, y: 116},
  {x: 116, y: 174},
  {x: 116, y: 232},
  {x: 116, y: 290},
  {x: 348, y: 116},
  {x: 348, y: 174},
  {x: 348, y: 232},
  {x: 348, y: 290},
  {x: 174, y: 348},
  {x: 232, y: 348},
  {x: 290, y: 348}
];

function buildMonochromeLatticeSvg(fillColor) {
  const rects = MONOCHROME_LATTICE_CELLS
    .map(({x, y}) => `    <rect x="${x}" y="${y}" width="48" height="48" rx="12"/>`)
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="84 84 344 344" width="512" height="512">
  <g fill="${fillColor}">
${rects}
  </g>
</svg>
`;
}

function buildUnreadSvg(sourceSvg) {
  const unreadBadge = `  <!-- Unread notification indicator dot -->
  <circle cx="408" cy="408" r="92" fill="#090D16"/>
  <circle cx="408" cy="408" r="72" fill="#EF4444"/>
</svg>`;
  return sourceSvg.replace(/<\/svg>\s*$/, `${unreadBadge}\n`);
}

function assertToolAvailable(command) {
  try {
    execFileSync(command, ['--version'], {stdio: 'ignore'});
  } catch(error) {
    throw new Error(`Required tool "${command}" is not available on PATH`);
  }
}

function renderSvgToPng(svgPath, pngPath, width, height = width) {
  execFileSync('rsvg-convert', [
    '-w', String(width),
    '-h', String(height),
    '-o', pngPath,
    svgPath
  ]);
}

function buildWideTile(squarePngPath, outputPath, width, height) {
  execFileSync('magick', [
    '-size', `${width}x${height}`,
    'xc:#090D16',
    squarePngPath,
    '-gravity', 'center',
    '-composite',
    outputPath
  ]);
}

function buildIco(svgPath, outputPath, tempDir, prefix) {
  const sizes = [16, 32, 48];
  const pngPaths = [];
  for(const size of sizes) {
    const out = path.join(tempDir, `${prefix}-${size}.png`);
    renderSvgToPng(svgPath, out, size, size);
    pngPaths.push(out);
  }
  execFileSync('magick', [...pngPaths, outputPath]);
}

function main() {
  const args = new Set(process.argv.slice(2));
  const includeAndroid = args.has('--android');

  if(!fs.existsSync(SOURCE_SVG_PATH)) {
    throw new Error(`Brand logo source not found: ${SOURCE_SVG_PATH}`);
  }

  assertToolAvailable('rsvg-convert');
  assertToolAvailable('magick');

  const sourceSvg = fs.readFileSync(SOURCE_SVG_PATH, 'utf8');
  fs.mkdirSync(PUBLIC_IMG_DIR, {recursive: true});

  // 1. Copy / generate canonical SVG assets in public/assets/img/
  for(const svgName of ['ugram-logo.svg', 'logo.svg', 'logo_filled.svg', 'logo_padded.svg']) {
    fs.writeFileSync(path.join(PUBLIC_IMG_DIR, svgName), sourceSvg, 'utf8');
  }
  fs.writeFileSync(path.join(PUBLIC_IMG_DIR, 'logo_plain.svg'), buildMonochromeLatticeSvg('#FFFFFF'), 'utf8');
  fs.writeFileSync(path.join(PUBLIC_IMG_DIR, 'safari-pinned-tab.svg'), buildMonochromeLatticeSvg('#000000'), 'utf8');

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ugram-brand-icons-'));
  try {
    const unreadSvgPath = path.join(tempDir, 'ugram-logo-unread.svg');
    fs.writeFileSync(unreadSvgPath, buildUnreadSvg(sourceSvg), 'utf8');

    // 2. Render square PNG assets
    const pngTargets = [
      ['favicon-16x16.png', 16],
      ['favicon-32x32.png', 32],
      ['favicon-194x194.png', 194],
      ['apple-touch-icon.png', 180],
      ['apple-touch-icon-precomposed.png', 180],
      ['android-chrome-36x36.png', 36],
      ['android-chrome-48x48.png', 48],
      ['icon_square_64.png', 64],
      ['android-chrome-72x72.png', 72],
      ['android-chrome-96x96.png', 96],
      ['icon_square_128.png', 128],
      ['android-chrome-144x144.png', 144],
      ['android-chrome-192x192.png', 192],
      ['android-chrome-256x256.png', 256],
      ['android-chrome-384x384.png', 384],
      ['android-chrome-512x512.png', 512],
      ['icon_square_192.png', 192],
      ['icon_square_384.png', 384],
      ['icon_square_512.png', 512],
      ['logo_512.png', 512],
      ['logo_filled_rounded.png', 192]
    ];

    for(const [filename, size] of pngTargets) {
      renderSvgToPng(SOURCE_SVG_PATH, path.join(PUBLIC_IMG_DIR, filename), size);
    }

    // 3. Regenerate existing Windows mstile PNGs
    const mstileSquareTargets = [
      ['mstile-70x70.png', 70],
      ['mstile-144x144.png', 144],
      ['mstile-150x150.png', 150],
      ['mstile-310x310.png', 310]
    ];
    for(const [filename, size] of mstileSquareTargets) {
      const targetPath = path.join(PUBLIC_IMG_DIR, filename);
      if(fs.existsSync(targetPath)) {
        renderSvgToPng(SOURCE_SVG_PATH, targetPath, size);
      }
    }

    const wideTilePath = path.join(PUBLIC_IMG_DIR, 'mstile-310x150.png');
    if(fs.existsSync(wideTilePath)) {
      const wideIconPng = path.join(tempDir, 'wide-120.png');
      renderSvgToPng(SOURCE_SVG_PATH, wideIconPng, 120);
      buildWideTile(wideIconPng, wideTilePath, 310, 150);
    }

    // 4. Multi-resolution ICO favicons
    buildIco(SOURCE_SVG_PATH, path.join(PUBLIC_IMG_DIR, 'favicon.ico'), tempDir, 'favicon');
    buildIco(unreadSvgPath, path.join(PUBLIC_IMG_DIR, 'favicon_unread.ico'), tempDir, 'favicon-unread');

    // 5. Optional Android mipmaps (--android)
    if(includeAndroid && fs.existsSync(ANDROID_RES_DIR)) {
      const androidDensities = [
        ['mipmap-mdpi', 48],
        ['mipmap-hdpi', 72],
        ['mipmap-xhdpi', 96],
        ['mipmap-xxhdpi', 144],
        ['mipmap-xxxhdpi', 192]
      ];
      for(const [folder, size] of androidDensities) {
        const dir = path.join(ANDROID_RES_DIR, folder);
        if(!fs.existsSync(dir)) {
          continue;
        }
        renderSvgToPng(SOURCE_SVG_PATH, path.join(dir, 'ic_launcher.png'), size);
        renderSvgToPng(SOURCE_SVG_PATH, path.join(dir, 'ic_launcher_round.png'), size);
      }
      console.log('Updated Android mipmap launcher icons.');
    }

    console.log(`Generated Ugram Pixel Lattice brand icons from ${path.relative(ROOT_DIR, SOURCE_SVG_PATH)}.`);
  } finally {
    fs.rmSync(tempDir, {recursive: true, force: true});
  }
}

main();
