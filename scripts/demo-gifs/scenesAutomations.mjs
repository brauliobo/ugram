import {
  cursorMarkup,
  iconSvg,
  PLATFORM_PATHS,
  sharedCss,
  sharedRuntimeHelpersJs,
  shellBarMarkup
} from './shared.mjs';

export function buildAutomationsSceneHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  ${sharedCss()}
  .split-left {
    width: 586px;
    background: #000000;
    border-right: 1px solid #262a36;
    display: flex;
    flex-direction: column;
  }
  .x-top {
    height: 44px;
    border-bottom: 1px solid #22262e;
    display: flex;
    align-items: center;
    padding: 0 18px;
    gap: 12px;
    font-weight: 700;
    font-size: 14px;
  }
  .x-card {
    padding: 15px 18px;
    border-bottom: 1px solid #1e222a;
    display: flex;
    gap: 12px;
  }
  .x-card.featured { background: rgba(29, 155, 240, 0.03); }
  .x-video {
    margin-top: 10px;
    height: 154px;
    border-radius: 12px;
    background: linear-gradient(135deg, #090d16 0%, #172554 55%, #065f46 100%);
    border: 1px solid #273244;
    position: relative;
    overflow: hidden;
    padding: 14px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .play-ring {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: rgba(15, 23, 42, 0.72);
    border: 2px solid rgba(255, 255, 255, 0.85);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    padding-left: 3px;
  }
  .x-bar { display: flex; gap: 34px; margin-top: 11px; color: #71767b; font-size: 12.5px; align-items: center; }
  .heart-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 9px;
    border-radius: 999px;
    color: #71767b;
    font-weight: 600;
  }
  .heart-btn.liked {
    color: #f91880;
    background: rgba(249, 24, 128, 0.14);
  }

  /* Automations drawer */
  .drawer {
    flex: 1;
    background: #171921;
    display: flex;
    flex-direction: column;
    padding: 12px 14px;
    gap: 10px;
    overflow: hidden;
  }
  .drawer-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 8px;
    border-bottom: 1px solid #262b38;
  }
  .drawer-title { font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 7px; }
  .switch-pill {
    width: 32px;
    height: 18px;
    border-radius: 999px;
    background: #10b981;
    position: relative;
  }
  .switch-knob {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #fff;
    position: absolute;
    right: 2px;
    top: 2px;
  }
  .section-label {
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: #94a3b8;
    text-transform: uppercase;
    display: flex;
    justify-content: space-between;
  }
  .rule-card {
    background: #1f2330;
    border: 1px solid #2e3447;
    border-radius: 10px;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .rule-title { font-weight: 600; font-size: 12.5px; color: #f8fafc; display: flex; justify-content: space-between; align-items: center; }
  .tag-row { display: flex; gap: 5px; flex-wrap: wrap; }
  .tag {
    font-size: 10.5px;
    padding: 2px 7px;
    border-radius: 5px;
    background: #282e3f;
    color: #cbd5e1;
  }
  .tag.violet { background: rgba(135, 116, 225, 0.2); color: #d8b4fe; }
  .run-card {
    background: #1f2330;
    border: 1px solid #30374b;
    border-radius: 11px;
    padding: 11px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    opacity: 0;
    transform: translateY(-10px);
  }
  .run-card.done { border-color: rgba(16, 185, 129, 0.55); box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.18); }
  .status-pill {
    font-size: 10.5px;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 999px;
  }
  .status-pill.warn { background: rgba(245, 158, 11, 0.18); color: #fbbf24; }
  .status-pill.ok { background: rgba(16, 185, 129, 0.18); color: #34d399; }
  .timeline { display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; color: #cbd5e1; }
  .tl-row { display: flex; align-items: center; gap: 7px; }
  .tl-glyph { width: 14px; text-align: center; font-weight: 700; }
  .tl-glyph.done { color: #10b981; }
  .tl-glyph.live { color: #fbbf24; }
  .deliveries { display: flex; gap: 6px; flex-wrap: wrap; padding-top: 2px; }
  .deliv-chip {
    font-size: 11px;
    font-weight: 600;
    padding: 3px 8px;
    border-radius: 7px;
    background: #282e3f;
    color: #cbd5e1;
    border: 1px solid #394259;
  }
  .deliv-chip.sent {
    background: rgba(16, 185, 129, 0.16);
    border-color: rgba(16, 185, 129, 0.5);
    color: #6ee7b7;
  }
  .expanded-box {
    margin-top: 2px;
    padding: 8px 9px;
    border-radius: 8px;
    background: #151822;
    border: 1px solid #282f42;
    font-size: 11px;
    color: #94a3b8;
    display: none;
    flex-direction: column;
    gap: 4px;
  }
  .prev-run {
    background: #1b1e29;
    border: 1px solid #272c3a;
    border-radius: 9px;
    padding: 8px 10px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 11.5px;
    color: #9ca3af;
  }
</style>
</head>
<body>
<div class="app-window">
  ${shellBarMarkup({
    activeTab: 'x',
    address: 'https://x.com/home',
    accountLabel: 'Personal',
    autoActive: true,
    badges: {telegram: 1}
  })}
  <div class="workspace-body">
    <div class="split-left">
      <div class="x-top">
        ${iconSvg(PLATFORM_PATHS.x, 16, '#f8fafc')}
        <span>Home</span>
        <span style="margin-left:auto;font-size:11.5px;font-weight:500;color:#64748b">Live side-by-side view</span>
      </div>
      <div class="x-card featured">
        <div class="avatar sm" style="background:#8b5cf6">DD</div>
        <div style="flex:1">
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:4px">
            <span style="font-weight:700;color:#f8fafc">Design Daily</span>
            <span style="color:#71767b;font-size:12px">@design_daily · 6m</span>
          </div>
          <div style="color:#e7e9ea;font-size:13px">Pixel-lattice motion study — smooth 60fps shader loop built with zero external dependencies.</div>
          <div class="x-video">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span style="font-size:10.5px;font-weight:700;color:#6ee7b7;background:rgba(16,185,129,0.16);padding:2px 7px;border-radius:5px">CLIP · 0:18</span>
              <span style="font-size:11px;color:#cbd5e1">1080p60</span>
            </div>
            <div class="play-ring">▶</div>
            <div style="display:flex;justify-content:space-between;font-size:11px;color:#cbd5e1">
              <span>lattice-study.mp4</span>
              <span>1.4 MB</span>
            </div>
          </div>
          <div class="x-bar">
            <span>💬 19</span>
            <span>↻ 64</span>
            <span class="heart-btn" id="heart-btn"><span id="heart-icon">♡</span> <span id="heart-count">412</span></span>
            <span>🔖 82</span>
          </div>
        </div>
      </div>
      <div class="x-card">
        <div class="avatar sm" style="background:#0ea5e9">DV</div>
        <div style="flex:1">
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:4px">
            <span style="font-weight:700;color:#f8fafc">Dev Digest</span>
            <span style="color:#71767b;font-size:12px">@dev_digest · 24m</span>
          </div>
          <div style="color:#cbd5e1;font-size:12.5px">Tip: keep cross-platform automation rules non-destructive in a side drawer so you never lose your scroll position.</div>
          <div class="x-bar"><span>💬 11</span><span>↻ 32</span><span>♡ 194</span><span>🔖 45</span></div>
        </div>
      </div>
    </div>

    <!-- Right Automations Drawer -->
    <div class="drawer">
      <div class="drawer-head">
        <div class="drawer-title"><span class="live-dot"></span><span>Automations</span></div>
        <div style="display:flex;align-items:center;gap:8px;font-size:11.5px;color:#94a3b8">
          <span>Active</span>
          <div class="switch-pill"><div class="switch-knob"></div></div>
        </div>
      </div>

      <div class="section-label"><span>Active Rules (1)</span><span style="color:#6ee7b7">Auto-saved</span></div>
      <div class="rule-card">
        <div class="rule-title">
          <span>X Like → Send → Forward Reply</span>
          <span style="color:#10b981;font-size:11px">● ON</span>
        </div>
        <div style="font-size:11.5px;color:#94a3b8">Media Helper → Tech Digest, Design Clips</div>
        <div class="tag-row">
          <span class="tag violet">Media only</span>
          <span class="tag">Dedupe · 142 seen</span>
        </div>
      </div>

      <div class="section-label"><span>Live Runs & History</span><span id="run-counter">1 recent</span></div>

      <div class="run-card" id="live-run-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span style="font-weight:700;font-size:12.5px;color:#f8fafc">@design_daily · Clip</span>
          <span class="status-pill warn" id="run-status-pill">Waiting reply</span>
        </div>
        <div class="timeline" id="run-timeline">
          <div class="tl-row"><span class="tl-glyph done">✓</span><span>Sent link to Media Helper</span></div>
          <div class="tl-row" id="tl-step-2"><span class="tl-glyph live" id="tl-g2">●</span><span id="tl-t2">Downloading media…</span></div>
          <div class="tl-row" id="tl-step-3" style="display:none"><span class="tl-glyph live" id="tl-g3">●</span><span id="tl-t3">Forwarding to 2 channels…</span></div>
        </div>
        <div class="deliveries">
          <span class="deliv-chip" id="deliv-1">◷ Tech Digest</span>
          <span class="deliv-chip" id="deliv-2">◷ Design Clips</span>
        </div>
        <div class="expanded-box" id="expanded-box">
          <div style="display:flex;justify-content:space-between;color:#e2e8f0;font-weight:600">
            <span>Per-destination delivery log</span><span style="color:#34d399">2 / 2 sent</span>
          </div>
          <div>✓ Tech Digest · msg #9104 · 0.4s</div>
          <div>✓ Design Clips · msg #3318 · 0.6s</div>
          <div>Deduplication key recorded (143 seen)</div>
        </div>
      </div>

      <div class="prev-run">
        <span>@dev_digest · Video thread</span>
        <span class="status-pill ok">Succeeded</span>
      </div>
    </div>

    ${cursorMarkup()}
  </div>
</div>

<script>
${sharedRuntimeHelpersJs()}
window.renderFrame = function(frame, totalFrames, fps) {
  const t = frame / fps;

  const heartBtn = document.getElementById('heart-btn');
  const heartIcon = document.getElementById('heart-icon');
  const heartCount = document.getElementById('heart-count');
  const liked = t >= 1.00;
  heartBtn.classList.toggle('liked', liked);
  heartIcon.textContent = liked ? '♥' : '♡';
  heartCount.textContent = liked ? '413' : '412';

  const card = document.getElementById('live-run-card');
  const cardP = easeOutCubic(seg(t, 1.22, 1.62));
  card.style.opacity = String(cardP.toFixed(3));
  card.style.transform = 'translateY(' + ((1 - cardP) * -10).toFixed(2) + 'px)';
  document.getElementById('run-counter').textContent = t >= 1.22 ? '1 live · 1 recent' : '1 recent';

  const pill = document.getElementById('run-status-pill');
  const g2 = document.getElementById('tl-g2');
  const t2 = document.getElementById('tl-t2');
  const s3 = document.getElementById('tl-step-3');
  const g3 = document.getElementById('tl-g3');
  const t3 = document.getElementById('tl-t3');
  const d1 = document.getElementById('deliv-1');
  const d2 = document.getElementById('deliv-2');
  const expanded = document.getElementById('expanded-box');

  const stageReplyDone = t >= 2.35;
  const stageDeliv1 = t >= 2.95;
  const stageDeliv2 = t >= 3.45;
  const stageExpanded = t >= 4.28;

  if(!stageReplyDone) {
    pill.textContent = 'Waiting reply';
    pill.className = 'status-pill warn';
    g2.textContent = '●';
    g2.className = 'tl-glyph live';
    t2.textContent = t < 1.85 ? 'Waiting for reply…' : 'Downloading media…';
    s3.style.display = 'none';
  } else if(!stageDeliv2) {
    pill.textContent = 'Forwarding…';
    pill.className = 'status-pill warn';
    g2.textContent = '✓';
    g2.className = 'tl-glyph done';
    t2.textContent = 'Media reply received (1.4 MB)';
    s3.style.display = 'flex';
    g3.textContent = '●';
    g3.className = 'tl-glyph live';
    t3.textContent = 'Forwarding to 2 destinations…';
  } else {
    pill.textContent = 'Succeeded';
    pill.className = 'status-pill ok';
    g2.textContent = '✓';
    g2.className = 'tl-glyph done';
    t2.textContent = 'Media reply received (1.4 MB)';
    s3.style.display = 'flex';
    g3.textContent = '✓';
    g3.className = 'tl-glyph done';
    t3.textContent = 'Forwarded to 2 channels';
  }

  card.classList.toggle('done', stageDeliv2);
  d1.className = stageDeliv1 ? 'deliv-chip sent' : 'deliv-chip';
  d1.textContent = stageDeliv1 ? '✓ Tech Digest' : '◷ Tech Digest';
  d2.className = stageDeliv2 ? 'deliv-chip sent' : 'deliv-chip';
  d2.textContent = stageDeliv2 ? '✓ Design Clips' : '◷ Design Clips';
  expanded.style.display = stageExpanded ? 'flex' : 'none';

  const heartPt = centerOf('heart-btn', 236, 305);
  const runCardPt = centerOf('live-run-card', 765, 295);
  if(t < 1.55) {
    const p = easeInOutCubic(seg(t, 0.15, 0.92));
    const cx = lerp(420, heartPt.x, p);
    const cy = lerp(190, heartPt.y, p);
    const op = t < 0.28 ? seg(t, 0.10, 0.28) : (t > 1.35 ? 1 - seg(t, 1.35, 1.55) : 1);
    setCursor(cx, cy, op);
    setRipple(heartPt.x, heartPt.y, seg(t, 0.98, 1.32), '#f91880');
  } else if(t >= 3.50 && t < 5.05) {
    const p = easeInOutCubic(seg(t, 3.55, 4.16));
    const cx = lerp(520, runCardPt.x, p);
    const cy = lerp(340, runCardPt.y, p);
    const op = t < 3.68 ? seg(t, 3.50, 3.68) : (t > 4.78 ? 1 - seg(t, 4.78, 5.05) : 1);
    setCursor(cx, cy, op);
    setRipple(runCardPt.x, runCardPt.y, seg(t, 4.22, 4.55), '#10b981');
  } else {
    setCursor(0, 0, 0);
    setRipple(0, 0, 0, '#10b981');
  }
};
</script>
</body>
</html>`;
}
