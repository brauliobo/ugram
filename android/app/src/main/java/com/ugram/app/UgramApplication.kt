package com.ugram.app

import android.app.Application
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewStartUpConfig
import java.util.concurrent.Executors

/**
 * Application-scoped host for Ugram Android.
 *
 * Pre-warms the Chromium WebView engine asynchronously via `WebViewCompat.startUpWebView`,
 * boots `LocalDistServer` with in-memory asset caching early, and pre-creates a single
 * `MutableContextWrapper`-backed WebView for the user's last selected workspace so
 * cold opens and Activity recreations are fast and flash-free.
 */
class UgramApplication : Application() {
    lateinit var fileHelper: AndroidFileHelper
        private set
    lateinit var distServer: LocalDistServer
        private set
    lateinit var store: AutomationStore
        private set
    lateinit var bridge: UgramAndroidBridge
        private set
    lateinit var webViewManager: WorkspaceWebViewManager
        private set

    private val mainHandler = Handler(Looper.getMainLooper())
    private val startupExecutor = Executors.newSingleThreadExecutor { runnable ->
        Thread(runnable, "UgramWebViewStartup").apply { isDaemon = true }
    }

    override fun onCreate() {
        super.onCreate()

        fileHelper = AndroidFileHelper(applicationContext)
        distServer = LocalDistServer(assets, MediaCache(cacheDir), cacheDir = filesDir, fileHelper = fileHelper)
        val boundPort = distServer.start()
        Log.i(TAG, "UgramApplication started LocalDistServer on port $boundPort")

        store = AutomationStore(this)
        bridge = UgramAndroidBridge(applicationContext, store, distServer, fileHelper, null)
        webViewManager = WorkspaceWebViewManager(
            appContext = applicationContext,
            distServer = distServer,
            store = store,
            bridge = bridge
        )

        val initialWorkspace = store.getLastWorkspace()
        try {
            val config = WebViewStartUpConfig.Builder(startupExecutor).build()
            WebViewCompat.startUpWebView(this, config) { result ->
                Log.i(
                    TAG,
                    "Async WebView startup complete in ${result.totalTimeInUiThreadMillis}ms (UI)"
                )
                mainHandler.post {
                    webViewManager.prewarmWorkspace(initialWorkspace)
                }
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Async WebView startup unavailable, falling back to idle prewarm: ${t.message}")
            Looper.myQueue().addIdleHandler {
                webViewManager.prewarmWorkspace(initialWorkspace)
                false
            }
        }
    }

    override fun onTerminate() {
        webViewManager.destroyAll()
        distServer.stop()
        startupExecutor.shutdownNow()
        super.onTerminate()
    }

    companion object {
        private const val TAG = "UgramApplication"
    }
}
