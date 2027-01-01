package com.ugram.app

import android.content.res.AssetManager
import android.util.Log
import android.util.LruCache
import android.webkit.WebResourceResponse
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.net.BindException
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Lightweight embedded loopback HTTP/1.1 server that serves the bundled Ugram
 * web build from Android assets (`assets/www/`) on `http://localhost:<port>`.
 *
 * Matches `electron/distServer.js` semantics so ES Modules, Web Workers,
 * WebAssembly, IndexedDB, CacheStorage, and ServiceWorkers all operate inside
 * a genuine secure `localhost` origin.
 */
class LocalDistServer(
    private val assets: AssetManager,
    val mediaCache: MediaCache,
    private val assetRoot: String = "www",
    private val preferredPort: Int = DEFAULT_PORT,
    private val cacheDir: File? = null,
    private val fileHelper: AndroidFileHelper? = null
) {
    private data class ColdStartCacheEntry(
        val css: String,
        val html: String,
        val ts: Long
    )

    private val running = AtomicBoolean(false)
    private var serverSocket: ServerSocket? = null
    private var acceptThread: Thread? = null
    private var workerPool: ExecutorService? = null
    private val assetCache = object : LruCache<String, ByteArray>(ASSET_CACHE_MAX_BYTES) {
        override fun sizeOf(key: String, value: ByteArray): Int = value.size
    }
    private val coldStartCache = ConcurrentHashMap<Int, ColdStartCacheEntry>()
    private val composedIndexCache = ConcurrentHashMap<Int, ByteArray>()

    @Volatile
    var port: Int = -1
        private set

    val origin: String
        get() = "http://localhost:$port"

    val telegramEntryUrl: String
        get() = "$origin/index.html?ugramEmbedded=1"

    fun start(): Int {
        if (running.get() && port > 0) {
            return port
        }

        val loopback = InetAddress.getByName("127.0.0.1")
        val socket = try {
            ServerSocket(preferredPort, 64, loopback)
        } catch (_: BindException) {
            ServerSocket(0, 64, loopback)
        }

        socket.reuseAddress = true
        serverSocket = socket
        port = socket.localPort
        running.set(true)

        val pool = Executors.newCachedThreadPool { runnable ->
            Thread(runnable, "UgramDistWorker").apply { isDaemon = true }
        }
        workerPool = pool

        loadColdStartCachesFromDisk()
        pool.execute { prewarmEntryAssets() }

        acceptThread = Thread({
            Log.i(TAG, "LocalDistServer listening at $origin")
            while (running.get()) {
                try {
                    val client = socket.accept()
                    pool.execute { handleClient(client) }
                } catch (e: IOException) {
                    if (running.get()) {
                        Log.w(TAG, "Accept error: ${e.message}")
                    }
                }
            }
        }, "UgramDistAccept").apply {
            isDaemon = true
            start()
        }

        return port
    }

    fun stop() {
        running.set(false)
        try {
            serverSocket?.close()
        } catch (_: IOException) {
        }
        serverSocket = null
        workerPool?.shutdownNow()
        workerPool = null
        acceptThread = null
        Log.i(TAG, "LocalDistServer stopped")
    }

    fun saveColdStartCache(accountNumber: Int, css: String, shellHtml: String) {
        val acc = accountNumber.coerceIn(1, 4)
        if (css.isBlank() || shellHtml.isBlank() || css.length > MAX_COLD_CSS_BYTES || shellHtml.length > MAX_COLD_HTML_BYTES) {
            return
        }
        val entry = ColdStartCacheEntry(css = css, html = shellHtml, ts = System.currentTimeMillis())
        coldStartCache[acc] = entry
        composedIndexCache.remove(acc)
        val dir = cacheDir ?: return
        val writeTask = Runnable {
            try {
                if (!dir.exists()) dir.mkdirs()
                val tmp = File(dir, "ugram_cold_cache_acc$acc.json.tmp")
                val dest = File(dir, "ugram_cold_cache_acc$acc.json")
                val json = JSONObject().apply {
                    put("v", 2)
                    put("ts", entry.ts)
                    put("css", entry.css)
                    put("html", entry.html)
                }
                tmp.writeText(json.toString(), StandardCharsets.UTF_8)
                if (!tmp.renameTo(dest)) {
                    dest.writeText(json.toString(), StandardCharsets.UTF_8)
                    tmp.delete()
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed to persist cold cache acc=$acc: ${e.message}")
            }
        }
        workerPool?.execute(writeTask) ?: writeTask.run()
    }

    fun clearColdStartCache(accountNumber: Int) {
        val acc = accountNumber.coerceIn(1, 4)
        coldStartCache.remove(acc)
        composedIndexCache.remove(acc)
        val dir = cacheDir ?: return
        try {
            File(dir, "ugram_cold_cache_acc$acc.json").delete()
        } catch (_: Exception) {
        }
    }

    private fun loadColdStartCachesFromDisk() {
        val dir = cacheDir ?: return
        val now = System.currentTimeMillis()
        for (acc in 1..4) {
            val file = File(dir, "ugram_cold_cache_acc$acc.json")
            if (!file.isFile) continue
            try {
                val json = JSONObject(file.readText(StandardCharsets.UTF_8))
                val ts = json.optLong("ts", 0L)
                val css = json.optString("css", "")
                val html = json.optString("html", "")
                if (css.isNotBlank() && html.isNotBlank() && (now - ts) <= COLD_CACHE_MAX_AGE_MS) {
                    coldStartCache[acc] = ColdStartCacheEntry(css = css, html = html, ts = ts)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Ignoring unreadable cold cache acc=$acc: ${e.message}")
            }
        }
    }

    private fun parseAccountFromQuery(query: String?): Int {
        if (query.isNullOrBlank()) return 1
        val match = ACCOUNT_QUERY_REGEX.find(query) ?: return 1
        return match.groupValues.getOrNull(1)?.toIntOrNull()?.coerceIn(1, 4) ?: 1
    }

    private fun resolveIndexBytesWithColdCache(baseBytes: ByteArray, query: String?): ByteArray {
        val acc = parseAccountFromQuery(query)
        val entry = coldStartCache[acc] ?: return baseBytes
        if ((System.currentTimeMillis() - entry.ts) > COLD_CACHE_MAX_AGE_MS) {
            coldStartCache.remove(acc)
            composedIndexCache.remove(acc)
            return baseBytes
        }
        composedIndexCache[acc]?.let { return it }

        val baseHtml = String(baseBytes, StandardCharsets.UTF_8)
        val headCloseIdx = baseHtml.indexOf("</head>")
        val coldScriptIdx = baseHtml.indexOf("<script src=\"cold-snapshot.js")
        val insertIdx = if (coldScriptIdx >= 0) coldScriptIdx else baseHtml.indexOf("<div id=\"stories-viewer\">")
        if (headCloseIdx < 0 || insertIdx < 0) {
            return baseBytes
        }

        // Keep main stylesheets render-blocking (already RAM-prewarmed in assetCache) so the
        // real-DOM cached shell paints with 100% real styles, folders, and tgico icons on Frame 1.
        // Inject #ugram-cold-shell AFTER #page-chats (and right before cold-snapshot.js) so
        // document.getElementById always targets live DOM and cold-snapshot.js wires SSR immediately.
        val coldStyleBlock = "<style id=\"ugram-cold-style\">${entry.css}</style>"
        val isRealDom = entry.html.contains("data-ugram-real-dom=\"1\"")
        val realDomAttr = if (isRealDom) " data-ugram-real-dom=\"1\"" else ""
        val coldShellBlock = "<div id=\"ugram-cold-shell\" data-testid=\"ugram-cold-shell\" data-ugram-ssr=\"1\"$realDomAttr>${entry.html}</div>"

        val composed = buildString(baseHtml.length + coldStyleBlock.length + coldShellBlock.length + 64) {
            append(baseHtml, 0, headCloseIdx)
            append(coldStyleBlock)
            append(baseHtml, headCloseIdx, insertIdx)
            append(coldShellBlock)
            append(baseHtml, insertIdx, baseHtml.length)
        }
        val composedBytes = composed.toByteArray(StandardCharsets.UTF_8)
        composedIndexCache[acc] = composedBytes
        return composedBytes
    }

    fun interceptForWebView(rawPath: String?, query: String? = null): WebResourceResponse? {
        val decoded = try {
            URLDecoder.decode(rawPath.orEmpty().substringBefore('?').substringBefore('#'), StandardCharsets.UTF_8.name())
        } catch (_: Exception) {
            return null
        }
        val relativePath = sanitizePath(decoded) ?: return null
        val resolved = resolveAssetWithSpaFallback(relativePath) ?: return null
        val (assetPath, rawBytes) = resolved
        val isIndexEntry = assetPath.endsWith("/index.html", ignoreCase = true)
        val bytes = if (isIndexEntry) {
            resolveIndexBytesWithColdCache(rawBytes, query)
        } else {
            rawBytes
        }
        val mimeType = getMimeType(assetPath)
        val (isHtml, cacheControl) = cacheControlFor(assetPath)
        val headers = LinkedHashMap<String, String>(4).apply {
            put("Cache-Control", cacheControl)
            put("Access-Control-Allow-Origin", "*")
            put("Accept-Ranges", "bytes")
            if (isHtml) {
                put("Content-Security-Policy", DIST_CSP)
            }
        }
        val encoding = if (mimeType.contains("charset=utf-8")) "utf-8" else null
        val baseMime = mimeType.substringBefore(';').trim()
        return WebResourceResponse(
            baseMime,
            encoding,
            200,
            "OK",
            headers,
            ByteArrayInputStream(bytes)
        )
    }

    private fun resolveAssetWithSpaFallback(relativePath: String): Pair<String, ByteArray>? {
        resolveAsset(relativePath)?.let { return it }
        val nestedMatch = NESTED_ROUTE_ASSET_REGEX.matchEntire(relativePath)
        if (nestedMatch != null) {
            val stripped = nestedMatch.groupValues.getOrNull(1)
            if (!stripped.isNullOrEmpty()) {
                resolveAsset(stripped)?.let { return it }
            }
        }
        if (!relativePath.substringAfterLast('/').contains('.') && !relativePath.equals("version", ignoreCase = true)) {
            return resolveAsset("index.html")
        }
        return null
    }

    private fun cacheControlFor(assetPath: String): Pair<Boolean, String> {
        val fileName = assetPath.substringAfterLast('/')
        val isHtml = assetPath.endsWith(".html", ignoreCase = true)
        val isServiceWorker = fileName.startsWith("sw", ignoreCase = true)
        val isUnhashedBootScript = fileName.equals("theme-hint.js", ignoreCase = true) ||
            fileName.equals("cold-snapshot.js", ignoreCase = true) ||
            fileName.equals("version", ignoreCase = true) ||
            fileName.equals("version.json", ignoreCase = true)
        val cacheControl = if (isHtml || isServiceWorker || isUnhashedBootScript) {
            "no-cache"
        } else {
            "public, max-age=31536000, immutable"
        }
        return isHtml to cacheControl
    }

    private fun prewarmEntryAssets() {
        val htmlBytes = resolveAsset("index.html")?.second
        resolveAsset("theme-hint.js")
        resolveAsset("cold-snapshot.js")
        if (htmlBytes != null) {
            if (coldStartCache.containsKey(1)) {
                resolveIndexBytesWithColdCache(htmlBytes, null)
            }
            val html = String(htmlBytes, StandardCharsets.UTF_8)
            for (styleMatch in ENTRY_STYLE_REGEX.findAll(html)) {
                val stylePath = styleMatch.groupValues.getOrNull(1)?.trimStart('.', '/')
                if (!stylePath.isNullOrEmpty()) {
                    resolveAsset(stylePath)
                }
            }
            for (scriptMatch in ENTRY_SCRIPT_REGEX.findAll(html)) {
                val scriptPath = scriptMatch.groupValues.getOrNull(1)?.trimStart('.', '/')
                if (!scriptPath.isNullOrEmpty()) {
                    val scriptBytes = resolveAsset(scriptPath)?.second
                    if (scriptBytes != null) {
                        val scriptText = String(scriptBytes, StandardCharsets.UTF_8)
                        var warmed = 0
                        for (depMatch in DIRECT_JS_IMPORT_REGEX.findAll(scriptText)) {
                            if (warmed >= 16) break
                            val depPath = depMatch.groupValues.getOrNull(1)?.trimStart('.', '/')
                            if (!depPath.isNullOrEmpty()) {
                                resolveAsset(depPath)
                                warmed++
                            }
                        }
                    }
                }
            }
        }
    }

    private fun handleClient(socket: Socket) {
        socket.use { client ->
            try {
                client.tcpNoDelay = true
                client.soTimeout = KEEP_ALIVE_TIMEOUT_MS
                val input = BufferedInputStream(client.getInputStream(), 16 * 1024)
                val output = BufferedOutputStream(client.getOutputStream(), 32 * 1024)

                var served = 0
                while (running.get() && served < MAX_KEEP_ALIVE_REQUESTS) {
                    val requestLine = try {
                        readLine(input)
                    } catch (_: SocketTimeoutException) {
                        break
                    } ?: break
                    if (requestLine.isEmpty()) continue
                    served++

                    val parts = requestLine.split(' ')
                    if (parts.size < 2) {
                        writeSimpleResponse(output, 400, "Bad Request", "Bad Request")
                        return
                    }

                    val method = parts[0].uppercase(Locale.US)
                    val rawTarget = parts[1]
                    val httpVersion = parts.getOrNull(2).orEmpty()

                    var mediaToken: String? = null
                    var rangeHeader: String? = null
                    var ifNoneMatchHeader: String? = null
                    var connectionHeader = ""
                    var contentLength = -1L
                    while (true) {
                        val headerLine = readLine(input) ?: break
                        if (headerLine.isEmpty()) break
                        val colon = headerLine.indexOf(':')
                        if (colon > 0) {
                            val name = headerLine.substring(0, colon).trim()
                            if (name.equals("X-Media-Token", ignoreCase = true)) {
                                mediaToken = headerLine.substring(colon + 1).trim()
                            } else if (name.equals("Range", ignoreCase = true)) {
                                rangeHeader = headerLine.substring(colon + 1).trim()
                            } else if (name.equals("If-None-Match", ignoreCase = true)) {
                                ifNoneMatchHeader = headerLine.substring(colon + 1).trim()
                            } else if (name.equals("Connection", ignoreCase = true)) {
                                connectionHeader = headerLine.substring(colon + 1).trim().lowercase(Locale.US)
                            } else if (name.equals("Content-Length", ignoreCase = true)) {
                                contentLength = headerLine.substring(colon + 1).trim().toLongOrNull() ?: -1L
                            }
                        }
                    }

                    val keepAlive = served < MAX_KEEP_ALIVE_REQUESTS &&
                        !connectionHeader.contains("close") &&
                        (httpVersion != "HTTP/1.0" || connectionHeader.contains("keep-alive"))
                    val connValue = if (keepAlive) "keep-alive" else "close"

                    val pathOnly = rawTarget.substringBefore('?').substringBefore('#')
                    if (method == "POST" && pathOnly.startsWith("/__media/")) {
                        mediaCache.serve(pathOnly.removePrefix("/__media/"), mediaToken, contentLength, input, output)
                        output.flush()
                        return
                    }
                    if (method == "POST" && pathOnly == "/__android_file") {
                        handleAndroidFileUpload(rawTarget, input, output, contentLength, connValue)
                        if (!keepAlive) return
                        continue
                    }

                    if (method != "GET" && method != "HEAD") {
                        writeSimpleResponse(output, 405, "Method Not Allowed", "Method Not Allowed")
                        return
                    }
                    val decoded = try {
                        URLDecoder.decode(pathOnly, StandardCharsets.UTF_8.name())
                    } catch (_: Exception) {
                        writeSimpleResponse(output, 400, "Bad Request", "Invalid URL")
                        return
                    }

                    val relativePath = sanitizePath(decoded)
                    if (relativePath == null) {
                        writeSimpleResponse(output, 403, "Forbidden", "Forbidden")
                        return
                    }

                    val resolved = resolveAssetWithSpaFallback(relativePath)
                    if (resolved == null) {
                        writeSimpleResponse(output, 404, "Not Found", "Not found: $relativePath")
                        if (!keepAlive) return
                        continue
                    }

                    val (assetPath, rawBytes) = resolved
                    val queryPart = rawTarget.substringAfter('?', "").substringBefore('#')
                    val isIndexEntry = assetPath.endsWith("/index.html", ignoreCase = true)
                    val bytes = if (isIndexEntry) {
                        resolveIndexBytesWithColdCache(rawBytes, queryPart)
                    } else {
                        rawBytes
                    }
                    val mimeType = getMimeType(assetPath)
                    val (isHtml, cacheControl) = cacheControlFor(assetPath)
                    val isVolatile = cacheControl == "no-cache"
                    val etag = "\"ugram-${assetPath.hashCode()}-${bytes.size}\""

                    if (!isVolatile && rangeHeader == null && ifNoneMatchHeader == etag) {
                        val header = buildString {
                            append("HTTP/1.1 304 Not Modified\r\n")
                            append("ETag: ").append(etag).append("\r\n")
                            append("Cache-Control: ").append(cacheControl).append("\r\n")
                            append("Access-Control-Allow-Origin: *\r\n")
                            append("Connection: ").append(connValue).append("\r\n\r\n")
                        }
                        output.write(header.toByteArray(StandardCharsets.ISO_8859_1))
                        output.flush()
                        if (!keepAlive) return
                        continue
                    }

                    val range = parseRange(rangeHeader, bytes.size)
                    if (range != null) {
                        val (start, end) = range
                        val length = end - start + 1
                        val header = buildString {
                            append("HTTP/1.1 206 Partial Content\r\n")
                            append("Content-Type: ").append(mimeType).append("\r\n")
                            append("Content-Length: ").append(length).append("\r\n")
                            append("Content-Range: bytes ").append(start).append('-').append(end)
                                .append('/').append(bytes.size).append("\r\n")
                            append("Accept-Ranges: bytes\r\n")
                            append("Cache-Control: ").append(cacheControl).append("\r\n")
                            append("Access-Control-Allow-Origin: *\r\n")
                            append("Connection: ").append(connValue).append("\r\n\r\n")
                        }
                        output.write(header.toByteArray(StandardCharsets.ISO_8859_1))
                        if (method != "HEAD") {
                            output.write(bytes, start, length)
                        }
                        output.flush()
                        if (!keepAlive) return
                        continue
                    }

                    val header = buildString {
                        append("HTTP/1.1 200 OK\r\n")
                        append("Content-Type: ").append(mimeType).append("\r\n")
                        append("Content-Length: ").append(bytes.size).append("\r\n")
                        append("Accept-Ranges: bytes\r\n")
                        append("Cache-Control: ").append(cacheControl).append("\r\n")
                        append("ETag: ").append(etag).append("\r\n")
                        append("Access-Control-Allow-Origin: *\r\n")
                        if (isHtml) {
                            append("Content-Security-Policy: ").append(DIST_CSP).append("\r\n")
                        }
                        append("Connection: ").append(connValue).append("\r\n\r\n")
                    }
                    output.write(header.toByteArray(StandardCharsets.ISO_8859_1))
                    if (method != "HEAD") {
                        output.write(bytes)
                    }
                    output.flush()
                    if (!keepAlive) return
                }
            } catch (e: IOException) {
                Log.d(TAG, "Client closed/error: ${e.message}")
            }
        }
    }

    private fun resolveAsset(relativePath: String): Pair<String, ByteArray>? {
        val primary = "$assetRoot/$relativePath"
        readAssetBytes(primary)?.let { return primary to it }

        if (!relativePath.endsWith(".html", ignoreCase = true)) {
            val indexCandidate = if (relativePath.endsWith("/")) {
                "$assetRoot/${relativePath}index.html"
            } else {
                "$assetRoot/$relativePath/index.html"
            }
            readAssetBytes(indexCandidate)?.let { return indexCandidate to it }
        }
        return null
    }

    private fun readAssetBytes(assetPath: String): ByteArray? {
        assetCache.get(assetPath)?.let { return it }
        val loaded = try {
            assets.open(assetPath).use { it.readBytes() }
        } catch (_: FileNotFoundException) {
            null
        } catch (_: IOException) {
            null
        } ?: return null
        if (loaded.size <= ASSET_CACHE_MAX_ENTRY_BYTES) {
            assetCache.put(assetPath, loaded)
        }
        return loaded
    }

    private fun sanitizePath(decodedPath: String): String? {
        if (decodedPath.contains('\u0000') || decodedPath.contains('\\')) {
            return null
        }
        val trimmed = decodedPath.trimStart('/')
        if (trimmed.isEmpty()) {
            return "index.html"
        }
        val segments = trimmed.split('/')
        val cleanSegments = ArrayList<String>(segments.size)
        for (segment in segments) {
            when (segment) {
                "", "." -> continue
                ".." -> return null
                else -> cleanSegments.add(segment)
            }
        }
        return if (cleanSegments.isEmpty()) "index.html" else cleanSegments.joinToString("/")
    }

    private fun parseRange(rangeHeader: String?, totalLength: Int): Pair<Int, Int>? {
        if (rangeHeader.isNullOrBlank() || totalLength <= 0) return null
        if (!rangeHeader.startsWith("bytes=")) return null
        val spec = rangeHeader.removePrefix("bytes=").substringBefore(',').trim()
        val dash = spec.indexOf('-')
        if (dash < 0) return null
        val startStr = spec.substring(0, dash).trim()
        val endStr = spec.substring(dash + 1).trim()
        val start = startStr.toIntOrNull() ?: return null
        val end = if (endStr.isEmpty()) totalLength - 1 else (endStr.toIntOrNull() ?: return null)
        if (start < 0 || end < start || start >= totalLength) return null
        return start to minOf(end, totalLength - 1)
    }

    private fun handleAndroidFileUpload(
        rawTarget: String,
        input: BufferedInputStream,
        output: BufferedOutputStream,
        contentLength: Long,
        connValue: String
    ) {
        val helper = fileHelper
        if (helper == null) {
            writeSimpleResponse(output, 503, "Service Unavailable", "File helper unavailable")
            return
        }
        if (contentLength <= 0L || contentLength > MAX_ANDROID_UPLOAD_BYTES) {
            writeSimpleResponse(output, 400, "Bad Request", "Invalid Content-Length")
            return
        }
        val query = rawTarget.substringAfter('?', "").substringBefore('#')
        val params = parseQueryParams(query)
        val fileKey = params["key"]
        val fileName = params["name"]
        try {
            val saved = helper.saveStream(fileKey, fileName, input, contentLength)
            val json = JSONObject().apply {
                put("ok", true)
                put("fileKey", helper.sanitizeKey(fileKey))
                put("filePath", saved.absolutePath)
                put("fileName", saved.name)
                put("size", saved.length())
            }.toString().toByteArray(StandardCharsets.UTF_8)
            val header = buildString {
                append("HTTP/1.1 200 OK\r\n")
                append("Content-Type: application/json; charset=utf-8\r\n")
                append("Content-Length: ").append(json.size).append("\r\n")
                append("Cache-Control: no-store\r\n")
                append("Access-Control-Allow-Origin: *\r\n")
                append("Connection: ").append(connValue).append("\r\n\r\n")
            }
            output.write(header.toByteArray(StandardCharsets.ISO_8859_1))
            output.write(json)
            output.flush()
        } catch (e: Exception) {
            Log.e(TAG, "Android file upload failed: ${e.message}")
            writeSimpleResponse(output, 500, "Internal Server Error", e.message ?: "Upload failed")
        }
    }

    private fun parseQueryParams(query: String): Map<String, String> {
        if (query.isEmpty()) return emptyMap()
        val result = LinkedHashMap<String, String>()
        for (pair in query.split('&')) {
            if (pair.isEmpty()) continue
            val eq = pair.indexOf('=')
            val rawK = if (eq >= 0) pair.substring(0, eq) else pair
            val rawV = if (eq >= 0) pair.substring(eq + 1) else ""
            try {
                val k = URLDecoder.decode(rawK, StandardCharsets.UTF_8.name())
                val v = URLDecoder.decode(rawV, StandardCharsets.UTF_8.name())
                result[k] = v
            } catch (_: Exception) {
            }
        }
        return result
    }

    private fun writeSimpleResponse(
        output: BufferedOutputStream,
        status: Int,
        reason: String,
        body: String
    ) {
        val bodyBytes = body.toByteArray(StandardCharsets.UTF_8)
        val header = buildString {
            append("HTTP/1.1 ").append(status).append(' ').append(reason).append("\r\n")
            append("Content-Type: text/plain; charset=utf-8\r\n")
            append("Content-Length: ").append(bodyBytes.size).append("\r\n")
            append("Connection: close\r\n\r\n")
        }
        output.write(header.toByteArray(StandardCharsets.ISO_8859_1))
        output.write(bodyBytes)
        output.flush()
    }

    private fun readLine(input: BufferedInputStream): String? {
        val baos = ByteArrayOutputStream(128)
        var b = input.read()
        if (b == -1) return null
        while (b != -1) {
            if (b == '\n'.code) {
                break
            }
            if (b != '\r'.code) {
                baos.write(b)
            }
            b = input.read()
        }
        return baos.toString(StandardCharsets.ISO_8859_1.name())
    }

    companion object {
        private const val TAG = "LocalDistServer"
        const val DEFAULT_PORT = 18181

        private val DIST_CSP = listOf(
            "default-src 'self' blob: data: https: wss:",
            "script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline' blob:",
            "style-src 'self' 'unsafe-inline' blob:",
            "img-src 'self' blob: data: https:",
            "media-src 'self' blob: data: https:",
            "font-src 'self' data: blob:",
            "worker-src 'self' blob:",
            "connect-src 'self' https: wss: ws: blob: data:",
            "frame-src 'self' https: blob: data:"
        ).joinToString("; ")

        private val MIME_TYPES = mapOf(
            "css" to "text/css; charset=utf-8",
            "gif" to "image/gif",
            "html" to "text/html; charset=utf-8",
            "ico" to "image/x-icon",
            "jpeg" to "image/jpeg",
            "jpg" to "image/jpeg",
            "js" to "text/javascript; charset=utf-8",
            "json" to "application/json; charset=utf-8",
            "map" to "application/json; charset=utf-8",
            "mjs" to "text/javascript; charset=utf-8",
            "mp3" to "audio/mpeg",
            "mp4" to "video/mp4",
            "ogg" to "audio/ogg",
            "otf" to "font/otf",
            "png" to "image/png",
            "svg" to "image/svg+xml",
            "tgs" to "application/octet-stream",
            "ttf" to "font/ttf",
            "txt" to "text/plain; charset=utf-8",
            "wasm" to "application/wasm",
            "webmanifest" to "application/manifest+json; charset=utf-8",
            "webm" to "video/webm",
            "webp" to "image/webp",
            "woff" to "font/woff",
            "woff2" to "font/woff2",
            "xml" to "application/xml; charset=utf-8"
        )

        private const val ASSET_CACHE_MAX_BYTES = 20 * 1024 * 1024
        private const val ASSET_CACHE_MAX_ENTRY_BYTES = 6 * 1024 * 1024
        private const val MAX_ANDROID_UPLOAD_BYTES = 2L * 1024L * 1024L * 1024L
        private const val MAX_COLD_CSS_BYTES = 32 * 1024
        private const val MAX_COLD_HTML_BYTES = 256 * 1024
        private const val COLD_CACHE_MAX_AGE_MS = 7L * 24L * 60L * 60L * 1000L
        private const val KEEP_ALIVE_TIMEOUT_MS = 5_000
        private const val MAX_KEEP_ALIVE_REQUESTS = 64
        private val ACCOUNT_QUERY_REGEX = Regex("""(?:^|&)account=([1-4])(?:&|$)""")
        private val BODY_OPEN_REGEX = Regex("""<body\b[^>]*>""", RegexOption.IGNORE_CASE)
        private val ENTRY_SCRIPT_REGEX = Regex("""<script[^>]+src=["']([^"']+\.js)["']""")
        private val ENTRY_STYLE_REGEX = Regex("""<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+\.css)["']""")
        private val ENTRY_STYLE_TAG_REGEX = Regex("""<link\b[^>]+rel=["']stylesheet["'][^>]+href=["'][^"']+\.css["'][^>]*>""")
        private val DIRECT_JS_IMPORT_REGEX = Regex("""(?:from|import)\s*["']\.\/([^"']+\.js)["']""")
        private val NESTED_ROUTE_ASSET_REGEX = Regex(
            """^(?:chats|profiles|settings|archived|contacts|calls|search|folders|auth)/(?:[^/]+/)*?(assets/.+|[^/]+\.(?:js|mjs|css|wasm|png|jpe?g|webp|svg|ico|woff2?|ttf|json|mp3|tgs|webmanifest)|version)$""",
            RegexOption.IGNORE_CASE
        )

        fun getMimeType(path: String): String {
            val ext = path.substringAfterLast('.', "").lowercase(Locale.US)
            return MIME_TYPES[ext] ?: "application/octet-stream"
        }
    }
}
