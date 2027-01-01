package com.ugram.app

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.MutableContextWrapper
import android.content.pm.ApplicationInfo
import android.net.Uri
import android.os.Build
import android.os.Message
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject
import java.util.EnumMap

/**
 * Application-scoped manager for persistent, kept-alive native Android WebViews
 * across all four Ugram workspaces (Telegram, X, WhatsApp, Reddit).
 *
 * Each WebView is backed by a `MutableContextWrapper` so it can be pre-warmed in
 * `UgramApplication.onCreate()`, attached to `MainActivity` with a real Activity
 * context for dialogs/IME, and detached cleanly on `MainActivity.onDestroy()`
 * without leaking the Activity or reloading any live session.
 */
class WorkspaceWebViewManager(
    private val appContext: Context,
    private val distServer: LocalDistServer,
    private val store: AutomationStore,
    private val bridge: UgramAndroidBridge
) {
    interface HostCallbacks {
        fun onProgressChanged(workspace: Workspace, progress: Int)
        fun onOpenExternal(url: String)
        fun onShowFileChooser(
            callback: ValueCallback<Array<Uri>>,
            params: WebChromeClient.FileChooserParams
        ): Boolean
        fun onWebPermissionRequest(request: PermissionRequest)
        fun onFullscreenToggled(fullscreen: Boolean)
        fun onActiveWorkspaceChanged(workspace: Workspace)
        fun onWorkspaceStaticPainted(workspace: Workspace)
    }

    private val webViews = EnumMap<Workspace, WebView>(Workspace::class.java)
    private val contextWrappers = EnumMap<Workspace, MutableContextWrapper>(Workspace::class.java)

    private var currentActivity: Activity? = null
    private var container: FrameLayout? = null
    private var fullscreenContainer: FrameLayout? = null
    private var hostCallbacks: HostCallbacks? = null

    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null

    var activeWorkspace: Workspace = store.getLastWorkspace()
        private set

    @Volatile
    var hasInitialPaintCompleted: Boolean = false
        private set

    fun markInitialPaintCompleted() {
        hasInitialPaintCompleted = true
    }

    init {
        val isDebuggable = (appContext.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (isDebuggable) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        CookieManager.getInstance().setAcceptCookie(true)
    }

    /**
     * Pre-creates and starts loading a single workspace's WebView (typically the
     * user's last selected workspace) before `MainActivity` attaches.
     */
    fun prewarmWorkspace(workspace: Workspace) {
        if (webViews.containsKey(workspace)) return
        try {
            getOrCreateWebView(workspace)
            Log.i(TAG, "Pre-warmed WebView for workspace=${workspace.id}")
        } catch (t: Throwable) {
            Log.w(TAG, "Failed to prewarm workspace=${workspace.id}: ${t.message}")
        }
    }

    fun attachHost(
        activity: Activity,
        workspaceContainer: FrameLayout,
        fsContainer: FrameLayout,
        callbacks: HostCallbacks
    ) {
        currentActivity = activity
        container = workspaceContainer
        fullscreenContainer = fsContainer
        hostCallbacks = callbacks

        for ((_, wrapper) in contextWrappers) {
            wrapper.baseContext = activity
        }
        for ((_, webView) in webViews) {
            attachWebViewToContainer(webView, workspaceContainer)
        }
    }

    fun detachHost(activity: Activity) {
        if (currentActivity !== activity) return
        exitFullscreenIfNeeded()
        for ((_, webView) in webViews) {
            (webView.parent as? ViewGroup)?.removeView(webView)
        }
        for ((_, wrapper) in contextWrappers) {
            wrapper.baseContext = appContext
        }
        currentActivity = null
        container = null
        fullscreenContainer = null
        hostCallbacks = null
    }

    fun switchTo(workspace: Workspace) {
        val targetView = getOrCreateWebView(workspace)
        activeWorkspace = workspace
        store.setLastWorkspace(workspace)

        val hostContainer = container
        if (hostContainer != null) {
            attachWebViewToContainer(targetView, hostContainer)
        }

        for ((ws, view) in webViews) {
            val shouldShow = ws == workspace
            val targetVisibility = if (shouldShow) View.VISIBLE else View.GONE
            if (view.visibility != targetVisibility) {
                view.visibility = targetVisibility
            }
            if (shouldShow && !view.hasFocus()) {
                view.requestFocus()
            }
        }

        hostCallbacks?.onActiveWorkspaceChanged(workspace)
        targetView.progress.let { hostCallbacks?.onProgressChanged(workspace, it) }
    }

    fun activeWebView(): WebView? = webViews[activeWorkspace]

    fun getWebView(workspace: Workspace): WebView? = webViews[workspace]

    fun canActiveGoBack(): Boolean = activeWebView()?.canGoBack() == true

    fun goBackInActive(): Boolean {
        if (exitFullscreenIfNeeded()) return true
        val view = activeWebView() ?: return false
        if (view.canGoBack()) {
            view.goBack()
            return true
        }
        return false
    }

    fun reloadActive() {
        val view = activeWebView() ?: return
        if (view.url.isNullOrBlank()) {
            loadInitialUrl(activeWorkspace, view)
        } else {
            view.reload()
        }
    }

    fun currentUrl(): String = activeWebView()?.url.orEmpty()

    fun currentTitle(): String = activeWebView()?.title.orEmpty()

    fun openDeepLink(url: String) {
        if (url.isBlank()) return
        val targetView = getOrCreateWebView(Workspace.TELEGRAM)
        if (activeWorkspace != Workspace.TELEGRAM) {
            switchTo(Workspace.TELEGRAM)
        }
        val quoted = JSONObject.quote(url)
        targetView.post {
            targetView.evaluateJavascript(
                "(function(){try{if(window.appImManager&&window.appImManager.openUrl){window.appImManager.openUrl($quoted);}else if(window.rootScope){window.rootScope.dispatchEvent('ugram_deep_link',$quoted);}}catch(_e){}})();",
                null
            )
        }
    }

    fun toggleAutomationsDrawer() {
        val targetView = getOrCreateWebView(Workspace.TELEGRAM)
        if (activeWorkspace != Workspace.TELEGRAM) {
            switchTo(Workspace.TELEGRAM)
        }
        targetView.post {
            targetView.evaluateJavascript(
                "window.__ugramToggleBridgeDrawer && window.__ugramToggleBridgeDrawer();",
                null
            )
        }
    }

    fun deliverShare(workspace: Workspace, item: ShareBridgeItem, switchToTarget: Boolean) {
        val targetView = getOrCreateWebView(workspace)
        if (switchToTarget) {
            switchTo(workspace)
        }
        val payloadJson = JSONObject().apply {
            put("id", item.id)
            put("source", item.source)
            put("target", item.target)
            put("title", item.title)
            put("text", item.text)
            put("url", item.url)
            put("author", item.author)
        }.toString()

        targetView.post {
            targetView.evaluateJavascript(
                "window.__ugramReceiveAndroidShare && window.__ugramReceiveAndroidShare($payloadJson);",
                null
            )
        }
    }

    fun exitFullscreenIfNeeded(): Boolean {
        val view = customView ?: return false
        fullscreenContainer?.removeView(view)
        fullscreenContainer?.visibility = View.GONE
        customView = null
        customViewCallback?.onCustomViewHidden()
        customViewCallback = null
        hostCallbacks?.onFullscreenToggled(false)
        return true
    }

    fun onPause() {
        CookieManager.getInstance().flush()
    }

    fun onResume() {
        // Keep WebView compositor & timers warm across background/foreground
        // transitions so reopening the app never flashes or forces a rerender.
    }

    fun destroyAll() {
        exitFullscreenIfNeeded()
        for ((_, webView) in webViews) {
            try {
                (webView.parent as? ViewGroup)?.removeView(webView)
                webView.stopLoading()
                webView.removeJavascriptInterface(UgramAndroidBridge.JS_BRIDGE_NAME)
                webView.destroy()
            } catch (_: Exception) {
            }
        }
        webViews.clear()
        contextWrappers.clear()
    }

    private fun attachWebViewToContainer(webView: WebView, hostContainer: FrameLayout) {
        if (webView.parent === hostContainer) return
        (webView.parent as? ViewGroup)?.removeView(webView)
        hostContainer.addView(
            webView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun getOrCreateWebView(workspace: Workspace): WebView {
        webViews[workspace]?.let { return it }

        val wrapper = MutableContextWrapper(currentActivity ?: appContext)
        val webView = WebView(wrapper).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            visibility = View.GONE
            setBackgroundColor(0xFF0F1115.toInt())
            overScrollMode = View.OVER_SCROLL_NEVER
            // Leave WebView on default LAYER_TYPE_NONE (hardware-accelerated direct compositing):
            // explicit LAYER_TYPE_HARDWARE forces an extra offscreen FBO that Android tears down
            // on backgrounding and causes a visible full-screen flash on warm resume.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            }
        }

        configureSettings(workspace, webView)
        if (workspace == Workspace.TELEGRAM) distServer.mediaCache.connect(webView, distServer.origin)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)
        webView.addJavascriptInterface(bridge, UgramAndroidBridge.JS_BRIDGE_NAME)
        webView.webViewClient = createWebViewClient(workspace)
        webView.webChromeClient = createWebChromeClient(workspace)

        contextWrappers[workspace] = wrapper
        webViews[workspace] = webView
        container?.let { attachWebViewToContainer(webView, it) }
        loadInitialUrl(workspace, webView)
        return webView
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureSettings(workspace: Workspace, webView: WebView) {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            @Suppress("DEPRECATION")
            databaseEnabled = true
            allowFileAccess = true
            allowContentAccess = true
            mediaPlaybackRequiresUserGesture = false
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(true)
            useWideViewPort = true
            loadWithOverviewMode = true
            builtInZoomControls = false
            displayZoomControls = false
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE

            userAgentString = when {
                workspace.desktopUserAgent -> DESKTOP_CHROME_UA
                workspace != Workspace.TELEGRAM -> sanitizeMobileUa(userAgentString)
                else -> userAgentString
            }
        }
    }

    private fun loadInitialUrl(workspace: Workspace, webView: WebView) {
        val url = when (workspace) {
            Workspace.TELEGRAM -> distServer.telegramEntryUrl
            else -> workspace.defaultUrl ?: distServer.telegramEntryUrl
        }
        Log.i(TAG, "Loading workspace=${workspace.id} url=$url")
        webView.loadUrl(url)
    }

    private fun createWebViewClient(workspace: Workspace): WebViewClient {
        return object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                if (workspace != Workspace.TELEGRAM) return null
                if (!request.method.equals("GET", ignoreCase = true)) return null
                val uri = request.url ?: return null
                val host = uri.host?.lowercase().orEmpty()
                val isLocalDist = (host == "localhost" || host == "127.0.0.1") && uri.port == distServer.port
                if (!isLocalDist) return null
                // Let Range requests (audio/video seeking) flow through LocalDistServer HTTP 206
                val hasRange = request.requestHeaders?.keys?.any { it.equals("Range", ignoreCase = true) } == true
                if (hasRange) return null
                // Let immutable JS/MJS chunks flow through LocalDistServer's HTTP/1.1 Keep-Alive
                // stack so Chromium WebView persists V8 compiled bytecode (code_cache) on disk
                // across cold starts. Intercepting .js via shouldInterceptRequest bypasses HTTP
                // disk cache and forces full V8 re-parse/compile on every launch.
                val encodedPath = uri.encodedPath.orEmpty()
                val fileName = encodedPath.substringAfterLast('/')
                val isImmutableScript = (fileName.endsWith(".js", ignoreCase = true) ||
                    fileName.endsWith(".mjs", ignoreCase = true)) &&
                    !fileName.equals("theme-hint.js", ignoreCase = true) &&
                    !fileName.equals("cold-snapshot.js", ignoreCase = true) &&
                    !fileName.startsWith("sw", ignoreCase = true)
                if (isImmutableScript) return null
                return distServer.interceptForWebView(encodedPath, uri.encodedQuery)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val uri = request.url ?: return false
                val scheme = uri.scheme?.lowercase() ?: return false

                if (scheme == "about" || scheme == "blob" || scheme == "data") {
                    return false
                }
                if (scheme != "http" && scheme != "https") {
                    hostCallbacks?.onOpenExternal(uri.toString())
                    return true
                }

                val host = uri.host?.lowercase().orEmpty()
                if (workspace == Workspace.TELEGRAM) {
                    val isLocalDist = (host == "localhost" || host == "127.0.0.1") && uri.port == distServer.port
                    if (isLocalDist) {
                        return false
                    }
                    hostCallbacks?.onOpenExternal(uri.toString())
                    return true
                }

                if (workspace.isHostAllowed(host)) {
                    return false
                }
                hostCallbacks?.onOpenExternal(uri.toString())
                return true
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                Log.i(TAG, "Page finished workspace=${workspace.id} url=$url")
                if (workspace == Workspace.TELEGRAM) {
                    view.evaluateJavascript(UgramAndroidBridge.TELEGRAM_SHIM_JS, null)
                } else {
                    view.evaluateJavascript(
                        UgramAndroidBridge.buildServiceObserverJs(workspace.id),
                        null
                    )
                    hostCallbacks?.onWorkspaceStaticPainted(workspace)
                }
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError
            ) {
                super.onReceivedError(view, request, error)
                if (request.isForMainFrame) {
                    Log.w(
                        TAG,
                        "Main frame error workspace=${workspace.id} code=${error.errorCode} desc=${error.description} url=${request.url}"
                    )
                }
            }

            override fun onRenderProcessGone(
                view: WebView,
                detail: RenderProcessGoneDetail
            ): Boolean {
                Log.e(
                    TAG,
                    "WebView renderer gone workspace=${workspace.id} didCrash=${detail.didCrash()}"
                )
                (view.parent as? ViewGroup)?.removeView(view)
                webViews.remove(workspace)
                contextWrappers.remove(workspace)
                try {
                    view.destroy()
                } catch (_: Exception) {
                }
                if (activeWorkspace == workspace) {
                    switchTo(workspace)
                }
                return true
            }
        }
    }

    private fun createWebChromeClient(workspace: Workspace): WebChromeClient {
        return object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                if (workspace == activeWorkspace) {
                    hostCallbacks?.onProgressChanged(workspace, newProgress)
                }
            }

            override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
                val level = consoleMessage.messageLevel()
                val text = "[${workspace.id}] ${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
                when (level) {
                    ConsoleMessage.MessageLevel.ERROR -> Log.e(CONSOLE_TAG, text)
                    ConsoleMessage.MessageLevel.WARNING -> Log.w(CONSOLE_TAG, text)
                    else -> Log.d(CONSOLE_TAG, text)
                }
                return true
            }

            override fun onPermissionRequest(request: PermissionRequest) {
                hostCallbacks?.onWebPermissionRequest(request) ?: request.deny()
            }

            override fun onShowFileChooser(
                webView: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                return hostCallbacks?.onShowFileChooser(filePathCallback, fileChooserParams) ?: false
            }

            override fun onCreateWindow(
                view: WebView,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean {
                val href = view.hitTestResult.extra
                if (!href.isNullOrBlank()) {
                    val parsed = Uri.parse(href)
                    val host = parsed.host?.lowercase().orEmpty()
                    if (workspace != Workspace.TELEGRAM && workspace.isHostAllowed(host)) {
                        view.loadUrl(href)
                    } else {
                        hostCallbacks?.onOpenExternal(href)
                    }
                    return false
                }

                // Fallback transport for JS window.open() popups
                val tempWebView = WebView(currentActivity ?: appContext)
                tempWebView.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        popupView: WebView,
                        request: WebResourceRequest
                    ): Boolean {
                        val targetUrl = request.url?.toString().orEmpty()
                        if (targetUrl.isNotBlank()) {
                            val host = request.url?.host?.lowercase().orEmpty()
                            if (workspace != Workspace.TELEGRAM && workspace.isHostAllowed(host)) {
                                view.loadUrl(targetUrl)
                            } else {
                                hostCallbacks?.onOpenExternal(targetUrl)
                            }
                        }
                        popupView.destroy()
                        return true
                    }
                }
                val transport = resultMsg?.obj as? WebView.WebViewTransport
                if (transport != null) {
                    transport.webView = tempWebView
                    resultMsg.sendToTarget()
                    return true
                }
                tempWebView.destroy()
                return false
            }

            override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                val fsContainer = fullscreenContainer
                if (customView != null || fsContainer == null) {
                    callback.onCustomViewHidden()
                    return
                }
                customView = view
                customViewCallback = callback
                fsContainer.addView(
                    view,
                    FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                )
                fsContainer.visibility = View.VISIBLE
                hostCallbacks?.onFullscreenToggled(true)
            }

            override fun onHideCustomView() {
                exitFullscreenIfNeeded()
            }
        }
    }

    private fun sanitizeMobileUa(rawUa: String): String {
        return rawUa
            .replace("; wv)", ")")
            .replace("Version/4.0 ", "")
    }

    companion object {
        private const val TAG = "UgramWebViewManager"
        private const val CONSOLE_TAG = "UgramWebConsole"
        private const val DESKTOP_CHROME_UA =
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    }
}
