package com.ugram.app

import android.Manifest
import android.app.PictureInPictureParams
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.util.Rational
import android.view.View
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : AppCompatActivity(),
    UgramAndroidBridge.Callbacks,
    WorkspaceWebViewManager.HostCallbacks {

    private lateinit var rootContainer: LinearLayout
    private lateinit var workspaceBar: LinearLayout
    private lateinit var barDivider: View
    private lateinit var progressBar: ProgressBar
    private lateinit var workspaceContainer: FrameLayout
    private lateinit var fullscreenContainer: FrameLayout
    private lateinit var coldSplashOverlay: FrameLayout
    private var splashDismissed: Boolean = false
    private val splashFailsafeRunnable = Runnable { dismissColdSplash() }

    private lateinit var tabViews: Map<Workspace, TextView>
    private lateinit var btnBack: ImageButton
    private lateinit var btnReload: ImageButton
    private lateinit var btnBridge: ImageButton

    private lateinit var distServer: LocalDistServer
    private lateinit var store: AutomationStore
    private lateinit var bridge: UgramAndroidBridge
    private lateinit var webViewManager: WorkspaceWebViewManager

    private val unreadCounts = mutableMapOf<Workspace, Int>()
    private var isVideoPlaying: Boolean = false

    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingPermissionRequest: PermissionRequest? = null

    private val filePickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = pendingFileCallback
        pendingFileCallback = null
        if (callback == null) return@registerForActivityResult

        val data = result.data
        val uris = mutableListOf<Uri>()
        if (result.resultCode == RESULT_OK && data != null) {
            val clipData = data.clipData
            if (clipData != null && clipData.itemCount > 0) {
                for (i in 0 until clipData.itemCount) {
                    clipData.getItemAt(i)?.uri?.let { uris.add(it) }
                }
            } else {
                data.data?.let { uris.add(it) }
            }
        }
        callback.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
    }

    private val runtimePermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val req = pendingPermissionRequest
        pendingPermissionRequest = null
        if (req == null) return@registerForActivityResult

        val grantedResources = mutableListOf<String>()
        for (resource in req.resources) {
            when (resource) {
                PermissionRequest.RESOURCE_VIDEO_CAPTURE -> {
                    if (results[Manifest.permission.CAMERA] == true ||
                        hasPermission(Manifest.permission.CAMERA)
                    ) {
                        grantedResources.add(resource)
                    }
                }
                PermissionRequest.RESOURCE_AUDIO_CAPTURE -> {
                    if (results[Manifest.permission.RECORD_AUDIO] == true ||
                        hasPermission(Manifest.permission.RECORD_AUDIO)
                    ) {
                        grantedResources.add(resource)
                    }
                }
                else -> grantedResources.add(resource)
            }
        }
        if (grantedResources.isNotEmpty()) {
            req.grant(grantedResources.toTypedArray())
        } else {
            req.deny()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (!isTaskRoot &&
            intent?.hasCategory(Intent.CATEGORY_LAUNCHER) == true &&
            intent?.action == Intent.ACTION_MAIN
        ) {
            finish()
            return
        }
        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContentView(R.layout.activity_main)

        bindViews()
        applyWindowInsets()

        val ugramApp = application as UgramApplication
        distServer = ugramApp.distServer
        store = ugramApp.store
        bridge = ugramApp.bridge
        webViewManager = ugramApp.webViewManager

        bridge.attachCallbacks(this)
        webViewManager.attachHost(
            activity = this,
            workspaceContainer = workspaceContainer,
            fsContainer = fullscreenContainer,
            callbacks = this
        )

        setupToolbarActions()
        setupBackNavigation()

        if (webViewManager.hasInitialPaintCompleted) {
            splashDismissed = true
            coldSplashOverlay.visibility = View.GONE
        } else {
            coldSplashOverlay.visibility = View.VISIBLE
            coldSplashOverlay.alpha = 1f
            coldSplashOverlay.postDelayed(splashFailsafeRunnable, SPLASH_FAILSAFE_MS)
        }

        webViewManager.switchTo(store.getLastWorkspace())
        handleIncomingIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    override fun onPause() {
        super.onPause()
        webViewManager.onPause()
    }

    override fun onResume() {
        super.onResume()
        webViewManager.onResume()
    }

    override fun onDestroy() {
        pendingFileCallback?.onReceiveValue(null)
        pendingFileCallback = null
        pendingPermissionRequest?.deny()
        pendingPermissionRequest = null
        if (::coldSplashOverlay.isInitialized) {
            coldSplashOverlay.removeCallbacks(splashFailsafeRunnable)
            coldSplashOverlay.animate().cancel()
        }
        if (::bridge.isInitialized) {
            bridge.attachCallbacks(null)
        }
        if (::webViewManager.isInitialized) {
            webViewManager.detachHost(this)
        }
        super.onDestroy()
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (isVideoPlaying && !isInPictureInPictureMode) {
            onEnterPipMode()
        }
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        val barVis = if (isInPictureInPictureMode) View.GONE else View.VISIBLE
        workspaceBar.visibility = barVis
        barDivider.visibility = barVis
    }

    private fun bindViews() {
        rootContainer = findViewById(R.id.rootContainer)
        workspaceBar = findViewById(R.id.workspaceBar)
        barDivider = findViewById(R.id.barDivider)
        progressBar = findViewById(R.id.progressBar)
        workspaceContainer = findViewById(R.id.workspaceContainer)
        fullscreenContainer = findViewById(R.id.fullscreenContainer)
        coldSplashOverlay = findViewById(R.id.coldSplashOverlay)

        tabViews = mapOf(
            Workspace.TELEGRAM to findViewById(R.id.tabTelegram),
            Workspace.X to findViewById(R.id.tabX),
            Workspace.WHATSAPP to findViewById(R.id.tabWhatsApp),
            Workspace.REDDIT to findViewById(R.id.tabReddit)
        )
        btnBack = findViewById(R.id.btnBack)
        btnReload = findViewById(R.id.btnReload)
        btnBridge = findViewById(R.id.btnBridge)
    }

    private fun applyWindowInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val bottom = maxOf(bars.bottom, ime.bottom)
            view.setPadding(bars.left, bars.top, bars.right, bottom)
            insets
        }
    }

    private fun setupToolbarActions() {
        for ((workspace, tab) in tabViews) {
            tab.setOnClickListener {
                webViewManager.switchTo(workspace)
            }
        }
        btnBack.setOnClickListener {
            if (!webViewManager.goBackInActive() && webViewManager.activeWorkspace != Workspace.TELEGRAM) {
                webViewManager.switchTo(Workspace.TELEGRAM)
            }
        }
        btnReload.setOnClickListener {
            webViewManager.reloadActive()
        }
        btnBridge.setOnClickListener {
            openBridgeDialog()
        }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webViewManager.goBackInActive()) {
                    return
                }
                if (webViewManager.activeWorkspace != Workspace.TELEGRAM) {
                    webViewManager.switchTo(Workspace.TELEGRAM)
                    return
                }
                moveTaskToBack(true)
            }
        })
    }

    private fun openBridgeDialog() {
        webViewManager.toggleAutomationsDrawer()
    }

    private fun handleIncomingIntent(intent: Intent?) {
        if (intent == null) return
        if (intent.action == Intent.ACTION_VIEW) {
            val dataUri = intent.dataString.orEmpty()
            if (dataUri.startsWith("tg://", ignoreCase = true) ||
                dataUri.startsWith("https://t.me/", ignoreCase = true) ||
                dataUri.startsWith("https://telegram.me/", ignoreCase = true)
            ) {
                webViewManager.openDeepLink(dataUri)
            }
            return
        }
        if (intent.action != Intent.ACTION_SEND && intent.action != Intent.ACTION_SEND_MULTIPLE) return
        val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT).orEmpty()
        val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT).orEmpty()
        val streamUri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(Intent.EXTRA_STREAM)
        }

        if (sharedText.isBlank() && subject.isBlank() && streamUri == null) return

        val url = extractFirstUrl(sharedText)
        val item = ShareBridgeItem(
            id = "android-intent-${System.currentTimeMillis()}",
            source = "android",
            target = Workspace.TELEGRAM.id,
            title = subject,
            text = sharedText.ifBlank { streamUri?.toString().orEmpty() },
            url = url
        )
        store.addBridgeItem(item)
        webViewManager.deliverShare(Workspace.TELEGRAM, item, switchToTarget = true)
        Toast.makeText(this, "Shared into Ugram", Toast.LENGTH_SHORT).show()
    }

    private fun extractFirstUrl(text: String): String {
        val match = Regex("""https?://\S+""").find(text)
        return match?.value.orEmpty()
    }

    private fun updateTabStyles(active: Workspace) {
        val activeColor = ContextCompat.getColor(this, R.color.ugram_text_primary)
        val inactiveColor = ContextCompat.getColor(this, R.color.ugram_text_secondary)
        for ((workspace, tab) in tabViews) {
            val isActive = workspace == active
            tab.setBackgroundResource(if (isActive) R.drawable.bg_tab_active else R.drawable.bg_tab_inactive)
            tab.setTextColor(if (isActive) activeColor else inactiveColor)
            val count = unreadCounts[workspace] ?: 0
            tab.text = if (count > 0) "${workspace.label} ($count)" else workspace.label
        }
    }

    private fun hasPermission(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED
    }

    // --- WorkspaceWebViewManager.HostCallbacks ---

    override fun onProgressChanged(workspace: Workspace, progress: Int) {
        if (workspace != webViewManager.activeWorkspace) return
        if (workspace != Workspace.TELEGRAM && progress in 1..99) {
            progressBar.visibility = View.VISIBLE
            progressBar.progress = progress
        } else {
            progressBar.visibility = View.GONE
        }
    }

    override fun onOpenExternal(url: String) {
        try {
            val uri = Uri.parse(url)
            val scheme = uri.scheme?.lowercase()
            if (scheme !in setOf("http", "https", "mailto", "tel", "tg")) {
                Log.w(TAG, "Blocked unsupported external scheme: $scheme")
                return
            }
            val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
        } catch (e: Exception) {
            Log.w(TAG, "Could not open external URL $url: ${e.message}")
            Toast.makeText(this, "No app available to open link", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onShowFileChooser(
        callback: ValueCallback<Array<Uri>>,
        params: WebChromeClient.FileChooserParams
    ): Boolean {
        pendingFileCallback?.onReceiveValue(null)
        pendingFileCallback = callback

        return try {
            val mimeTypes = params.acceptTypes?.filter { it.isNotBlank() }.orEmpty()
            val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = if (mimeTypes.size == 1 && mimeTypes[0].contains("/")) mimeTypes[0] else "*/*"
                if (mimeTypes.size > 1) {
                    putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes.toTypedArray())
                }
                putExtra(
                    Intent.EXTRA_ALLOW_MULTIPLE,
                    params.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE
                )
            }
            filePickerLauncher.launch(Intent.createChooser(intent, "Attach to Ugram"))
            true
        } catch (e: Exception) {
            pendingFileCallback = null
            Log.w(TAG, "File chooser launch failed: ${e.message}")
            false
        }
    }

    override fun onWebPermissionRequest(request: PermissionRequest) {
        val neededAndroidPerms = mutableListOf<String>()
        for (resource in request.resources) {
            when (resource) {
                PermissionRequest.RESOURCE_VIDEO_CAPTURE -> {
                    if (!hasPermission(Manifest.permission.CAMERA)) {
                        neededAndroidPerms.add(Manifest.permission.CAMERA)
                    }
                }
                PermissionRequest.RESOURCE_AUDIO_CAPTURE -> {
                    if (!hasPermission(Manifest.permission.RECORD_AUDIO)) {
                        neededAndroidPerms.add(Manifest.permission.RECORD_AUDIO)
                    }
                }
            }
        }
        if (neededAndroidPerms.isEmpty()) {
            request.grant(request.resources)
        } else {
            pendingPermissionRequest?.deny()
            pendingPermissionRequest = request
            runtimePermissionLauncher.launch(neededAndroidPerms.toTypedArray())
        }
    }

    override fun onFullscreenToggled(fullscreen: Boolean) {
        val vis = if (fullscreen) View.GONE else View.VISIBLE
        workspaceBar.visibility = vis
        barDivider.visibility = vis
        workspaceContainer.visibility = vis
    }

    override fun onActiveWorkspaceChanged(workspace: Workspace) {
        updateTabStyles(workspace)
    }

    override fun onWorkspaceStaticPainted(workspace: Workspace) {
        if (workspace == webViewManager.activeWorkspace) {
            dismissColdSplash()
        }
    }

    override fun onColdStaticPainted() {
        dismissColdSplash()
    }

    private fun dismissColdSplash() {
        if (splashDismissed) return
        splashDismissed = true
        webViewManager.markInitialPaintCompleted()
        if (!::coldSplashOverlay.isInitialized) return
        coldSplashOverlay.removeCallbacks(splashFailsafeRunnable)
        if (coldSplashOverlay.visibility != View.VISIBLE) return
        coldSplashOverlay.animate()
            .alpha(0f)
            .setDuration(SPLASH_FADE_MS)
            .withEndAction {
                coldSplashOverlay.visibility = View.GONE
                coldSplashOverlay.alpha = 1f
            }
            .start()
    }

    // --- UgramAndroidBridge.Callbacks ---

    override fun onShareToSystem(title: String, text: String, url: String) {
        val body = listOf(title, text, url)
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .distinct()
            .joinToString("\n")
        if (body.isEmpty()) return

        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            if (title.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, title)
            putExtra(Intent.EXTRA_TEXT, body)
        }
        startActivity(Intent.createChooser(shareIntent, "Share from Ugram"))
    }

    override fun onDeliverShareToWorkspace(
        workspace: Workspace,
        item: ShareBridgeItem,
        switchToTarget: Boolean
    ) {
        webViewManager.deliverShare(workspace, item, switchToTarget)
    }

    override fun onEnterPipMode() {
        if (!packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) {
            Toast.makeText(this, "Picture-in-Picture not supported", Toast.LENGTH_SHORT).show()
            return
        }
        try {
            val params = PictureInPictureParams.Builder()
                .setAspectRatio(Rational(16, 9))
                .build()
            enterPictureInPictureMode(params)
        } catch (e: Exception) {
            Log.w(TAG, "Failed to enter PiP mode: ${e.message}")
        }
    }

    override fun onVideoPlayingChanged(playing: Boolean) {
        isVideoPlaying = playing
        if (playing) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    override fun onSetContentProtection(enabled: Boolean) {
        if (enabled) {
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
    }

    override fun onUnreadBadgeUpdated(workspace: Workspace, count: Int) {
        unreadCounts[workspace] = count
        updateTabStyles(webViewManager.activeWorkspace)
    }

    override fun runOnMain(block: () -> Unit) {
        runOnUiThread(block)
    }

    companion object {
        private const val TAG = "UgramMainActivity"
        private const val SPLASH_FADE_MS = 140L
        private const val SPLASH_FAILSAFE_MS = 2_500L
    }
}
