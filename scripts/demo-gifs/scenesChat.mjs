import {
  cursorMarkup,
  sharedCss,
  sharedRuntimeHelpersJs,
  shellBarMarkup
} from './shared.mjs';

export function buildChatFeaturesSceneHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  ${sharedCss()}
  .sidebar {
    width: 248px;
    background: #212121;
    border-right: 1px solid #2c2c2c;
    padding: 10px 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .chat-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 9px;
    border-radius: 10px;
  }
  .chat-row.active { background: #8774e1; color: #fff; }
  .chat-pane {
    flex: 1;
    display: flex;
    flex-direction: column;
    background: radial-gradient(circle at 80% 20%, rgba(135,116,225,0.06), transparent 55%), #141418;
    position: relative;
  }
  .chat-top {
    height: 48px;
    background: #212121;
    border-bottom: 1px solid #2b2b2b;
    padding: 0 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .slow-pill {
    font-size: 11px;
    padding: 3px 9px;
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.16);
    border: 1px solid rgba(245, 158, 11, 0.4);
    color: #fbbf24;
    font-weight: 600;
  }
  .chat-body {
    flex: 1;
    padding: 14px 22px;
    display: flex;
    flex-direction: column;
    gap: 9px;
    justify-content: flex-end;
  }
  .collapsed-bar {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 11px;
    border-radius: 999px;
    background: rgba(39, 42, 54, 0.92);
    border: 1px solid #353b4d;
    color: #cbd5e1;
    font-size: 12px;
  }
  .collapsed-bar.hover { border-color: #8774e1; background: rgba(135, 116, 225, 0.18); }
  .collapsed-bar.sched { border-color: rgba(56, 189, 248, 0.35); color: #bae6fd; }
  .msg {
    max-width: 470px;
    padding: 9px 13px;
    border-radius: 14px;
    font-size: 13px;
    line-height: 1.4;
    position: relative;
  }
  .msg.in { background: #212121; align-self: flex-start; border-bottom-left-radius: 4px; }
  .msg.deleted-open {
    background: rgba(127, 29, 29, 0.22);
    border: 1px solid rgba(239, 68, 68, 0.45);
    display: none;
  }
  .msg.out { background: #766ac8; align-self: flex-end; border-bottom-right-radius: 4px; color: #fff; }
  .msg-meta {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 10.5px;
    opacity: 0.85;
    float: right;
    margin-left: 10px;
    margin-top: 3px;
  }
  .fwd-btn {
    position: absolute;
    right: -32px;
    top: 50%;
    transform: translateY(-50%);
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #252836;
    border: 1px solid #3b4156;
    color: #e2e8f0;
    font-size: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .fwd-btn.hover { background: #8774e1; border-color: #a78bfa; }
  .queue-badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.26);
    color: #fde68a;
    font-weight: 700;
    font-size: 10.5px;
  }
  .queue-tooltip {
    position: absolute;
    right: 22px;
    bottom: 92px;
    padding: 7px 12px;
    border-radius: 8px;
    background: #0f172a;
    border: 1px solid rgba(245, 158, 11, 0.55);
    color: #fef3c7;
    font-size: 12px;
    font-weight: 600;
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.55);
    opacity: 0;
    transform: translateY(6px);
    z-index: 30;
  }
  .chat-input {
    height: 46px;
    background: #212121;
    border-top: 1px solid #2b2b2b;
    padding: 0 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: #8c8c8c;
    font-size: 12.5px;
  }

  /* Forward Modal */
  .modal-backdrop {
    position: absolute;
    inset: 0;
    background: rgba(8, 10, 16, 0.62);
    display: flex;
    align-items: center;
    justify-content: center;
    opacity: 0;
    pointer-events: none;
    z-index: 35;
  }
  .modal {
    width: 348px;
    background: #1e2029;
    border: 1px solid #353a4d;
    border-radius: 14px;
    padding: 14px 16px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.65);
    display: flex;
    flex-direction: column;
    gap: 10px;
    transform: scale(0.94);
  }
  .modal-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 9px;
    border-radius: 9px;
  }
  .modal-row.selected { background: rgba(135, 116, 225, 0.2); border: 1px solid rgba(135, 116, 225, 0.5); }
  .opt-strip {
    display: flex;
    gap: 7px;
    padding-top: 4px;
    border-top: 1px solid #2d3242;
  }
  .opt-pill {
    padding: 4px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 600;
    background: #282c3a;
    color: #94a3b8;
    border: 1px solid #373d52;
  }
  .opt-pill.remembered {
    background: rgba(16, 185, 129, 0.16);
    border-color: rgba(16, 185, 129, 0.55);
    color: #6ee7b7;
  }
  .primary-btn {
    padding: 7px 14px;
    border-radius: 8px;
    background: #8774e1;
    color: #ffffff;
    font-weight: 700;
    font-size: 12.5px;
    text-align: center;
  }
  .primary-btn.press { background: #9b8af0; }
</style>
</head>
<body>
<div class="app-window">
  ${shellBarMarkup({
    activeTab: 'telegram',
    address: 'ugram://telegram/design-team',
    accountLabel: 'Work',
    autoActive: false,
    badges: {telegram: 2}
  })}
  <div class="workspace-body">
    <div class="sidebar">
      <div class="chat-row">
        <div class="avatar sm" style="background:#4f46e5">★</div>
        <div><div style="font-weight:600">Saved Messages</div><div style="font-size:11.5px;color:#9ca3af">Checklist pinned</div></div>
      </div>
      <div class="chat-row active">
        <div class="avatar sm" style="background:#7c3aed">DT</div>
        <div><div style="font-weight:600">Design Team</div><div style="font-size:11.5px;opacity:0.86">Slow mode · 30s</div></div>
      </div>
      <div class="chat-row">
        <div class="avatar sm" style="background:#059669">TD</div>
        <div><div style="font-weight:600">Tech Digest</div><div style="font-size:11.5px;color:#9ca3af">Hide sender remembered</div></div>
      </div>
      <div class="chat-row">
        <div class="avatar sm" style="background:#0284c7">RN</div>
        <div><div style="font-weight:600">Release Notes</div><div style="font-size:11.5px;color:#9ca3af">v2.4 draft</div></div>
      </div>
    </div>

    <div class="chat-pane">
      <div class="chat-top">
        <div style="display:flex;align-items:center;gap:10px">
          <div class="avatar sm" style="background:#7c3aed">DT</div>
          <div>
            <div style="font-weight:700;font-size:13.5px">Design Team</div>
            <div style="font-size:11px;color:#9ca3af">8 members · Local vault enabled (30d)</div>
          </div>
        </div>
        <span class="slow-pill">⧗ Slow mode · 30s</span>
      </div>

      <div class="chat-body">
        <div class="msg in" id="maya-msg">
          <div style="font-weight:600;font-size:12px;color:#a78bfa;margin-bottom:2px">Maya Lin</div>
          Drafted the release checklist for v2.4 — contrast checks and shortcuts are green.<span class="msg-meta">14:15</span>
          <div class="fwd-btn" id="fwd-btn">↪</div>
        </div>

        <div class="collapsed-bar" id="deleted-collapsed">
          <span style="color:#f87171">🗑</span>
          <span>Deleted message</span>
          <span style="color:#a78bfa;font-weight:600">· Show ⌄</span>
        </div>

        <div class="msg in deleted-open" id="deleted-expanded">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;gap:12px">
            <span style="font-weight:600;font-size:12px;color:#fca5a5">Alex Rivera · Deleted locally kept</span>
            <span style="font-size:11px;color:#cbd5e1">Hide ⌃</span>
          </div>
          Wait — let’s double-check the contrast tokens before tagging the release!<span class="msg-meta">14:16</span>
        </div>

        <div class="collapsed-bar sched">
          <span>🕒</span>
          <span>Scheduled · 18:00</span>
          <span style="color:#7dd3fc;font-weight:600">· Show ⌄</span>
        </div>

        <div class="msg out" id="queued-msg">
          Pushing the final build summary once slow mode clears!
          <span class="msg-meta">
            <span>14:19</span>
            <span class="queue-badge" id="queue-badge">⧗ 12s</span>
          </span>
        </div>
      </div>

      <div class="queue-tooltip" id="queue-tooltip">⧗ Queued for slow mode — sending in <span id="queue-sec">12</span>s</div>

      <div class="chat-input">
        <span>Write a message…</span>
        <span style="font-size:11.5px;color:#fbbf24">1 message queued</span>
      </div>

      <!-- Forward Modal -->
      <div class="modal-backdrop" id="fwd-modal-bg">
        <div class="modal" id="fwd-modal">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-weight:700;font-size:14px">Forward message</span>
            <span style="font-size:11px;color:#6ee7b7">Memory active</span>
          </div>
          <div class="modal-row selected">
            <div class="avatar sm" style="background:#059669">TD</div>
            <div style="flex:1">
              <div style="font-weight:600">Tech Digest</div>
              <div style="font-size:11px;color:#6ee7b7">Remembered: Hide sender</div>
            </div>
            <span style="color:#a78bfa;font-weight:700">✓</span>
          </div>
          <div class="modal-row">
            <div class="avatar sm" style="background:#4f46e5">★</div>
            <div><div style="font-weight:600">Saved Messages</div><div style="font-size:11px;color:#94a3b8">Personal vault</div></div>
          </div>
          <div class="opt-strip">
            <span class="opt-pill remembered">✓ Hide sender</span>
            <span class="opt-pill">Hide caption</span>
          </div>
          <div class="primary-btn" id="modal-send-btn">Forward to Tech Digest</div>
        </div>
      </div>

      <div class="toast" id="fwd-toast">
        <span style="color:#10b981;font-weight:700">✓</span>
        <span>Forwarded to Tech Digest · Hide sender remembered</span>
      </div>
    </div>

    ${cursorMarkup()}
  </div>
</div>

<script>
${sharedRuntimeHelpersJs()}
window.renderFrame = function(frame, totalFrames, fps) {
  const t = frame / fps;

  const deletedOpen = t >= 1.02;
  document.getElementById('deleted-collapsed').style.display = deletedOpen ? 'none' : 'inline-flex';
  document.getElementById('deleted-expanded').style.display = deletedOpen ? 'block' : 'none';
  document.getElementById('deleted-collapsed').classList.toggle('hover', t >= 0.78 && !deletedOpen);

  document.getElementById('fwd-btn').classList.toggle('hover', t >= 1.88 && t < 2.20);

  const modalBg = document.getElementById('fwd-modal-bg');
  const modal = document.getElementById('fwd-modal');
  let modalOp = 0;
  if(t >= 2.15 && t < 3.72) {
    modalOp = t < 2.38 ? easeOutCubic(seg(t, 2.15, 2.38)) : (t > 3.56 ? 1 - seg(t, 3.56, 3.72) : 1);
  }
  modalBg.style.opacity = String(modalOp.toFixed(3));
  modal.style.transform = 'scale(' + (0.94 + 0.06 * modalOp).toFixed(3) + ')';
  document.getElementById('modal-send-btn').classList.toggle('press', t >= 3.35 && t < 3.65);

  const toast = document.getElementById('fwd-toast');
  let toastOp = 0;
  if(t >= 3.68 && t < 4.55) {
    toastOp = t < 3.86 ? easeOutCubic(seg(t, 3.68, 3.86)) : (t > 4.30 ? 1 - seg(t, 4.30, 4.55) : 1);
  }
  showToast(toast, toastOp);

  const secLeft = t >= 4.75 ? 11 : 12;
  document.getElementById('queue-badge').textContent = '⧗ ' + secLeft + 's';
  document.getElementById('queue-sec').textContent = String(secLeft);

  const tip = document.getElementById('queue-tooltip');
  const tipOp = t >= 4.25 ? easeOutCubic(seg(t, 4.25, 4.50)) : 0;
  tip.style.opacity = String(tipOp.toFixed(3));
  tip.style.transform = 'translateY(' + ((1 - tipOp) * 6).toFixed(2) + 'px)';

  const delPt = centerOf('deleted-collapsed', 395, 328);
  const fwdPt = centerOf('fwd-btn', 752, 224);
  const sendPt = centerOf('modal-send-btn', 604, 394);
  const queuePt = centerOf('queue-badge', 892, 446);

  if(t < 1.25) {
    const p = easeInOutCubic(seg(t, 0.15, 0.90));
    setCursor(lerp(560, delPt.x, p), lerp(250, delPt.y, p), t < 0.25 ? seg(t, 0.08, 0.25) : 1);
    setRipple(delPt.x, delPt.y, seg(t, 0.96, 1.24), '#8774e1');
  } else if(t < 2.40) {
    const p = easeInOutCubic(seg(t, 1.32, 2.02));
    setCursor(lerp(delPt.x, fwdPt.x, p), lerp(delPt.y, fwdPt.y, p), 1);
    setRipple(fwdPt.x, fwdPt.y, seg(t, 2.08, 2.38), '#8774e1');
  } else if(t < 3.85) {
    const p = easeInOutCubic(seg(t, 2.55, 3.38));
    setCursor(lerp(fwdPt.x, sendPt.x, p), lerp(fwdPt.y, sendPt.y, p), 1);
    setRipple(sendPt.x, sendPt.y, seg(t, 3.48, 3.78), '#10b981');
  } else {
    const p = easeInOutCubic(seg(t, 3.85, 4.42));
    setCursor(lerp(sendPt.x, queuePt.x, p), lerp(sendPt.y, queuePt.y, p), 1);
    setRipple(0, 0, 0, '#fbbf24');
  }
};
</script>
</body>
</html>`;
}
