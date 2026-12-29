import {
  HEIGHT,
  inlineSvgLogo,
  sharedCss,
  sharedRuntimeHelpersJs,
  WIDTH
} from './shared.mjs';

export function buildCliSceneHtml() {
  const logo = inlineSvgLogo(16);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  ${sharedCss()}
  body { background: #090d14; }
  .term-wrap {
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    padding: 18px;
    background: radial-gradient(circle at 18% 12%, rgba(16, 185, 129, 0.1), transparent 45%), radial-gradient(circle at 85% 88%, rgba(135, 116, 225, 0.12), transparent 50%), #090d14;
    display: flex;
  }
  .term {
    flex: 1;
    border-radius: 13px;
    background: #0d1117;
    border: 1px solid #2b3240;
    box-shadow: 0 22px 60px rgba(0, 0, 0, 0.65);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .term-bar {
    height: 38px;
    background: #161b22;
    border-bottom: 1px solid #262c36;
    display: flex;
    align-items: center;
    padding: 0 14px;
    gap: 8px;
  }
  .dot { width: 11px; height: 11px; border-radius: 50%; }
  .term-title {
    margin-left: 8px;
    display: flex;
    align-items: center;
    gap: 7px;
    color: #c9d1d9;
    font-size: 12.5px;
    font-weight: 600;
  }
  .term-pill {
    margin-left: auto;
    font-size: 11px;
    padding: 2px 9px;
    border-radius: 999px;
    background: rgba(16, 185, 129, 0.14);
    border: 1px solid rgba(16, 185, 129, 0.4);
    color: #6ee7b7;
    font-family: 'JetBrains Mono', ui-monospace, monospace;
  }
  .term-body {
    flex: 1;
    padding: 14px 18px;
    font-family: 'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, monospace;
    font-size: 12px;
    line-height: 1.44;
    color: #e6edf3;
    overflow: hidden;
  }
  .cli-out {
    margin: 3px 0 0 0;
    font-family: inherit;
    font-size: inherit;
    line-height: inherit;
    white-space: pre;
  }
  .block { margin-bottom: 11px; display: none; }
  .p-dir { color: #79c0ff; font-weight: 600; }
  .p-sym { color: #a78bfa; font-weight: 700; }
  .c-cmd { color: #f8fafc; font-weight: 600; }
  .c-ok { color: #34d399; font-weight: 700; }
  .c-dim { color: #8b949e; }
  .c-hl { color: #c4b5fd; }
  .c-cyan { color: #56d4dd; }
  .c-amber { color: #fbbf24; }
  .caret {
    display: inline-block;
    width: 8px;
    height: 14px;
    background: #10b981;
    vertical-align: -2px;
    margin-left: 2px;
  }
</style>
</head>
<body>
<div class="term-wrap">
  <div class="term">
    <div class="term-bar">
      <span class="dot" style="background:#ef4444"></span>
      <span class="dot" style="background:#f59e0b"></span>
      <span class="dot" style="background:#10b981"></span>
      <div class="term-title">${logo}<span>ugram — zsh</span></div>
      <div class="term-pill">--json supported everywhere</div>
    </div>
    <div class="term-body">
      <div class="block" id="b1">
        <div><span class="p-dir">~/projects/ugram</span> <span class="p-sym">$</span> <span class="c-cmd" id="cmd1"></span><span class="caret" id="cur1"></span></div>
        <pre class="cli-out" id="out1" style="display:none"><span class="c-ok">●</span> Ugram running <span class="c-dim">(desktop session reused · 14ms)</span>
  <span class="c-dim">Workspace :</span> <span class="c-hl">telegram</span>   <span class="c-dim">Account :</span> Work
  <span class="c-dim">Unread    :</span> telegram(<span class="c-amber">3</span>)  whatsapp(<span class="c-amber">2</span>)  x(0)  reddit(0)
  <span class="c-dim">Automation:</span> <span class="c-ok">2 active rules</span> · 0 pending</pre>
      </div>

      <div class="block" id="b2">
        <div><span class="p-dir">~/projects/ugram</span> <span class="p-sym">$</span> <span class="c-cmd" id="cmd2"></span><span class="caret" id="cur2"></span></div>
        <pre class="cli-out" id="out2" style="display:none"><span class="c-dim">PEER ID        TITLE                UNREAD  LAST MESSAGE</span>
<span class="c-cyan">me</span>             Saved Messages            0  Updated release checklist
<span class="c-cyan">-1002014401</span>    Design Team               0  Drafted the release checklist
<span class="c-cyan">-1002018822</span>    Open Source Weekly        <span class="c-amber">2</span>  Weekly digest #148 is live
<span class="c-cyan">10482910</span>       Maya Lin                  <span class="c-amber">1</span>  Looks good to merge!</pre>
      </div>

      <div class="block" id="b3">
        <div><span class="p-dir">~/projects/ugram</span> <span class="p-sym">$</span> <span class="c-cmd" id="cmd3"></span><span class="caret" id="cur3"></span></div>
        <pre class="cli-out" id="out3" style="display:none"><span class="c-ok">✓</span> Uploaded <span class="c-hl">release.apk</span> <span class="c-dim">(18.4 MB)</span> → Saved Messages <span class="c-dim">[msg #4821]</span></pre>
      </div>

      <div class="block" id="b4">
        <div><span class="p-dir">~/projects/ugram</span> <span class="p-sym">$</span> <span class="c-cmd" id="cmd4"></span><span class="caret" id="cur4"></span></div>
        <pre class="cli-out" id="out4" style="display:none"><span class="c-cyan">@dev_digest</span>    Shipping local-first workspaces with zero-latency switching
<span class="c-cyan">@design_daily</span>  Pixel-lattice motion study — 60fps shader loop
<span class="c-cyan">@cli_craft</span>     Composable JSON flags make every desktop app scriptable</pre>
      </div>

      <div class="block" id="b5">
        <div><span class="p-dir">~/projects/ugram</span> <span class="p-sym">$</span> <span class="caret" id="cur5"></span></div>
      </div>
    </div>
  </div>
</div>

<script>
${sharedRuntimeHelpersJs()}
const COMMANDS = [
  {id: 1, text: 'ugram status', start: 0.05, typeEnd: 0.55, outAt: 0.68},
  {id: 2, text: 'ugram chats --limit 4', start: 1.25, typeEnd: 1.95, outAt: 2.08},
  {id: 3, text: 'ugram send-file me ./release.apk --caption "Build ready"', start: 2.65, typeEnd: 3.65, outAt: 3.82},
  {id: 4, text: 'ugram x likes --limit 3', start: 4.18, typeEnd: 4.78, outAt: 4.92}
];

window.renderFrame = function(frame, totalFrames, fps) {
  const t = frame / fps;
  const blinkOn = Math.floor(t * 2.4) % 2 === 0;

  for(const item of COMMANDS) {
    const block = document.getElementById('b' + item.id);
    const cmdEl = document.getElementById('cmd' + item.id);
    const curEl = document.getElementById('cur' + item.id);
    const outEl = document.getElementById('out' + item.id);

    if(t < item.start) {
      block.style.display = 'none';
      continue;
    }
    block.style.display = 'block';
    const progress = seg(t, item.start, item.typeEnd);
    const count = Math.round(item.text.length * progress);
    cmdEl.textContent = item.text.slice(0, count);
    curEl.style.display = t < item.outAt ? 'inline-block' : 'none';
    outEl.style.display = t >= item.outAt ? 'block' : 'none';
  }

  const b5 = document.getElementById('b5');
  const cur5 = document.getElementById('cur5');
  b5.style.display = t >= 5.00 ? 'block' : 'none';
  cur5.style.opacity = blinkOn ? '1' : '0.15';
};
</script>
</body>
</html>`;
}
