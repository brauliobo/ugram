import {
  cursorMarkup,
  iconSvg,
  PLATFORM_PATHS,
  sharedCss,
  sharedRuntimeHelpersJs,
  shellBarMarkup
} from './shared.mjs';

export function buildWorkspacesSceneHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  ${sharedCss()}
  .pane {
    position: absolute;
    inset: 0;
    display: flex;
    opacity: 0;
    pointer-events: none;
  }
  .pane.visible { opacity: 1; }

  /* Telegram pane */
  .tg-sidebar {
    width: 270px;
    background: #212121;
    border-right: 1px solid #2b2b2b;
    display: flex;
    flex-direction: column;
    padding: 10px 8px;
    gap: 4px;
  }
  .tg-search {
    height: 32px;
    border-radius: 16px;
    background: #181818;
    border: 1px solid #2f2f2f;
    padding: 0 12px;
    display: flex;
    align-items: center;
    color: #8c8c8c;
    font-size: 12px;
    margin-bottom: 6px;
  }
  .tg-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 10px;
  }
  .tg-row.active { background: #8774e1; color: #fff; }
  .tg-row-meta { flex: 1; min-width: 0; }
  .tg-row-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
  .tg-row-name { font-weight: 600; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tg-row-time { font-size: 11px; color: #9ca3af; }
  .tg-row.active .tg-row-time, .tg-row.active .tg-row-sub { color: rgba(255,255,255,0.88); }
  .tg-row-sub { font-size: 12px; color: #9ca3af; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
  .tg-pill {
    min-width: 18px; height: 18px; padding: 0 6px; border-radius: 9px;
    background: #8774e1; color: #fff; font-size: 11px; font-weight: 700;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .tg-chat {
    flex: 1;
    display: flex;
    flex-direction: column;
    background: radial-gradient(circle at 20% 20%, rgba(135,116,225,0.06), transparent 55%), #141418;
  }
  .tg-topbar {
    height: 50px;
    background: #212121;
    border-bottom: 1px solid #2c2c2c;
    display: flex;
    align-items: center;
    padding: 0 16px;
    gap: 10px;
  }
  .tg-messages {
    flex: 1;
    padding: 18px 22px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    justify-content: flex-end;
  }
  .bubble {
    max-width: 440px;
    padding: 9px 13px;
    border-radius: 14px;
    font-size: 13px;
    line-height: 1.42;
    position: relative;
  }
  .bubble.in { background: #212121; align-self: flex-start; border-bottom-left-radius: 4px; }
  .bubble.out { background: #766ac8; align-self: flex-end; border-bottom-right-radius: 4px; color: #fff; }
  .bubble-sender { font-weight: 600; font-size: 12px; color: #a78bfa; margin-bottom: 2px; }
  .bubble-time { font-size: 10.5px; opacity: 0.7; float: right; margin-left: 10px; margin-top: 4px; }
  .link-card {
    margin-top: 6px;
    padding: 8px 10px;
    border-left: 3px solid #1d9bf0;
    background: rgba(29, 155, 240, 0.1);
    border-radius: 6px;
    font-size: 12px;
  }
  .tg-input {
    height: 48px;
    background: #212121;
    border-top: 1px solid #2b2b2b;
    display: flex;
    align-items: center;
    padding: 0 16px;
    color: #8c8c8c;
    font-size: 13px;
  }

  /* X pane */
  .x-pane { background: #000000; justify-content: center; }
  .x-nav {
    width: 190px;
    border-right: 1px solid #22262e;
    padding: 18px 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    color: #e7e9ea;
    font-size: 14px;
    font-weight: 600;
  }
  .x-nav-item { display: flex; align-items: center; gap: 10px; opacity: 0.75; }
  .x-nav-item.active { opacity: 1; color: #ffffff; }
  .x-feed { width: 520px; border-right: 1px solid #22262e; display: flex; flex-direction: column; }
  .x-header {
    height: 44px;
    border-bottom: 1px solid #22262e;
    display: flex;
    align-items: center;
    padding: 0 16px;
    font-weight: 700;
    font-size: 14px;
    gap: 24px;
  }
  .x-tab-active {
    height: 44px;
    display: flex;
    align-items: center;
    border-bottom: 3px solid #1d9bf0;
  }
  .x-post {
    padding: 14px 16px;
    border-bottom: 1px solid #22262e;
    display: flex;
    gap: 12px;
  }
  .x-post-body { flex: 1; }
  .x-author { display: flex; gap: 6px; align-items: center; margin-bottom: 4px; }
  .x-name { font-weight: 700; color: #e7e9ea; }
  .x-handle { color: #71767b; font-size: 12.5px; }
  .x-text { color: #e7e9ea; font-size: 13px; line-height: 1.45; }
  .x-media {
    margin-top: 10px;
    height: 112px;
    border-radius: 12px;
    background: linear-gradient(135deg, #111827 0%, #1e1b4b 48%, #064e3b 100%);
    border: 1px solid #273043;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .x-actions { display: flex; gap: 36px; margin-top: 10px; color: #71767b; font-size: 12px; }
  .x-right { width: 250px; padding: 14px 16px; }
  .x-trend-box { background: #16181c; border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }

  /* WhatsApp pane */
  .wa-sidebar { width: 280px; background: #111b21; border-right: 1px solid #222e35; padding: 10px; display: flex; flex-direction: column; gap: 4px; }
  .wa-row { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 8px; }
  .wa-row.active { background: #2a3942; }
  .wa-chat { flex: 1; background: #0b141a; display: flex; flex-direction: column; }
  .wa-top { height: 50px; background: #202c33; padding: 0 16px; display: flex; align-items: center; gap: 10px; border-bottom: 1px solid #2a3942; }
  .wa-msgs { flex: 1; padding: 18px 24px; display: flex; flex-direction: column; gap: 10px; justify-content: flex-end; }
  .wa-b { max-width: 410px; padding: 8px 12px; border-radius: 10px; font-size: 13px; }
  .wa-b.in { background: #202c33; align-self: flex-start; }
  .wa-b.out { background: #005c4b; align-self: flex-end; }

  /* Reddit pane */
  .rd-pane { background: #0e1113; }
  .rd-nav { width: 190px; border-right: 1px solid #22262a; padding: 14px 12px; display: flex; flex-direction: column; gap: 8px; color: #9ca3af; font-size: 12.5px; }
  .rd-nav-item { padding: 7px 10px; border-radius: 8px; }
  .rd-nav-item.active { background: #1f2429; color: #f8fafc; font-weight: 600; }
  .rd-feed { flex: 1; padding: 16px 26px; display: flex; flex-direction: column; gap: 12px; }
  .rd-card {
    background: #161a1d;
    border: 1px solid #262b30;
    border-radius: 12px;
    padding: 14px 16px;
  }
  .rd-sub { font-size: 11.5px; color: #94a3b8; display: flex; align-items: center; gap: 6px; margin-bottom: 5px; }
  .rd-title { font-size: 15px; font-weight: 700; color: #f8fafc; margin-bottom: 6px; }
  .rd-body { font-size: 12.5px; color: #cbd5e1; line-height: 1.45; }
  .rd-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
    padding: 5px 10px;
    border-radius: 7px;
    background: rgba(135, 116, 225, 0.16);
    border: 1px solid rgba(135, 116, 225, 0.45);
    color: #c4b5fd;
    font-weight: 600;
    font-size: 12px;
  }
  .rd-link.hover { background: rgba(135, 116, 225, 0.3); border-color: #a78bfa; }
  .rd-meta { display: flex; gap: 16px; margin-top: 10px; color: #8b949e; font-size: 12px; }
</style>
</head>
<body>
<div class="app-window">
  ${shellBarMarkup({
    activeTab: 'telegram',
    address: 'ugram://telegram/design-team',
    accountLabel: 'Work',
    autoActive: false,
    badges: {telegram: 3, whatsapp: 2}
  })}
  <div class="workspace-body">
    <!-- Pane 1: Telegram -->
    <div class="pane visible" id="pane-telegram">
      <div class="tg-sidebar">
        <div class="tg-search">Search chats or press Space…</div>
        <div class="tg-row" id="tg-row-saved">
          <div class="avatar sm" style="background:#4f46e5">★</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Saved Messages</span><span class="tg-row-time">14:20</span></div>
            <div class="tg-row-sub">Updated release checklist</div>
          </div>
        </div>
        <div class="tg-row active" id="tg-row-design">
          <div class="avatar sm" style="background:#7c3aed">DT</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Design Team</span><span class="tg-row-time">14:18</span></div>
            <div class="tg-row-sub">Maya: New dark token spec ready</div>
          </div>
        </div>
        <div class="tg-row" id="tg-row-osw">
          <div class="avatar sm" style="background:#059669">OS</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Open Source Weekly</span><span class="tg-row-time">14:05</span></div>
            <div class="tg-row-sub" style="display:flex;justify-content:space-between;align-items:center">
              <span>Weekly digest #148 is live</span>
              <span class="tg-pill" id="osw-pill">2</span>
            </div>
          </div>
        </div>
        <div class="tg-row">
          <div class="avatar sm" style="background:#0284c7">AR</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Alex Rivera</span><span class="tg-row-time">13:42</span></div>
            <div class="tg-row-sub">Keyboard nav feels instant now</div>
          </div>
        </div>
        <div class="tg-row">
          <div class="avatar sm" style="background:#d97706">ML</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Maya Lin</span><span class="tg-row-time">12:55</span></div>
            <div class="tg-row-sub" style="display:flex;justify-content:space-between;align-items:center">
              <span>Looks good to merge!</span>
              <span class="tg-pill">1</span>
            </div>
          </div>
        </div>
        <div class="tg-row">
          <div class="avatar sm" style="background:#334155">MH</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Media Helper</span><span class="tg-row-time">11:30</span></div>
            <div class="tg-row-sub">Bot · Ready for clips</div>
          </div>
        </div>
      </div>

      <div class="tg-chat">
        <div class="tg-topbar">
          <div class="avatar sm" id="tg-chat-avatar" style="background:#7c3aed">DT</div>
          <div>
            <div style="font-weight:700;font-size:13.5px" id="tg-chat-title">Design Team</div>
            <div style="font-size:11.5px;color:#9ca3af" id="tg-chat-sub">8 members, 4 online</div>
          </div>
        </div>
        <div class="tg-messages" id="tg-msgs-design">
          <div class="bubble in">
            <div class="bubble-sender">Maya Lin</div>
            Uploaded the updated WCAG AA contrast tokens for dark and classic themes.<span class="bubble-time">14:15</span>
          </div>
          <div class="bubble in">
            <div class="bubble-sender">Alex Rivera</div>
            Nice! Saw this write-up on local-first workspace switching too:
            <div class="link-card">
              <div style="font-weight:600;color:#60a5fa">x.com/dev_digest</div>
              <div style="color:#cbd5e1">Zero-latency desktop workspaces with Ctrl+1–4</div>
            </div>
            <span class="bubble-time">14:17</span>
          </div>
          <div class="bubble out">
            Awesome — switching over to X and WhatsApp to check the threads.<span class="bubble-time">14:18 ✓✓</span>
          </div>
        </div>
        <div class="tg-messages" id="tg-msgs-osw" style="display:none">
          <div class="bubble in">
            <div class="bubble-sender" style="color:#34d399">Open Source Weekly</div>
            <strong>Issue #148 — Local-First Desktop Clients</strong><br/>
            Highlights: isolated workspace sessions, cross-link routing, and scriptable CLIs.<span class="bubble-time">14:04</span>
          </div>
          <div class="bubble in">
            <div class="bubble-sender" style="color:#34d399">Open Source Weekly</div>
            Cross-linked directly from <span style="color:#a78bfa">r/linux</span> — no browser tab juggling needed.<span class="bubble-time">14:05</span>
          </div>
        </div>
        <div class="tg-input">Write a message…</div>
      </div>
    </div>

    <!-- Pane 2: X -->
    <div class="pane x-pane" id="pane-x">
      <div class="x-nav">
        <div style="margin-bottom:4px">${iconSvg(PLATFORM_PATHS.x, 22, '#f8fafc')}</div>
        <div class="x-nav-item active">Home</div>
        <div class="x-nav-item">Explore</div>
        <div class="x-nav-item">Bookmarks</div>
        <div class="x-nav-item">Profile</div>
      </div>
      <div class="x-feed">
        <div class="x-header">
          <div class="x-tab-active">For you</div>
          <div style="color:#71767b;font-weight:500">Following</div>
        </div>
        <div class="x-post">
          <div class="avatar sm" style="background:#1d9bf0">DD</div>
          <div class="x-post-body">
            <div class="x-author"><span class="x-name">Dev Digest</span><span class="x-handle">@dev_digest · 12m</span></div>
            <div class="x-text">Shipping local-first multi-modal workspaces with instant <span style="color:#1d9bf0">Ctrl+1–4</span> switching and isolated session storage. #opensource</div>
            <div class="x-actions"><span>💬 24</span><span>↻ 89</span><span>♡ 412</span><span>🔖 67</span></div>
          </div>
        </div>
        <div class="x-post">
          <div class="avatar sm" style="background:#8b5cf6">DS</div>
          <div class="x-post-body">
            <div class="x-author"><span class="x-name">Design Daily</span><span class="x-handle">@design_daily · 38m</span></div>
            <div class="x-text">WCAG-validated dark palettes keep 8-hour desktop sessions effortless.</div>
            <div class="x-media">
              <div style="font-size:11px;color:#34d399;font-weight:700;letter-spacing:0.06em">DARK PALETTE STUDY</div>
              <div style="display:flex;gap:8px">
                <span style="padding:3px 8px;border-radius:6px;background:#181818;border:1px solid #334155;font-size:11px">#181818</span>
                <span style="padding:3px 8px;border-radius:6px;background:#8774e1;font-size:11px;font-weight:600">#8774E1</span>
                <span style="padding:3px 8px;border-radius:6px;background:#10b981;color:#052e16;font-size:11px;font-weight:700">#10B981</span>
              </div>
            </div>
            <div class="x-actions"><span>💬 18</span><span>↻ 54</span><span>♡ 308</span><span>🔖 91</span></div>
          </div>
        </div>
      </div>
      <div class="x-right">
        <div class="x-trend-box">
          <div style="font-weight:700;font-size:13.5px">Trending in Tech</div>
          <div><div style="font-size:11px;color:#71767b">Software</div><div style="font-weight:600">#LocalFirst</div></div>
          <div><div style="font-size:11px;color:#71767b">Design</div><div style="font-weight:600">WCAG 2.1 AA</div></div>
          <div><div style="font-size:11px;color:#71767b">Linux</div><div style="font-weight:600">Keyboard Workflows</div></div>
        </div>
      </div>
    </div>

    <!-- Pane 3: WhatsApp -->
    <div class="pane" id="pane-whatsapp">
      <div class="wa-sidebar">
        <div style="font-weight:700;font-size:15px;padding:6px 8px 10px;color:#e9edef">Chats</div>
        <div class="wa-row active">
          <div class="avatar sm" style="background:#00a884">PS</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Product Sync</span><span class="tg-row-time">14:19</span></div>
            <div class="tg-row-sub">Alex: Demo build uploaded!</div>
          </div>
        </div>
        <div class="wa-row">
          <div class="avatar sm" style="background:#0284c7">AR</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Alex Rivera</span><span class="tg-row-time">13:10</span></div>
            <div class="tg-row-sub">See you at standup</div>
          </div>
        </div>
        <div class="wa-row">
          <div class="avatar sm" style="background:#65a30d">WH</div>
          <div class="tg-row-meta">
            <div class="tg-row-top"><span class="tg-row-name">Weekend Hikers</span><span class="tg-row-time">Yesterday</span></div>
            <div class="tg-row-sub">Trail map pinned</div>
          </div>
        </div>
      </div>
      <div class="wa-chat">
        <div class="wa-top">
          <div class="avatar sm" style="background:#00a884">PS</div>
          <div>
            <div style="font-weight:700">Product Sync</div>
            <div style="font-size:11.5px;color:#8696a0">Alex, Maya, You</div>
          </div>
        </div>
        <div class="wa-msgs">
          <div class="wa-b in">
            <div style="font-size:11.5px;color:#53bdeb;font-weight:600;margin-bottom:2px">Alex Rivera</div>
            Demo build uploaded — notifications clicked straight into this thread.<span class="bubble-time">14:18</span>
          </div>
          <div class="wa-b out">
            Got it! Checking the Reddit thread next with Ctrl+4.<span class="bubble-time" style="color:#53bdeb">14:19 ✓✓</span>
          </div>
        </div>
        <div class="tg-input" style="background:#202c33;border-color:#2a3942">Type a message</div>
      </div>
    </div>

    <!-- Pane 4: Reddit -->
    <div class="pane rd-pane" id="pane-reddit">
      <div class="rd-nav">
        <div class="rd-nav-item active">Home</div>
        <div class="rd-nav-item">Popular</div>
        <div style="font-size:11px;color:#64748b;padding:8px 10px 2px">COMMUNITIES</div>
        <div class="rd-nav-item">r/linux</div>
        <div class="rd-nav-item">r/selfhosted</div>
        <div class="rd-nav-item">r/opensource</div>
      </div>
      <div class="rd-feed">
        <div class="rd-card">
          <div class="rd-sub"><span style="color:#ff4500;font-weight:700">r/linux</span> · Posted by u/synth_dev · 2h ago</div>
          <div class="rd-title">Single-window workspace switching for Telegram, X, WhatsApp, and Reddit</div>
          <div class="rd-body">Keeping all four messaging and feed apps in one keyboard-driven shell cuts context switching in half. Full release notes are mirrored in the community channel:</div>
          <div class="rd-link" id="rd-cross-link">${iconSvg(PLATFORM_PATHS.telegram, 13, '#c4b5fd')} t.me/open_source_weekly</div>
          <div class="rd-meta"><span>▲ 428</span><span>💬 64 comments</span><span>🔖 Save</span></div>
        </div>
        <div class="rd-card">
          <div class="rd-sub"><span style="color:#38bdf8;font-weight:700">r/selfhosted</span> · Posted by u/cli_builder · 5h ago</div>
          <div class="rd-title">Scriptable desktop CLIs that reuse your active logged-in session</div>
          <div class="rd-body">Being able to pipe status checks and file sends straight from bash without managing separate bot tokens is a huge win.</div>
          <div class="rd-meta"><span>▲ 219</span><span>💬 31 comments</span><span>🔖 Save</span></div>
        </div>
      </div>
    </div>

    <!-- Keycap HUD -->
    <div class="kbd-hud" id="kbd-hud">
      <span class="kbd-key">Ctrl</span>
      <span style="color:#64748b">+</span>
      <span class="kbd-key" id="kbd-num">2</span>
      <span class="kbd-label" id="kbd-desc">Switch to X</span>
    </div>

    <!-- Cross-link toast -->
    <div class="toast" id="route-toast">
      <span style="color:#10b981;font-weight:700">↗</span>
      <span>Cross-link routed → Telegram · Open Source Weekly</span>
    </div>

    ${cursorMarkup()}
  </div>
</div>

<script>
${sharedRuntimeHelpersJs()}
window.renderFrame = function(frame, totalFrames, fps) {
  const t = frame / fps;

  let active = 'telegram';
  let url = 'ugram://telegram/design-team';
  let account = 'Work';
  let waUnread = 2;
  let tgUnread = 3;
  let oswFocused = false;

  if(t >= 1.15 && t < 2.30) {
    active = 'x';
    url = 'https://x.com/home';
    account = 'Personal';
  } else if(t >= 2.30 && t < 3.35) {
    active = 'whatsapp';
    url = 'https://web.whatsapp.com/';
    account = 'Work';
    waUnread = 0;
  } else if(t >= 3.35 && t < 4.45) {
    active = 'reddit';
    url = 'https://www.reddit.com/';
    account = 'Personal';
    waUnread = 0;
  } else if(t >= 4.45) {
    active = 'telegram';
    url = 'ugram://telegram/open_source_weekly';
    account = 'Work';
    waUnread = 0;
    tgUnread = 1;
    oswFocused = true;
  }

  for(const id of ['telegram', 'x', 'whatsapp', 'reddit']) {
    const tab = document.getElementById('tab-' + id);
    const pane = document.getElementById('pane-' + id);
    const isAct = id === active;
    tab.classList.toggle('active', isAct);
    pane.classList.toggle('visible', isAct);
  }

  document.getElementById('shell-url').textContent = url;
  document.getElementById('shell-account').textContent = '● ' + account;

  const bTg = document.getElementById('badge-telegram');
  bTg.textContent = String(tgUnread);
  bTg.style.display = tgUnread > 0 ? 'inline-flex' : 'none';

  const bWa = document.getElementById('badge-whatsapp');
  bWa.textContent = String(waUnread);
  bWa.style.display = waUnread > 0 ? 'inline-flex' : 'none';

  document.getElementById('tg-row-design').classList.toggle('active', !oswFocused);
  document.getElementById('tg-row-osw').classList.toggle('active', oswFocused);
  document.getElementById('osw-pill').style.display = oswFocused ? 'none' : 'inline-flex';
  document.getElementById('tg-msgs-design').style.display = oswFocused ? 'none' : 'flex';
  document.getElementById('tg-msgs-osw').style.display = oswFocused ? 'flex' : 'none';
  const av = document.getElementById('tg-chat-avatar');
  av.textContent = oswFocused ? 'OS' : 'DT';
  av.style.background = oswFocused ? '#059669' : '#7c3aed';
  document.getElementById('tg-chat-title').textContent = oswFocused ? 'Open Source Weekly' : 'Design Team';
  document.getElementById('tg-chat-sub').textContent = oswFocused ? '14.2K subscribers' : '8 members, 4 online';

  const hud = document.getElementById('kbd-hud');
  const kNum = document.getElementById('kbd-num');
  const kDesc = document.getElementById('kbd-desc');
  let hudOp = 0;
  if(t >= 0.90 && t < 1.80) {
    kNum.textContent = '2';
    kDesc.textContent = 'Switch to X';
    hudOp = t < 1.08 ? easeOutCubic(seg(t, 0.90, 1.08)) : (t > 1.55 ? 1 - seg(t, 1.55, 1.80) : 1);
  } else if(t >= 2.08 && t < 2.95) {
    kNum.textContent = '3';
    kDesc.textContent = 'Switch to WhatsApp';
    hudOp = t < 2.24 ? easeOutCubic(seg(t, 2.08, 2.24)) : (t > 2.70 ? 1 - seg(t, 2.70, 2.95) : 1);
  } else if(t >= 3.12 && t < 3.92) {
    kNum.textContent = '4';
    kDesc.textContent = 'Switch to Reddit';
    hudOp = t < 3.28 ? easeOutCubic(seg(t, 3.12, 3.28)) : (t > 3.70 ? 1 - seg(t, 3.70, 3.92) : 1);
  }
  showHud(hud, hudOp, (1 - hudOp) * 8);

  const rdLink = document.getElementById('rd-cross-link');
  const linkPt = centerOf('rd-cross-link', 315, 178);
  if(t >= 3.60 && t < 4.65) {
    const p = easeInOutCubic(seg(t, 3.65, 4.18));
    const cx = lerp(610, linkPt.x, p);
    const cy = lerp(310, linkPt.y, p);
    const curOp = t < 3.75 ? seg(t, 3.60, 3.75) : (t > 4.48 ? 1 - seg(t, 4.48, 4.65) : 1);
    setCursor(cx, cy, curOp);
    rdLink.classList.toggle('hover', t >= 4.05 && t < 4.45);
    setRipple(linkPt.x, linkPt.y, seg(t, 4.26, 4.58), '#a78bfa');
  } else {
    setCursor(610, 310, 0);
    setRipple(linkPt.x, linkPt.y, 0, '#a78bfa');
    rdLink.classList.remove('hover');
  }

  const toast = document.getElementById('route-toast');
  let toastOp = 0;
  if(t >= 4.45 && t < 5.45) {
    toastOp = t < 4.65 ? easeOutCubic(seg(t, 4.45, 4.65)) : (t > 5.20 ? 1 - seg(t, 5.20, 5.45) : 1);
  }
  showToast(toast, toastOp);
};
</script>
</body>
</html>`;
}
