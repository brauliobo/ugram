(function() {
  try {
    var metrics = window.__ugramColdBootMetrics || (window.__ugramColdBootMetrics = {});
    var hasNativeSplash = Boolean(
      window.__ugramAndroidBridge &&
      typeof window.__ugramAndroidBridge.onColdStaticPainted === 'function'
    );
    var SPLASH_LOGO_SVG = '<svg width="72" height="72" viewBox="0 0 512 512" aria-hidden="true"><rect x="24" y="24" width="464" height="464" rx="112" fill="#090D16"/><rect x="116" y="116" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="116" y="174" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="116" y="232" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="116" y="290" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="174" y="348" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="232" y="348" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="290" y="348" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="174" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="232" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="290" width="48" height="48" rx="12" fill="#F8FAFC"/><rect x="348" y="116" width="48" height="48" rx="12" fill="#10B981"/></svg>';

    var applySafeClasses = function(el, classString) {
      if(!el || typeof classString !== 'string' || !classString) {
        return;
      }
      var tokens = classString.split(/\s+/);
      for(var i = 0; i < tokens.length; i++) {
        var tok = tokens[i];
        if(tok && /^[a-z0-9_-]+$/i.test(tok)) {
          el.classList.add(tok);
        }
      }
    };

    var ensureExtraStylesheets = function(hrefs) {
      if(!Array.isArray(hrefs) || !hrefs.length || !document.head) {
        return [];
      }
      var existing = {};
      var currentLinks = document.head.querySelectorAll('link[rel="stylesheet"]');
      for(var i = 0; i < currentLinks.length; i++) {
        var raw = currentLinks[i].getAttribute('href') || '';
        existing[raw] = true;
      }
      var promises = [];
      for(var j = 0; j < hrefs.length; j++) {
        var href = hrefs[j];
        if(typeof href !== 'string' || !href || existing[href]) {
          continue;
        }
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.setAttribute('data-ugram-cold-css', '1');
        if(typeof Promise !== 'undefined') {
          promises.push(new Promise(function(resolve) {
            link.onload = resolve;
            link.onerror = resolve;
          }));
        }
        document.head.appendChild(link);
      }
      return promises;
    };

    var wireShellInteractions = function(shell) {
      if(!shell || shell.__ugramColdWired) {
        return;
      }
      shell.__ugramColdWired = true;
      shell.addEventListener('click', function(event) {
        var target = event.target;
        window.__ugramPendingColdTools = !!target.closest('.sidebar-tools-button, .ugram-cold-burger');
        if(window.__ugramPendingColdTools) {
          delete window.__ugramPendingColdPeerId;
          delete window.__ugramPendingColdFolderId;
          return;
        }
        if(target && target.closest && target.closest('a[href]')) {
          event.preventDefault();
        }
        var row = target && target.closest ? target.closest('[data-cold-peer-id], .chatlist-chat[data-peer-id]') : null;
        if(row) {
          var rawPeer = row.getAttribute('data-cold-peer-id') || row.getAttribute('data-peer-id');
          var peerId = Number(rawPeer);
          if(Number.isFinite(peerId) && peerId !== 0) {
            window.__ugramPendingColdPeerId = peerId;
            var prev = shell.querySelector('.ugram-cold-row.is-cold-selected, .chatlist-chat.is-cold-selected');
            if(prev && prev !== row) {
              prev.classList.remove('is-cold-selected');
            }
            row.classList.add('is-cold-selected');
          }
          return;
        }
        var folder = target && target.closest ? target.closest('[data-cold-folder-id], [data-filter-id]') : null;
        if(folder) {
          var rawFolder = folder.getAttribute('data-cold-folder-id') || folder.getAttribute('data-filter-id');
          var folderId = Number(rawFolder);
          if(Number.isFinite(folderId)) {
            window.__ugramPendingColdFolderId = folderId;
            var prevFolder = shell.querySelector('.ugram-cold-folder.is-active, [data-filter-id].active');
            if(prevFolder && prevFolder !== folder) {
              prevFolder.classList.remove('is-active');
              prevFolder.classList.remove('active');
            }
            folder.classList.add(folder.hasAttribute('data-cold-folder-id') ? 'is-active' : 'active');
          }
        }
      });
    };

    var hideInitialRenderUnderSplash = function(shell, extraPromises) {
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

      // Wait for cached stylesheets, tgico icon font, inline avatar thumbs, and one paint frame
      // underneath the splash (capped at 180ms so background launches never stall).
      var capTimer = setTimeout(revealStaticShell, 180);
      var waits = Array.isArray(extraPromises) ? extraPromises.slice() : [];
      if(document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
        waits.push(document.fonts.ready.catch(function() {}));
      }
      var imgs = shell.querySelectorAll ? shell.querySelectorAll('img.ugram-cold-avatar-img, img.avatar-photo') : [];
      for(var i = 0; i < imgs.length; i++) {
        var img = imgs[i];
        if(!img.complete && typeof img.decode === 'function') {
          waits.push(img.decode().catch(function() {}));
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
      if(waits.length && typeof Promise !== 'undefined') {
        Promise.all(waits).then(scheduleFrameReveal, scheduleFrameReveal);
      } else {
        scheduleFrameReveal();
      }
    };

    var search = window.location && window.location.search ? window.location.search : '';
    var match = search.match(/[?&]account=([1-4])(?:&|$)/);
    var accountNumber = match ? Number(match[1]) : 1;

    var existingShell = document.getElementById('ugram-cold-shell');
    if(existingShell) {
      var ssrMeta = null;
      try {
        var ssrRaw = localStorage.getItem('ugram_cold_snapshot_v3_acc' + accountNumber);
        ssrMeta = ssrRaw ? JSON.parse(ssrRaw) : null;
      } catch(_e) {}
      if(ssrMeta) {
        applySafeClasses(document.documentElement, ssrMeta.htmlClass);
        applySafeClasses(document.body, ssrMeta.bodyClass);
      }
      var ssrCssWaits = ssrMeta ? ensureExtraStylesheets(ssrMeta.extraCssHrefs) : [];
      if(document.body) {
        document.body.classList.remove('has-auth-pages');
        document.body.dataset.ugramColdSnapshot = '1';
      }
      wireShellInteractions(existingShell);
      if(metrics.staticPaintMs === undefined) {
        metrics.staticPaintMs = Math.round(performance.now());
        metrics.source = 'android-ssr';
      }
      hideInitialRenderUnderSplash(existingShell, ssrCssWaits);
      return;
    }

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
    var snapRaw = localStorage.getItem('ugram_cold_snapshot_v3_acc' + accountNumber);
    if(!snapRaw) {
      return;
    }
    var snap = JSON.parse(snapRaw);
    if(!snap || snap.v !== 3 || snap.account !== accountNumber || typeof snap.html !== 'string' || !snap.html) {
      return;
    }
    if(typeof snap.ts === 'number' && (Date.now() - snap.ts) > 7 * 24 * 60 * 60 * 1000) {
      return;
    }
    if(!document.body) {
      return;
    }

    applySafeClasses(document.documentElement, snap.htmlClass);
    applySafeClasses(document.body, snap.bodyClass);
    var extraCssWaits = ensureExtraStylesheets(snap.extraCssHrefs);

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
    if(snap.realDom) {
      shell.setAttribute('data-ugram-real-dom', '1');
    }
    shell.innerHTML = snap.html;
    wireShellInteractions(shell);
    // Append AFTER #page-chats so document.getElementById('#page-chats' | '#column-left' | ...)
    // always resolves to the real live DOM while CSS #id selectors still style the cold shell.
    document.body.appendChild(shell);

    metrics.staticPaintMs = Math.round(performance.now());
    metrics.source = 'localStorage';
    hideInitialRenderUnderSplash(shell, extraCssWaits);
  } catch(_e) {}
})();
