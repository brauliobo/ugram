package com.ugram.app

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import android.webkit.JavascriptInterface
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject

/**
 * Native Android `@JavascriptInterface` bound as `window.__ugramAndroidBridge`
 * across all Ugram WebViews. Handles external links, cross-workspace Share Bridge,
 * Cross-Platform Automations (X Likes/Bookmarks, Reddit Upvotes/Saves), Clipboard,
 * Haptics, Toast, Content Protection (`FLAG_SECURE`), and Android Picture-in-Picture.
 */
class UgramAndroidBridge(
    private val context: Context,
    private val store: AutomationStore,
    private val distServer: LocalDistServer,
    private val fileHelper: AndroidFileHelper = AndroidFileHelper(context),
    initialCallbacks: Callbacks? = null
) {
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile
    private var callbacks: Callbacks? = initialCallbacks

    fun attachCallbacks(next: Callbacks?) {
        callbacks = next
    }

    private fun runOnMain(block: () -> Unit) {
        val cb = callbacks
        if (cb != null) {
            cb.runOnMain(block)
        } else {
            mainHandler.post(block)
        }
    }
    interface Callbacks {
        fun onOpenExternal(url: String)
        fun onShareToSystem(title: String, text: String, url: String)
        fun onDeliverShareToWorkspace(workspace: Workspace, item: ShareBridgeItem, switchToTarget: Boolean)
        fun onEnterPipMode()
        fun onVideoPlayingChanged(playing: Boolean)
        fun onSetContentProtection(enabled: Boolean)
        fun onUnreadBadgeUpdated(workspace: Workspace, count: Int)
        fun onColdStaticPainted()
        fun runOnMain(block: () -> Unit)
    }

    @JavascriptInterface
    fun openExternal(url: String?) {
        if (url.isNullOrBlank()) return
        runOnMain { callbacks?.onOpenExternal(url) }
    }

    @JavascriptInterface
    fun installUpdate(url: String?) {
        if (url.isNullOrBlank()) return
        runOnMain { callbacks?.onOpenExternal(url) }
    }

    @JavascriptInterface
    fun shareToSystem(title: String?, text: String?, url: String?) {
        runOnMain {
            callbacks?.onShareToSystem(title.orEmpty(), text.orEmpty(), url.orEmpty())
        }
    }

    @JavascriptInterface
    fun hasSavedFile(fileKey: String?): Boolean {
        return fileHelper.hasSavedFile(fileKey)
    }

    @JavascriptInterface
    fun getSavedFilePath(fileKey: String?): String {
        return fileHelper.getSavedFilePath(fileKey)
    }

    @JavascriptInterface
    fun openSavedFile(fileKeyOrPath: String?, mimeType: String?): Boolean {
        val file = fileHelper.findSavedFile(fileKeyOrPath) ?: return false
        runOnMain {
            fileHelper.openFileWithSystem(context, file, mimeType)
        }
        return true
    }

    @JavascriptInterface
    fun shareFileToSystem(fileKeyOrPath: String?, mimeType: String?, text: String?, title: String?): Boolean {
        val file = fileHelper.findSavedFile(fileKeyOrPath) ?: return false
        runOnMain {
            fileHelper.shareFileToSystem(context, file, mimeType, text, title)
        }
        return true
    }

    @JavascriptInterface
    fun saveFileToPublicStorage(fileKeyOrPath: String?, mimeType: String?): Boolean {
        val file = fileHelper.findSavedFile(fileKeyOrPath) ?: return false
        val ok = fileHelper.exportToPublicMediaStore(file, mimeType)
        if (ok) {
            runOnMain {
                val dest = when {
                    fileHelper.resolveMimeType(file, mimeType).startsWith("image/") ||
                    fileHelper.resolveMimeType(file, mimeType).startsWith("video/") -> "Gallery"
                    else -> "Downloads"
                }
                Toast.makeText(context, "Saved to $dest", Toast.LENGTH_SHORT).show()
            }
        }
        return ok
    }

    @JavascriptInterface
    fun shareFilesToSystem(fileKeysJson: String?, mimeType: String?, text: String?): Boolean {
        if (fileKeysJson.isNullOrBlank()) return false
        val files = mutableListOf<java.io.File>()
        try {
            val arr = JSONArray(fileKeysJson)
            for (i in 0 until arr.length()) {
                val key = arr.optString(i)
                fileHelper.findSavedFile(key)?.let { files.add(it) }
            }
        } catch (_: Throwable) {
            return false
        }
        if (files.isEmpty()) return false
        runOnMain {
            fileHelper.shareFilesToSystem(context, files, mimeType, text)
        }
        return true
    }

    @JavascriptInterface
    fun shareToWorkspace(
        target: String?,
        text: String?,
        url: String?,
        title: String?,
        source: String?
    ) {
        val targetWorkspace = Workspace.fromId(target)
        val item = ShareBridgeItem(
            id = "share-${System.currentTimeMillis()}",
            source = source?.takeIf { it.isNotBlank() } ?: "android",
            target = targetWorkspace.id,
            title = title.orEmpty(),
            text = text.orEmpty(),
            url = url.orEmpty()
        )
        store.addBridgeItem(item)
        runOnMain {
            callbacks?.onDeliverShareToWorkspace(targetWorkspace, item, switchToTarget = true)
        }
    }

    @JavascriptInterface
    fun getBridgeHistoryJson(): String = store.buildBridgeHistoryJson()

    @JavascriptInterface
    fun clearBridgeHistory() {
        store.clearBridgeHistory()
    }

    @JavascriptInterface
    fun reportAutomationEvent(jsonPayload: String?) {
        if (jsonPayload.isNullOrBlank()) return
        try {
            val payload = JSONObject(jsonPayload)
            val eventType = payload.optString("type").trim()
            val itemKey = payload.optString("itemKey").trim()
            if (eventType.isEmpty() || itemKey.isEmpty()) return

            if (!store.isMasterEnabled()) {
                Log.d(TAG, "Automation master disabled; ignoring $eventType")
                return
            }

            val matchingRules = store.getRules().filter { it.enabled && it.eventType == eventType }
            if (matchingRules.isEmpty()) return

            val url = payload.optString("url", "")
            val text = payload.optString("text", "")
            val title = payload.optString("title", "")
            val author = payload.optString("author", "")
            val source = payload.optString("source", eventType.substringBefore('.'))

            for (rule in matchingRules) {
                if (store.isSeen(rule.id, itemKey)) {
                    continue
                }
                store.markSeen(rule.id, itemKey)

                val summary = buildString {
                    if (author.isNotBlank()) append(author).append(": ")
                    append((title.ifBlank { text }.ifBlank { url }).take(140))
                }
                val item = ShareBridgeItem(
                    id = "auto-${System.currentTimeMillis()}",
                    source = source,
                    target = rule.targetWorkspace,
                    title = title,
                    text = if (author.isNotBlank() && text.isNotBlank()) "$author: $text" else text,
                    url = url,
                    author = author
                )
                store.addBridgeItem(item)
                store.recordRun(
                    AutomationRun(
                        ruleId = rule.id,
                        ruleName = rule.name,
                        eventType = eventType,
                        itemKey = itemKey,
                        summary = summary,
                        status = "relayed"
                    )
                )

                val targetWorkspace = Workspace.fromId(rule.targetWorkspace)
                runOnMain {
                    callbacks?.onDeliverShareToWorkspace(targetWorkspace, item, switchToTarget = false)
                    Toast.makeText(
                        context,
                        "Ugram Automation: ${rule.name}",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "Failed to process automation event: ${e.message}")
        }
    }

    @JavascriptInterface
    fun getAutomationStateJson(): String = store.buildStateJson()

    @JavascriptInterface
    fun setAutomationMasterEnabled(enabled: Boolean) {
        store.setMasterEnabled(enabled)
    }

    @JavascriptInterface
    fun toggleAutomationRule(ruleId: String?, enabled: Boolean) {
        if (!ruleId.isNullOrBlank()) {
            store.toggleRule(ruleId, enabled)
        }
    }

    @JavascriptInterface
    fun copyToClipboard(text: String?) {
        val value = text ?: return
        runOnMain {
            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
            clipboard?.setPrimaryClip(ClipData.newPlainText("Ugram", value))
        }
    }

    @JavascriptInterface
    fun readClipboard(): String {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        val clip = clipboard?.primaryClip ?: return ""
        if (clip.itemCount == 0) return ""
        return clip.getItemAt(0).coerceToText(context)?.toString().orEmpty()
    }

    @JavascriptInterface
    fun hapticFeedback(style: String?) {
        val durationMs = when (style?.lowercase()) {
            "heavy" -> 45L
            "medium" -> 25L
            else -> 12L
        }
        runOnMain {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                    vm?.defaultVibrator?.vibrate(
                        VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE)
                    )
                } else {
                    @Suppress("DEPRECATION")
                    val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                    vibrator?.vibrate(
                        VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE)
                    )
                }
            } catch (_: Exception) {
            }
        }
    }

    @JavascriptInterface
    fun showToast(message: String?) {
        if (message.isNullOrBlank()) return
        runOnMain {
            Toast.makeText(context, message, Toast.LENGTH_SHORT).show()
        }
    }

    @JavascriptInterface
    fun enterPipMode() {
        runOnMain { callbacks?.onEnterPipMode() }
    }

    @JavascriptInterface
    fun setVideoPlaying(playing: Boolean) {
        runOnMain { callbacks?.onVideoPlayingChanged(playing) }
    }

    @JavascriptInterface
    fun setContentProtection(enabled: Boolean) {
        runOnMain { callbacks?.onSetContentProtection(enabled) }
    }

    @JavascriptInterface
    fun reportUnreadBadge(workspaceId: String?, count: Int) {
        val ws = Workspace.fromId(workspaceId)
        runOnMain { callbacks?.onUnreadBadgeUpdated(ws, count.coerceAtLeast(0)) }
    }

    @JavascriptInterface
    fun saveColdStartHtml(accountNumber: Int, css: String?, shellHtml: String?) {
        distServer.saveColdStartCache(accountNumber, css.orEmpty(), shellHtml.orEmpty())
    }

    @JavascriptInterface
    fun clearColdStartHtml(accountNumber: Int) {
        distServer.clearColdStartCache(accountNumber)
    }

    @JavascriptInterface
    fun onColdStaticPainted() {
        runOnMain { callbacks?.onColdStaticPainted() }
    }

    @JavascriptInterface
    fun getPlatformInfoJson(): String {
        return JSONObject().apply {
            put("platform", "android")
            put("app", "ugram")
            put("version", "1.0.0")
            put("pipSupported", true)
            put("sdkInt", Build.VERSION.SDK_INT)
        }.toString()
    }

    companion object {
        private const val TAG = "UgramAndroidBridge"
        const val JS_BRIDGE_NAME = "__ugramAndroidBridge"

        /**
         * Injected on `onPageFinished` for the Telegram WebView (`localhost:<port>`).
         * Keeps the embedded Ugram app cleanly paired with the native Android shell:
         * - exposes `window.ugramAndroid` helpers
         * - tracks video playback state for automatic Android Picture-in-Picture
         * - wires `data-open-external` anchors to native `openExternal`
         * - exposes `window.__ugramReceiveAndroidShare(item)` to drop shared content
         *   directly into Telegram's active message composer (or clipboard fallback)
         */
        val TELEGRAM_SHIM_JS = """
            (function() {
              if (window.__ugramAndroidShimInstalled) return;
              window.__ugramAndroidShimInstalled = true;
              var bridge = window.$JS_BRIDGE_NAME;
              if (!bridge) return;

              window.ugramAndroid = Object.freeze({
                isAndroid: true,
                openExternal: function(url) { bridge.openExternal(String(url || '')); },
                share: function(title, text, url) { bridge.shareToSystem(String(title || ''), String(text || ''), String(url || '')); },
                shareToWorkspace: function(target, payload) {
                  payload = payload || {};
                  bridge.shareToWorkspace(
                    String(target || 'telegram'),
                    String(payload.text || ''),
                    String(payload.url || ''),
                    String(payload.title || ''),
                    'telegram'
                  );
                },
                copy: function(text) { bridge.copyToClipboard(String(text || '')); },
                haptic: function(style) { bridge.hapticFeedback(String(style || 'light')); },
                toast: function(msg) { bridge.showToast(String(msg || '')); },
                enterPip: function() { bridge.enterPipMode(); },
                setContentProtection: function(enabled) { bridge.setContentProtection(!!enabled); }
              });

              document.addEventListener('click', function(e) {
                if (e.defaultPrevented) return;
                var el = e.target && e.target.closest ? e.target.closest('a[data-open-external]') : null;
                if (el && el.href) {
                  e.preventDefault();
                  bridge.openExternal(el.href);
                }
              }, false);

              var isRealWatchedVideo = function(v) {
                if (!v || v.paused || v.ended || v.readyState <= 2) return false;
                if (v.classList && (
                  v.classList.contains('media-sticker') ||
                  v.classList.contains('avatar-video') ||
                  v.classList.contains('emoji-video')
                )) return false;
                if (v.closest && v.closest('.media-sticker-wrapper, .avatar, .emoji-container, .emoticons-dropdown')) return false;
                var inPlayer = Boolean(
                  document.fullscreenElement === v ||
                  (document.fullscreenElement && document.fullscreenElement.contains && document.fullscreenElement.contains(v)) ||
                  (v.closest && v.closest('.media-viewer-whole, .ckin__player, .call-video-container, .group-call-video'))
                );
                if (v.loop && v.muted && !inPlayer) return false;
                if (v.muted && !inPlayer) return false;
                var rect = v.getBoundingClientRect ? v.getBoundingClientRect() : null;
                if (!inPlayer && (!rect || rect.width < 120 || rect.height < 90)) return false;
                return true;
              };
              var lastVideoPlaying = false;
              var updateVideoState = function() {
                var videos = document.querySelectorAll('video');
                var playing = false;
                for (var i = 0; i < videos.length; i++) {
                  if (isRealWatchedVideo(videos[i])) {
                    playing = true;
                    break;
                  }
                }
                if (playing !== lastVideoPlaying) {
                  lastVideoPlaying = playing;
                  bridge.setVideoPlaying(playing);
                }
              };
              document.addEventListener('play', updateVideoState, true);
              document.addEventListener('pause', updateVideoState, true);
              document.addEventListener('ended', updateVideoState, true);
              document.addEventListener('volumechange', updateVideoState, true);
              document.addEventListener('emptied', updateVideoState, true);
              document.addEventListener('fullscreenchange', updateVideoState, true);

              var lastBadge = -1;
              var reportBadge = function() {
                var match = String(document.title || '').match(/^\s*[(\[](\d+)\+?[)\]]\s*/);
                var count = match ? parseInt(match[1], 10) : 0;
                if (count !== lastBadge) {
                  lastBadge = count;
                  bridge.reportUnreadBadge('telegram', count);
                }
              };
              setInterval(reportBadge, 3000);
              reportBadge();

              window.__ugramReceiveAndroidShare = function(item) {
                try {
                  var parts = [];
                  if (item && item.title && (!item.text || item.text.indexOf(item.title) === -1)) parts.push(item.title);
                  if (item && item.text) parts.push(item.text);
                  if (item && item.url && (!item.text || item.text.indexOf(item.url) === -1)) parts.push(item.url);
                  var content = parts.join('\n').trim();
                  if (!content) return false;

                  var composer = document.querySelector(
                    '.input-message-input[contenteditable="true"], [contenteditable="true"].input-field-input'
                  );
                  if (composer) {
                    composer.focus();
                    var sel = window.getSelection();
                    if (sel) {
                      var range = document.createRange();
                      range.selectNodeContents(composer);
                      range.collapse(false);
                      sel.removeAllRanges();
                      sel.addRange(range);
                    }
                    document.execCommand('insertText', false, content);
                    bridge.hapticFeedback('light');
                    return true;
                  }
                  bridge.copyToClipboard(content);
                  bridge.showToast('Copied to clipboard — open a chat to paste');
                  return false;
                } catch (err) {
                  return false;
                }
              };
            })();
        """.trimIndent()

        /**
         * Injected on `onPageFinished` for external workspaces (X, WhatsApp, Reddit).
         * Mirrors `electron/servicePreload.js`:
         * - reports unread badge counts from document.title
         * - watches X Likes/Bookmarks & Reddit Upvotes/Saves for Cross-Platform Automations
         * - exposes `window.__ugramReceiveAndroidShare(item)` for Share Bridge delivery
         */
        fun buildServiceObserverJs(workspaceId: String): String = """
            (function() {
              if (window.__ugramServiceObserverInstalled) return;
              window.__ugramServiceObserverInstalled = true;
              var bridge = window.$JS_BRIDGE_NAME;
              if (!bridge) return;
              var mode = '$workspaceId';

              var lastBadge = -1;
              var reportBadge = function() {
                var title = String(document.title || '');
                var match = title.match(/^\s*[(\[](\d+)\+?[)\]]\s*/);
                var count = match ? parseInt(match[1], 10) : 0;
                if (count !== lastBadge) {
                  lastBadge = count;
                  bridge.reportUnreadBadge(mode, count);
                }
              };
              setInterval(reportBadge, 3000);
              reportBadge();

              function canonicalizeUrl(rawUrl) {
                try {
                  var parsed = new URL(String(rawUrl || ''), window.location.origin);
                  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
                  var host = parsed.hostname.toLowerCase();
                  if (host === 'x.com' || host.endsWith('.x.com') || host === 'twitter.com' || host.endsWith('.twitter.com')) {
                    var m = parsed.pathname.match(/^\/([^/]+)\/status\/(\d+)/i);
                    if (m) return 'https://x.com/' + m[1] + '/status/' + m[2];
                  }
                  if (host === 'reddit.com' || host.endsWith('.reddit.com')) {
                    parsed.search = '';
                    parsed.hash = '';
                    return parsed.toString();
                  }
                  return parsed.toString();
                } catch (e) {
                  return '';
                }
              }

              function emitEvent(payload) {
                if (!payload || !payload.type || !payload.itemKey) return;
                try {
                  bridge.reportAutomationEvent(JSON.stringify(payload));
                } catch (e) {}
              }

              document.addEventListener('click', function(event) {
                var target = event && event.target;
                var el = target && target.nodeType === 1 ? target : (target && target.parentElement);
                if (!el || !el.closest) return;

                if (mode === 'x') {
                  var likeBtn = el.closest('[data-testid="like"]');
                  var bookmarkBtn = likeBtn ? null : el.closest('[data-testid="bookmark"]');
                  var btn = likeBtn || bookmarkBtn;
                  if (btn) {
                    var article = btn.closest('article');
                    var link = article ? article.querySelector('a[href*="/status/"]') : null;
                    var url = canonicalizeUrl((link && (link.getAttribute('href') || link.href)) || window.location.href);
                    if (url) {
                      var handleEl = article ? article.querySelector('[data-testid="User-Name"] a[href^="/"]') : null;
                      var handlePath = handleEl ? (handleEl.getAttribute('href') || '') : '';
                      var seg = handlePath && handlePath.indexOf('/status/') === -1 ? handlePath.replace(/^\/+/, '').split('/')[0] : '';
                      var author = seg ? '@' + seg : '';
                      var text = article && article.querySelector('[data-testid="tweetText"]')
                        ? (article.querySelector('[data-testid="tweetText"]').textContent || '').trim()
                        : '';
                      emitEvent({
                        type: likeBtn ? 'x.like' : 'x.bookmark',
                        itemKey: url,
                        url: url,
                        text: text,
                        title: '',
                        author: author,
                        source: 'x',
                        timestamp: Date.now()
                      });
                    }
                  }
                  return;
                }

                if (mode === 'reddit') {
                  var upvoteBtn = el.closest('button[upvote], [data-testid="upvote-button"], button[aria-label*="upvote" i], .arrow.up');
                  var saveBtn = upvoteBtn ? null : el.closest('button[aria-label*="save" i], [data-testid="save-button"], .save-button a');
                  if (upvoteBtn) {
                    var already = upvoteBtn.getAttribute('aria-pressed') === 'true' || upvoteBtn.classList.contains('upmod');
                    if (!already) {
                      var post = upvoteBtn.closest('shreddit-post, article, [data-testid="post-container"], .thing.link');
                      var rawPermalink = (post && (post.getAttribute('permalink') ||
                        (post.querySelector('a[href*="/comments/"]') && post.querySelector('a[href*="/comments/"]').getAttribute('href')))) || window.location.href;
                      var url = canonicalizeUrl(rawPermalink);
                      if (url) {
                        var title = (post && (post.getAttribute('post-title') ||
                          (post.querySelector('[slot="title"], h1, a.title') && post.querySelector('[slot="title"], h1, a.title').textContent))) || document.title || '';
                        emitEvent({
                          type: 'reddit.upvote',
                          itemKey: url,
                          url: url,
                          text: '',
                          title: String(title).trim(),
                          author: '',
                          source: 'reddit',
                          timestamp: Date.now()
                        });
                      }
                    }
                    return;
                  }
                  if (saveBtn) {
                    var lbl = (saveBtn.getAttribute('aria-label') || '') + ' ' + (saveBtn.textContent || '');
                    if (!/unsave|remove/i.test(lbl)) {
                      var post2 = saveBtn.closest('shreddit-post, article, [data-testid="post-container"], .thing.link');
                      var rawPermalink2 = (post2 && (post2.getAttribute('permalink') ||
                        (post2.querySelector('a[href*="/comments/"]') && post2.querySelector('a[href*="/comments/"]').getAttribute('href')))) || window.location.href;
                      var url2 = canonicalizeUrl(rawPermalink2);
                      if (url2) {
                        var title2 = (post2 && (post2.getAttribute('post-title') ||
                          (post2.querySelector('[slot="title"], h1, a.title') && post2.querySelector('[slot="title"], h1, a.title').textContent))) || document.title || '';
                        emitEvent({
                          type: 'reddit.save',
                          itemKey: url2,
                          url: url2,
                          text: '',
                          title: String(title2).trim(),
                          author: '',
                          source: 'reddit',
                          timestamp: Date.now()
                        });
                      }
                    }
                  }
                }
              }, true);

              window.__ugramReceiveAndroidShare = function(item) {
                try {
                  var parts = [];
                  if (item && item.title && (!item.text || item.text.indexOf(item.title) === -1)) parts.push(item.title);
                  if (item && item.text) parts.push(item.text);
                  if (item && item.url && (!item.text || item.text.indexOf(item.url) === -1)) parts.push(item.url);
                  var content = parts.join('\n').trim();
                  if (!content) return false;

                  var selectors = {
                    x: '[data-testid="tweetTextarea_0"], [role="textbox"][data-testid*="tweet"], [data-testid="dmComposerTextInput"]',
                    whatsapp: 'footer [contenteditable="true"][role="textbox"], [data-testid="conversation-compose-box-input"], div[contenteditable="true"][data-tab="10"]',
                    reddit: 'shreddit-composer [contenteditable="true"], div[contenteditable="true"][role="textbox"], textarea[name="body"], textarea[name="text"]'
                  };
                  var composer = selectors[mode] ? document.querySelector(selectors[mode]) : null;
                  if (composer) {
                    composer.focus();
                    document.execCommand('insertText', false, content);
                    bridge.hapticFeedback('light');
                    return true;
                  }
                  if (mode === 'x') {
                    window.location.assign('https://x.com/intent/post?text=' + encodeURIComponent(content));
                    return true;
                  }
                  if (mode === 'reddit') {
                    window.location.assign('https://www.reddit.com/submit?title=' + encodeURIComponent(content.slice(0, 280)));
                    return true;
                  }
                  bridge.copyToClipboard(content);
                  bridge.showToast('Copied to clipboard — open a chat to paste');
                  return false;
                } catch (err) {
                  return false;
                }
              };
            })();
        """.trimIndent()
    }
}
