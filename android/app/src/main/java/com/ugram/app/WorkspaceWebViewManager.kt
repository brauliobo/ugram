package com.ugram.app

import android.annotation.SuppressLint
import android.content.Context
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
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject
import java.util.EnumMap

/**
 * Manages persistent, kept-alive native Android WebViews for all four Ugram
 * workspaces (Telegram, X, WhatsApp, Reddit). Switching workspaces toggles
 * `View.VISIBLE` / `View.GONE` without ever destroying or reloading live sessions.
 */
class WorkspaceWebViewManager(
    private val context: Context,
    private val container: FrameLayout,
    private val fullscreenContainer: FrameLayout,
    private val distServer: LocalDistServer,
    private val bridge: UgramAndroidBridge,
    private val hostCallbacks: HostCallbacks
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
    }

    private val webViews = EnumMap<Workspace, WebView>(Workspace::class.java)
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null

    var activeWorkspace: Workspace = Workspace.TELEGRAM
        private set

    init {
        val isDebuggable = (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (isDebuggable) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        CookieManager.getInstance().setAcceptCookie(true)
    }

    fun switchTo(workspace: Workspace) {
        val targetView = getOrCreateWebView(workspace)
        activeWorkspace = workspace

        for ((ws, view) in webViews) {
            val shouldShow = ws == workspace
            view.visibility = if (shouldShow) View.VISIBLE else View.GONE
            if (shouldShow) {
                view.requestFocus()
            }
        }

        hostCallbacks.onActiveWorkspaceChanged(workspace)
        targetView.progress.let { hostCallbacks.onProgressChanged(workspace, it) }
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
        fullscreenContainer.removeView(view)
        fullscreenContainer.visibility = View.GONE
        customView = null
        customViewCallback?.onCustomViewHidden()
        customViewCallback = null
        hostCallbacks.onFullscreenToggled(false)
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
                container.removeView(webView)
                webView.stopLoading()
                webView.removeJavascriptInterface(UgramAndroidBridge.JS_BRIDGE_NAME)
                webView.destroy()
            } catch (_: Exception) {
            }
        }
        webViews.clear()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun getOrCreateWebView(workspace: Workspace): WebView {
        webViews[workspace]?.let { return it }

        val webView = WebView(context).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            visibility = View.GONE
            setBackgroundColor(0xFF0F1115.toInt())
            overScrollMode = View.OVER_SCROLL_NEVER
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            }
        }

        configureSettings(workspace, webView)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)
        webView.addJavascriptInterface(bridge, UgramAndroidBridge.JS_BRIDGE_NAME)
        webView.webViewClient = createWebViewClient(workspace)
        webView.webChromeClient = createWebChromeClient(workspace)

        container.addView(webView)
        webViews[workspace] = webView
        loadInitialUrl(workspace, webView)
        return webView
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureSettings(workspace: Workspace, webView: WebView) {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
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
                    hostCallbacks.onOpenExternal(uri.toString())
                    return true
                }

                val host = uri.host?.lowercase().orEmpty()
                if (workspace == Workspace.TELEGRAM) {
                    val isLocalDist = (host == "localhost" || host == "127.0.0.1") && uri.port == distServer.port
                    if (isLocalDist) {
                        return false
                    }
                    hostCallbacks.onOpenExternal(uri.toString())
                    return true
                }

                if (workspace.isHostAllowed(host)) {
                    return false
                }
                hostCallbacks.onOpenExternal(uri.toString())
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
                container.removeView(view)
                webViews.remove(workspace)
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
                    hostCallbacks.onProgressChanged(workspace, newProgress)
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
                hostCallbacks.onWebPermissionRequest(request)
            }

            override fun onShowFileChooser(
                webView: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                return hostCallbacks.onShowFileChooser(filePathCallback, fileChooserParams)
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
                        hostCallbacks.onOpenExternal(href)
                    }
                    return false
                }

                // Fallback transport for JS window.open() popups
                val tempWebView = WebView(context)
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
                                hostCallbacks.onOpenExternal(targetUrl)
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
                if (customView != null) {
                    callback.onCustomViewHidden()
                    return
                }
                customView = view
                customViewCallback = callback
                fullscreenContainer.addView(
                    view,
                    FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                )
                fullscreenContainer.visibility = View.VISIBLE
                hostCallbacks.onFullscreenToggled(true)
            }

            override fun onHideCustomView() {
                exitFullscreenIfNeeded()
            }
        }
    }

    companion object {
        private const val TAG = "WorkspaceWebViewMgr"
        private const val CONSOLE_TAG = "UgramWebView"

        // Desktop Chrome User-Agent so WhatsApp Web serves its full web client
        private const val DESKTOP_CHROME_UA =
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

        private fun sanitizeMobileUa(rawUa: String): String {
            return rawUa
                .replace("; wv", "")
                .replace("Version/4.0 ", "")
        }
    }
}
