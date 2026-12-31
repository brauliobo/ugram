(function() {
  try {
    var metrics = window.__ugramColdBootMetrics || (window.__ugramColdBootMetrics = {});
    var hasNativeSplash = Boolean(
      window.__ugramAndroidBridge &&
      typeof window.__ugramAndroidBridge.onColdStaticPainted === 'function'
    );
    var SPLASH_LOGO_SVG = '<svg width="72" height="72" viewBox="0 0 512 512" aria-hidden="true"><rect x="24" y="24" width="464" height="464" rx="112" fill="#090D16"/><rect x="116" y="116" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="116" y="174" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="116" y="232" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="116" y="290" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="174" y="348" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="232" y="348" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="290" y="348" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="174" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="232" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="290" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="116" width="48" height="48" rx="12" fill="#10B981"/></svg>';

    var wireShellInteractions = function(shell) {
      if(!shell || shell.__ugramColdWired) {
        return;
      }
      shell.__ugramColdWired = true;
      shell.addEventListener('click', function(event) {
        var row = event.target && event.target.closest ? event.target.closest('[data-cold-peer-id]') : null;
        if(row) {
          var peerId = Number(row.getAttribute('data-cold-peer-id'));
          if(Number.isFinite(peerId) && peerId !== 0) {
            window.__ugramPendingColdPeerId = peerId;
            var prev = shell.querySelector('.ugram-cold-row.is-cold-selected');
            if(prev && prev !== row) {
              prev.classList.remove('is-cold-selected');
            }
            row.classList.add('is-cold-selected');
          }
          return;
        }
        var folder = event.target && event.target.closest ? event.target.closest('[data-cold-folder-id]') : null;
        if(folder) {
          var folderId = Number(folder.getAttribute('data-cold-folder-id'));
          if(Number.isFinite(folderId)) {
            window.__ugramPendingColdFolderId = folderId;
            var prevFolder = shell.querySelector('.ugram-cold-folder.is-active');
            if(prevFolder && prevFolder !== folder) {
              prevFolder.classList.remove('is-active');
            }
            folder.classList.add('is-active');
          }
        }
      });
    };

    var hideInitialRenderUnderSplash = function(shell) {
      if(!shell || shell.__ugramSplashScheduled) {
        return;
      }
      shell.__ugramSplashScheduled = true;

      var splashEl = null;
      if(!hasNativeSplash && document.body && !document.getElementById('ugram-cold-splash')) {
        splashEl = document.createElement('div');
        splashEl.id = 'ugram-cold-splash';
        splashEl.setAttribute('data-testid', 'ugram-cold-splash');
        splashEl.setAttribute('aria-hidden', 'true');
        splashEl.innerHTML = SPLASH_LOGO_SVG;
        document.body.appendChild(splashEl);
      }

      var revealed = false;
      var revealStaticShell = function() {
        if(revealed) {
          return;
        }
        revealed = true;
        metrics.splashDismissedMs = Math.round(performance.now());
        if(hasNativeSplash) {
          try {
            window.__ugramAndroidBridge.onColdStaticPainted();
          } catch(_e) {}
          return;
        }
        var el = splashEl || document.getElementById('ugram-cold-splash');
        if(el) {
          el.classList.add('is-hiding');
          setTimeout(function() {
            if(el.parentNode) {
              el.parentNode.removeChild(el);
            }
          }, 160);
        }
      };

      // Wait for inline avatar thumbnails to decode and one committed paint frame
      // underneath the splash (capped at 140ms so occluded/background launches never hang).
      var capTimer = setTimeout(revealStaticShell, 140);
      var imgs = shell.querySelectorAll ? shell.querySelectorAll('img.ugram-cold-avatar-img') : [];
      var decodes = [];
      for(var i = 0; i < imgs.length; i++) {
        var img = imgs[i];
        if(!img.complete && typeof img.decode === 'function') {
          decodes.push(img.decode().catch(function() {}));
        }
      }
      var scheduleFrameReveal = function() {
        if(typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(function() {
            clearTimeout(capTimer);
            revealStaticShell();
          });
        } else {
          clearTimeout(capTimer);
          revealStaticShell();
        }
      };
      if(decodes.length && typeof Promise !== 'undefined') {
        Promise.all(decodes).then(scheduleFrameReveal, scheduleFrameReveal);
      } else {
        scheduleFrameReveal();
      }
    };

    var existingShell = document.getElementById('ugram-cold-shell');
    if(existingShell) {
      if(document.body) {
        document.body.classList.remove('has-auth-pages');
        document.body.dataset.ugramColdSnapshot = '1';
      }
      wireShellInteractions(existingShell);
      if(metrics.staticPaintMs === undefined) {
        metrics.staticPaintMs = Math.round(performance.now());
        metrics.source = 'android-ssr';
      }
      hideInitialRenderUnderSplash(existingShell);
      return;
    }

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
    var snapRaw = localStorage.getItem('ugram_cold_snapshot_v2_acc' + accountNumber);
    if(!snapRaw) {
      return;
    }
    var snap = JSON.parse(snapRaw);
    if(!snap || snap.v !== 2 || snap.account !== accountNumber || typeof snap.html !== 'string' || !snap.html) {
      return;
    }
    if(typeof snap.ts === 'number' && (Date.now() - snap.ts) > 7 * 24 * 60 * 60 * 1000) {
      return;
    }
    if(!document.body) {
      return;
    }

    if(typeof snap.css === 'string' && snap.css && !document.getElementById('ugram-cold-style')) {
      var styleEl = document.createElement('style');
      styleEl.id = 'ugram-cold-style';
      styleEl.textContent = snap.css;
      (document.head || document.documentElement).appendChild(styleEl);
    }

    document.body.classList.remove('has-auth-pages');
    document.body.dataset.ugramColdSnapshot = '1';

    var shell = document.createElement('div');
    shell.id = 'ugram-cold-shell';
    shell.setAttribute('data-testid', 'ugram-cold-shell');
    shell.innerHTML = snap.html;
    wireShellInteractions(shell);
    document.body.insertBefore(shell, document.body.firstChild);

    metrics.staticPaintMs = Math.round(performance.now());
    metrics.source = 'localStorage';
    hideInitialRenderUnderSplash(shell);
  } catch(_e) {}
})();
