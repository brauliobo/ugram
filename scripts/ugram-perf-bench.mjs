#!/usr/bin/env node
import {readdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {sendControlRequest} from './lib/electronControlClient.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function percentile(values, p) {
  if(!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function round2(n) {
  return Number((Number(n) || 0).toFixed(2));
}

function bytesToMB(bytes) {
  return round2((Number(bytes) || 0) / (1024 * 1024));
}

async function evalInRenderer(expression, timeoutMs = 25000) {
  const result = await sendControlRequest(
    'renderer.evaluate',
    {expression, target: 'telegram'},
    {timeoutMs}
  );
  return result?.value;
}

async function collectMemoryAndDom() {
  return evalInRenderer(`(async () => {
    const countNodes = (sel) => {
      const el = document.querySelector(sel);
      return el ? el.querySelectorAll('*').length + 1 : 0;
    };
    const mem = performance.memory ? {
      usedJSHeapSize: performance.memory.usedJSHeapSize,
      totalJSHeapSize: performance.memory.totalJSHeapSize,
      jsHeapSizeLimit: performance.memory.jsHeapSizeLimit
    } : null;
    let memoryReport = null;
    if(typeof window.memoryReport === 'function') {
      try {
        memoryReport = await window.memoryReport();
      } catch(err) {
        memoryReport = {error: String(err)};
      }
    }
    return {
      memory: mem,
      dom: {
        totalNodes: document.querySelectorAll('*').length,
        panes: {
          foldersSidebar: countNodes('#folders-sidebar'),
          columnLeft: countNodes('#column-left'),
          columnCenter: countNodes('#column-center'),
          columnRight: countNodes('#column-right'),
          multimodalBar: countNodes('#ugram-multimodal-bar'),
          bridgeDrawer: countNodes('#ugram-bridge-drawer')
        },
        media: {
          images: document.querySelectorAll('img').length,
          canvases: document.querySelectorAll('canvas').length,
          videos: document.querySelectorAll('video').length,
          svgs: document.querySelectorAll('svg').length
        }
      },
      memoryReport
    };
  })()`);
}

async function collectIdleChurn(durationMs = 2000) {
  return evalInRenderer(`(async () => {
    const duration = ${Number(durationMs)};
    const targets = {
      chatlist: document.querySelector('#chatlist-container'),
      bubblesInner: document.querySelector('#column-center .bubbles-inner'),
      multimodalBar: document.querySelector('#ugram-multimodal-bar')
    };
    const counts = {};
    const observers = [];
    for(const [name, el] of Object.entries(targets)) {
      counts[name] = {present: Boolean(el), total: 0, childList: 0, attributes: 0, characterData: 0};
      if(!el) continue;
      const obs = new MutationObserver((records) => {
        for(const r of records) {
          counts[name].total += 1;
          if(r.type === 'childList') counts[name].childList += 1;
          else if(r.type === 'attributes') counts[name].attributes += 1;
          else if(r.type === 'characterData') counts[name].characterData += 1;
        }
      });
      obs.observe(el, {subtree: true, childList: true, attributes: true, characterData: true});
      observers.push(obs);
    }

    const frameTimes = [];
    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    await new Promise((resolve) => {
      const tick = (now) => {
        const dt = now - lastTs;
        lastTs = now;
        if(now - startTs > 0) {
          frameTimes.push(dt);
        }
        if(now - startTs >= duration) {
          resolve();
          return;
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    });

    cancelAnimationFrame(rafId);
    for(const obs of observers) obs.disconnect();

    const elapsed = Math.max(1, lastTs - startTs);
    const totalFrames = frameTimes.length;
    const meanFrameMs = totalFrames ? frameTimes.reduce((a, b) => a + b, 0) / totalFrames : 0;
    const maxFrameMs = totalFrames ? Math.max(...frameTimes) : 0;
    const sorted = frameTimes.slice().sort((a, b) => a - b);
    const p95FrameMs = totalFrames ? sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)] : 0;
    const fps = totalFrames / (elapsed / 1000);
    const framesOver20ms = frameTimes.filter((t) => t > 20).length;
    const framesOver33ms = frameTimes.filter((t) => t > 33.3).length;

    return {
      durationMs: Math.round(elapsed),
      mutations: counts,
      raf: {
        frames: totalFrames,
        fps: Number(fps.toFixed(2)),
        meanFrameMs: Number(meanFrameMs.toFixed(2)),
        p95FrameMs: Number(p95FrameMs.toFixed(2)),
        maxFrameMs: Number(maxFrameMs.toFixed(2)),
        framesOver20ms,
        framesOver33ms
      }
    };
  })()`);
}

async function measureFolderSwitch() {
  return evalInRenderer(`(async () => {
    const items = Array.from(document.querySelectorAll('#folders-sidebar .folders-sidebar__folder-item'));
    if(items.length < 2) {
      return {skipped: true, reason: 'Less than 2 folders available', samples: []};
    }
    const nextPaint = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const initialIdx = Math.max(0, items.findIndex((el) => el.classList.contains('folders-sidebar__folder-item--selected')));
    const targetIndices = [];
    for(let i = 0; i < items.length && targetIndices.length < 3; i++) {
      if(i !== initialIdx) targetIndices.push(i);
    }
    targetIndices.push(initialIdx);

    const samples = [];
    for(const idx of targetIndices) {
      const el = items[idx];
      const label = (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24);
      const t0 = performance.now();
      el.click();
      await nextPaint();
      const dt = performance.now() - t0;
      samples.push({index: idx, label, ms: Number(dt.toFixed(2))});
      await new Promise((r) => setTimeout(r, 80));
    }
    return {skipped: false, samples};
  })()`);
}

async function measureChatlistScroll() {
  return evalInRenderer(`(async () => {
    const scroller =
      document.querySelector('#chatlist-container .scrollable-y.active') ||
      document.querySelector('#chatlist-container .scrollable-y') ||
      document.querySelector('#chatlist-container');
    if(!scroller || scroller.scrollHeight <= scroller.clientHeight + 50) {
      return {skipped: true, reason: 'Chatlist not scrollable', frameTimes: []};
    }
    const initialTop = scroller.scrollTop;
    const maxScroll = Math.min(scroller.scrollHeight - scroller.clientHeight, 3600);
    const steps = 24;
    const stepDelta = Math.max(80, Math.floor(maxScroll / (steps / 2)));
    const frameTimes = [];

    const waitFrame = () => new Promise((r) => requestAnimationFrame(r));
    let prev = await waitFrame();
    for(let i = 1; i <= steps; i++) {
      const goingDown = i <= steps / 2;
      const target = goingDown ?
        Math.min(maxScroll, initialTop + i * stepDelta) :
        Math.max(initialTop, maxScroll - (i - steps / 2) * stepDelta);
      scroller.scrollTop = target;
      const now = await waitFrame();
      frameTimes.push(Number((now - prev).toFixed(2)));
      prev = now;
    }
    scroller.scrollTop = initialTop;
    await waitFrame();
    return {
      skipped: false,
      steps,
      maxScroll,
      frameTimes
    };
  })()`);
}

async function measureBridgeDrawerToggle() {
  return evalInRenderer(`(async () => {
    const toggleBtn = document.getElementById('ugram-bridge-toggle-btn');
    const drawer = document.getElementById('ugram-bridge-drawer');
    if(!toggleBtn || !drawer) {
      return {skipped: true, reason: 'Bridge toggle or drawer not found'};
    }
    const wasOpen = !drawer.hidden;
    const nextPaint = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const openSamples = [];
    const closeSamples = [];
    const openReflowSamples = [];
    let drawerMutationsOnClose = 0;

    if(wasOpen) {
      toggleBtn.click();
      await nextPaint();
    }

    const obs = new MutationObserver((records) => {
      if(drawer.hidden) {
        drawerMutationsOnClose += records.length;
      }
    });
    obs.observe(drawer, {subtree: true, childList: true, attributes: true});

    for(let i = 0; i < 3; i++) {
      const t0 = performance.now();
      toggleBtn.click();
      const reflowStart = performance.now();
      void drawer.getBoundingClientRect();
      const reflowMs = performance.now() - reflowStart;
      await nextPaint();
      const openMs = performance.now() - t0;
      openSamples.push(Number(openMs.toFixed(2)));
      openReflowSamples.push(Number(reflowMs.toFixed(2)));

      const t1 = performance.now();
      toggleBtn.click();
      void drawer.getBoundingClientRect();
      await nextPaint();
      const closeMs = performance.now() - t1;
      closeSamples.push(Number(closeMs.toFixed(2)));
    }

    obs.disconnect();

    if(wasOpen && drawer.hidden) {
      toggleBtn.click();
      await nextPaint();
    }

    return {
      skipped: false,
      openSamples,
      closeSamples,
      openReflowSamples,
      drawerMutationsOnClose
    };
  })()`);
}

async function measureSettingsToggle() {
  return evalInRenderer(`(async () => {
    const settingsBtn = document.querySelector('.ugram-sidebar-bottom-bar__button[aria-label="Settings"]');
    const chatsBtn = document.querySelector('.ugram-sidebar-bottom-bar__button[aria-label="Chats"]');
    if(!settingsBtn || !chatsBtn) {
      return {skipped: true, reason: 'Settings or Chats bottom bar button not found'};
    }
    const nextPaint = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const waitForClass = (expected, timeoutMs = 3000) => new Promise((resolve) => {
      const start = performance.now();
      const check = () => {
        if(document.documentElement.classList.contains('is-ugram-settings-open') === expected) {
          resolve(true);
          return;
        }
        if(performance.now() - start >= timeoutMs) {
          resolve(false);
          return;
        }
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });

    const initiallyOpen = document.documentElement.classList.contains('is-ugram-settings-open');
    if(initiallyOpen) {
      chatsBtn.click();
      await waitForClass(false);
      await nextPaint();
    }

    const t0 = performance.now();
    settingsBtn.click();
    const opened = await waitForClass(true);
    await nextPaint();
    const openMs = Number((performance.now() - t0).toFixed(2));

    await new Promise((r) => setTimeout(r, 80));

    const t1 = performance.now();
    chatsBtn.click();
    const closed = await waitForClass(false);
    await nextPaint();
    const closeMs = Number((performance.now() - t1).toFixed(2));

    return {
      skipped: false,
      opened,
      closed,
      openMs,
      closeMs
    };
  })()`);
}

async function walkFiles(dir, extFilter) {
  const out = [];
  let entries = [];
  try {
    entries = await readdir(dir, {withFileTypes: true});
  } catch(err) {
    return out;
  }
  for(const entry of entries) {
    const full = path.join(dir, entry.name);
    if(entry.isDirectory()) {
      const nested = await walkFiles(full, extFilter);
      out.push(...nested);
    } else if(extFilter(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

async function runStaticPerfAudit() {
  const scssFiles = [
    ...(await walkFiles(path.join(ROOT, 'src', 'scss'), (n) => n.endsWith('.scss'))),
    ...(await walkFiles(path.join(ROOT, 'src', 'ugram', 'scss'), (n) => n.endsWith('.scss')))
  ];

  const universalSelectors = [];
  const transitionAll = [];
  const deepSelectors = [];

  for(const file of scssFiles) {
    const rel = path.relative(ROOT, file);
    const content = await readFile(file, 'utf8');
    const lines = content.split('\n');
    for(let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if(!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
        continue;
      }
      if(/(?:^|[\s,>+~])\*(?:[\s,{:.[]|$)/.test(trimmed) && !trimmed.startsWith('@use') && !trimmed.startsWith('@forward')) {
        universalSelectors.push({file: rel, line: i + 1, text: trimmed.slice(0, 100)});
      }
      if(/\btransition\s*:\s*[^;]*\ball\b/.test(trimmed)) {
        transitionAll.push({file: rel, line: i + 1, text: trimmed.slice(0, 100)});
      }
      if(trimmed.endsWith('{') && !trimmed.startsWith('@')) {
        const selectorPart = trimmed.slice(0, -1).trim();
        const parts = selectorPart.split(',').map((s) => s.trim());
        for(const sel of parts) {
          const tokens = sel.split(/[\s>+~]+/).filter(Boolean);
          if(tokens.length > 4) {
            deepSelectors.push({file: rel, line: i + 1, depth: tokens.length, text: sel.slice(0, 100)});
          }
        }
      }
    }
  }

  const ugramJsFiles = await walkFiles(
    path.join(ROOT, 'src', 'ugram'),
    (n) => (n.endsWith('.js') || n.endsWith('.ts') || n.endsWith('.tsx')) && !n.includes('.test.')
  );
  const fullDomRebuilds = [];

  for(const file of ugramJsFiles) {
    const rel = path.relative(ROOT, file);
    const content = await readFile(file, 'utf8');
    const lines = content.split('\n');
    for(let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if(/\.innerHTML\s*=\s*['"`]{2}/.test(trimmed) || /\.replaceChildren\s*\(/.test(trimmed)) {
        fullDomRebuilds.push({file: rel, line: i + 1, text: trimmed.slice(0, 100)});
      }
    }
  }

  return {
    scssFilesScanned: scssFiles.length,
    ugramJsFilesScanned: ugramJsFiles.length,
    universalSelectorCount: universalSelectors.length,
    universalSelectorsSample: universalSelectors.slice(0, 15),
    transitionAllCount: transitionAll.length,
    transitionAllSample: transitionAll.slice(0, 15),
    deepSelectorCount: deepSelectors.length,
    deepSelectorsSample: deepSelectors.slice(0, 15),
    fullDomRebuildCount: fullDomRebuilds.length,
    fullDomRebuilds
  };
}

function summarizeResults(raw) {
  const folderTimes = (raw.interactions.folderSwitch?.samples || []).map((s) => s.ms);
  const scrollFrames = raw.interactions.chatlistScroll?.frameTimes || [];
  const bridgeOpen = raw.interactions.bridgeToggle?.openSamples || [];
  const bridgeClose = raw.interactions.bridgeToggle?.closeSamples || [];
  const bridgeReflow = raw.interactions.bridgeToggle?.openReflowSamples || [];

  return {
    timestamp: new Date().toISOString(),
    memory: raw.memoryAndDom.memory ? {
      usedMB: bytesToMB(raw.memoryAndDom.memory.usedJSHeapSize),
      totalMB: bytesToMB(raw.memoryAndDom.memory.totalJSHeapSize),
      limitMB: bytesToMB(raw.memoryAndDom.memory.jsHeapSizeLimit)
    } : null,
    dom: raw.memoryAndDom.dom,
    memoryReport: raw.memoryAndDom.memoryReport,
    idle: raw.idle,
    interactions: {
      folderSwitch: {
        ...raw.interactions.folderSwitch,
        p50Ms: percentile(folderTimes, 50),
        maxMs: folderTimes.length ? round2(Math.max(...folderTimes)) : 0
      },
      chatlistScroll: {
        skipped: raw.interactions.chatlistScroll?.skipped || false,
        steps: raw.interactions.chatlistScroll?.steps || 0,
        meanFrameMs: scrollFrames.length ? round2(scrollFrames.reduce((a, b) => a + b, 0) / scrollFrames.length) : 0,
        p50FrameMs: percentile(scrollFrames, 50),
        p95FrameMs: percentile(scrollFrames, 95),
        maxFrameMs: scrollFrames.length ? round2(Math.max(...scrollFrames)) : 0,
        framesOver16ms: scrollFrames.filter((t) => t > 16.67).length,
        framesOver33ms: scrollFrames.filter((t) => t > 33.3).length
      },
      bridgeToggle: {
        ...raw.interactions.bridgeToggle,
        openP50Ms: percentile(bridgeOpen, 50),
        openMaxMs: bridgeOpen.length ? round2(Math.max(...bridgeOpen)) : 0,
        closeP50Ms: percentile(bridgeClose, 50),
        closeMaxMs: bridgeClose.length ? round2(Math.max(...bridgeClose)) : 0,
        reflowP50Ms: percentile(bridgeReflow, 50)
      },
      settingsToggle: raw.interactions.settingsToggle
    },
    staticAudit: raw.staticAudit
  };
}

function formatHumanReport(report) {
  const lines = [];
  lines.push('=== Ugram Live Performance Benchmark ===');
  lines.push(`Timestamp: ${report.timestamp}`);
  lines.push('');

  lines.push('1. Memory & DOM');
  if(report.memory) {
    lines.push(`  JS Heap: ${report.memory.usedMB} MB used / ${report.memory.totalMB} MB total (limit ${report.memory.limitMB} MB)`);
  }
  lines.push(`  DOM Nodes: ${report.dom.totalNodes} total`);
  lines.push(`    #folders-sidebar: ${report.dom.panes.foldersSidebar} | #column-left: ${report.dom.panes.columnLeft} | #column-center: ${report.dom.panes.columnCenter} | #column-right: ${report.dom.panes.columnRight}`);
  lines.push(`    #ugram-multimodal-bar: ${report.dom.panes.multimodalBar} | #ugram-bridge-drawer: ${report.dom.panes.bridgeDrawer}`);
  lines.push(`  Media Elements: img=${report.dom.media.images}, canvas=${report.dom.media.canvases}, video=${report.dom.media.videos}, svg=${report.dom.media.svgs}`);
  if(report.memoryReport && !report.memoryReport.error) {
    const mr = report.memoryReport;
    lines.push(`  memoryReport(): lottiePlayers=${mr.lottiePlayers ?? 'n/a'}, animationItems=${mr.animationItems ?? 'n/a'}, customEmojiRenderers=${mr.customEmojiRenderers ?? 'n/a'}, chatStack=${mr.chatStack ?? 'n/a'}`);
  }
  lines.push('');

  lines.push(`2. Idle Churn (${report.idle.durationMs}ms window)`);
  lines.push(`  rAF: ${report.idle.raf.fps} FPS (${report.idle.raf.frames} frames) | mean=${report.idle.raf.meanFrameMs}ms, p95=${report.idle.raf.p95FrameMs}ms, max=${report.idle.raf.maxFrameMs}ms | >20ms=${report.idle.raf.framesOver20ms}, >33ms=${report.idle.raf.framesOver33ms}`);
  for(const [name, m] of Object.entries(report.idle.mutations)) {
    lines.push(`  Mutations [${name}]: total=${m.total} (childList=${m.childList}, attr=${m.attributes}, charData=${m.characterData})`);
  }
  lines.push('');

  lines.push('3. Interaction Latency');
  const fs = report.interactions.folderSwitch;
  lines.push(`  Folder switch: p50=${fs.p50Ms}ms, max=${fs.maxMs}ms (${(fs.samples || []).map((s) => `${s.label}:${s.ms}ms`).join(', ')})`);
  const sc = report.interactions.chatlistScroll;
  lines.push(`  Chatlist scroll (${sc.steps} steps): mean=${sc.meanFrameMs}ms, p50=${sc.p50FrameMs}ms, p95=${sc.p95FrameMs}ms, max=${sc.maxFrameMs}ms | >16.7ms=${sc.framesOver16ms}, >33.3ms=${sc.framesOver33ms}`);
  const br = report.interactions.bridgeToggle;
  lines.push(`  Bridge drawer toggle: open p50=${br.openP50Ms}ms (max=${br.openMaxMs}ms, reflow p50=${br.reflowP50Ms}ms) | close p50=${br.closeP50Ms}ms (max=${br.closeMaxMs}ms)`);
  const st = report.interactions.settingsToggle;
  lines.push(`  Settings toggle: open=${st.openMs}ms (ok=${st.opened}), close=${st.closeMs}ms (ok=${st.closed})`);
  lines.push('');

  lines.push('4. Static Perf Audit');
  const sa = report.staticAudit;
  lines.push(`  SCSS files scanned: ${sa.scssFilesScanned} | universal (*): ${sa.universalSelectorCount} | transition:all: ${sa.transitionAllCount} | deep (>4): ${sa.deepSelectorCount}`);
  lines.push(`  src/ugram JS files scanned: ${sa.ugramJsFilesScanned} | full DOM rebuilds (.innerHTML='' / .replaceChildren): ${sa.fullDomRebuildCount}`);
  for(const item of sa.fullDomRebuilds) {
    lines.push(`    - ${item.file}:${item.line}  ${item.text}`);
  }
  return lines.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const outIdx = args.indexOf('--out');
  const outPath = outIdx !== -1 ? args[outIdx + 1] : null;

  const [memoryAndDom, staticAudit] = await Promise.all([
    collectMemoryAndDom(),
    runStaticPerfAudit()
  ]);

  const idle = await collectIdleChurn(2000);
  const folderSwitch = await measureFolderSwitch();
  const chatlistScroll = await measureChatlistScroll();
  const bridgeToggle = await measureBridgeDrawerToggle();
  const settingsToggle = await measureSettingsToggle();

  const report = summarizeResults({
    memoryAndDom,
    idle,
    interactions: {
      folderSwitch,
      chatlistScroll,
      bridgeToggle,
      settingsToggle
    },
    staticAudit
  });

  if(outPath) {
    await writeFile(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }

  if(asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatHumanReport(report));
  }
}

main().catch((err) => {
  console.error(err?.stack || err?.message || String(err));
  process.exit(1);
});
