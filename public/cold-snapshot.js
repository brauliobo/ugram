(function() {
  try {
    var search = window.location && window.location.search ? window.location.search : '';
    var match = search.match(/[?&]account=([1-4])(?:&|$)/);
    var accountNumber = match ? Number(match[1]) : 1;
    var hint = window.__ugramThemeHint;
    if(hint === undefined) {
      var hintRaw = localStorage.getItem('ugram_theme_hint');
      hint = hintRaw ? JSON.parse(hintRaw) : null;
    }
    if(hint && hint.passcodeEnabled) {
      return;
    }
    var hasAccount = Boolean(localStorage.getItem('account' + accountNumber) || localStorage.getItem('user_auth'));
    if(!hasAccount) {
      return;
    }
    var snapRaw = localStorage.getItem('ugram_cold_snapshot_v1');
    if(!snapRaw) {
      return;
    }
    var snap = JSON.parse(snapRaw);
    if(!snap || snap.v !== 1 || snap.account !== accountNumber || typeof snap.html !== 'string' || !snap.html) {
      return;
    }
    if(typeof snap.ts === 'number' && (Date.now() - snap.ts) > 7 * 24 * 60 * 60 * 1000) {
      return;
    }
    var pageChats = document.getElementById('page-chats');
    var chatlistContainer = document.getElementById('chatlist-container');
    if(!pageChats || !chatlistContainer) {
      return;
    }
    pageChats.style.display = '';
    if(document.body) {
      document.body.classList.remove('has-auth-pages');
      document.body.dataset.ugramColdSnapshot = '1';
    }
    var overlay = document.createElement('div');
    overlay.id = 'ugram-cold-snapshot';
    overlay.className = 'ugram-cold-snapshot';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML = snap.html;
    overlay.addEventListener('click', function(event) {
      var row = event.target && event.target.closest ? event.target.closest('[data-cold-peer-id]') : null;
      if(row) {
        var peerId = Number(row.getAttribute('data-cold-peer-id'));
        if(Number.isFinite(peerId) && peerId !== 0) {
          window.__ugramPendingColdPeerId = peerId;
          row.classList.add('is-cold-selected');
        }
      }
    });
    chatlistContainer.appendChild(overlay);
  } catch(_e) {}
})();
