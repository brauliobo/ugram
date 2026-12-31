package com.ugram.app

import android.content.res.AssetManager
import android.util.Log
import android.util.LruCache
import android.webkit.WebResourceResponse
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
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
    private val assetRoot: String = "www",
    private val preferredPort: Int = DEFAULT_PORT
) {
    private val running = AtomicBoolean(false)
    private var serverSocket: ServerSocket? = null
    private var acceptThread: Thread? = null
    private var workerPool: ExecutorService? = null
    private val assetCache = object : LruCache<String, ByteArray>(ASSET_CACHE_MAX_BYTES) {
        override fun sizeOf(key: String, value: ByteArray): Int = value.size
    }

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

    fun interceptForWebView(rawPath: String?): WebResourceResponse? {
        val decoded = try {
            URLDecoder.decode(rawPath.orEmpty().substringBefore('?').substringBefore('#'), StandardCharsets.UTF_8.name())
        } catch (_: Exception) {
            return null
        }
        val relativePath = sanitizePath(decoded) ?: return null
        val resolved = resolveAsset(relativePath) ?: return null
        val (assetPath, bytes) = resolved
        val mimeType = getMimeType(assetPath)
        val fileName = assetPath.substringAfterLast('/')
        val isHtml = assetPath.endsWith(".html", ignoreCase = true)
        val isServiceWorker = fileName.startsWith("sw", ignoreCase = true)
        val cacheControl = if (isHtml || isServiceWorker) {
            "no-cache"
        } else {
            "public, max-age=31536000, immutable"
        }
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

    private fun prewarmEntryAssets() {
        val htmlBytes = resolveAsset("index.html")?.second
        resolveAsset("theme-hint.js")
        resolveAsset("cold-snapshot.js")
        if (htmlBytes != null) {
            val html = String(htmlBytes, StandardCharsets.UTF_8)
            for (scriptMatch in ENTRY_SCRIPT_REGEX.findAll(html)) {
                val scriptPath = scriptMatch.groupValues.getOrNull(1)?.trimStart('.', '/')
                if (!scriptPath.isNullOrEmpty()) {
                    resolveAsset(scriptPath)
                }
            }
            for (styleMatch in ENTRY_STYLE_REGEX.findAll(html)) {
                val stylePath = styleMatch.groupValues.getOrNull(1)?.trimStart('.', '/')
                if (!stylePath.isNullOrEmpty()) {
                    resolveAsset(stylePath)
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

                    var rangeHeader: String? = null
                    var ifNoneMatchHeader: String? = null
                    var connectionHeader = ""
                    while (true) {
                        val headerLine = readLine(input) ?: break
                        if (headerLine.isEmpty()) break
                        val colon = headerLine.indexOf(':')
                        if (colon > 0) {
                            val name = headerLine.substring(0, colon).trim()
                            if (name.equals("Range", ignoreCase = true)) {
                                rangeHeader = headerLine.substring(colon + 1).trim()
                            } else if (name.equals("If-None-Match", ignoreCase = true)) {
                                ifNoneMatchHeader = headerLine.substring(colon + 1).trim()
                            } else if (name.equals("Connection", ignoreCase = true)) {
                                connectionHeader = headerLine.substring(colon + 1).trim().lowercase(Locale.US)
                            }
                        }
                    }

                    val keepAlive = served < MAX_KEEP_ALIVE_REQUESTS &&
                        !connectionHeader.contains("close") &&
                        (httpVersion != "HTTP/1.0" || connectionHeader.contains("keep-alive"))
                    val connValue = if (keepAlive) "keep-alive" else "close"

                    if (method != "GET" && method != "HEAD") {
                        writeSimpleResponse(output, 405, "Method Not Allowed", "Method Not Allowed")
                        return
                    }

                    val pathOnly = rawTarget.substringBefore('?').substringBefore('#')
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

                    val resolved = resolveAsset(relativePath)
                    if (resolved == null) {
                        writeSimpleResponse(output, 404, "Not Found", "Not found: $relativePath")
                        if (!keepAlive) return
                        continue
                    }

                    val (assetPath, bytes) = resolved
                    val mimeType = getMimeType(assetPath)
                    val fileName = assetPath.substringAfterLast('/')
                    val isHtml = assetPath.endsWith(".html", ignoreCase = true)
                    val isServiceWorker = fileName.startsWith("sw", ignoreCase = true)
                    val cacheControl = if (isHtml || isServiceWorker) {
                        "no-cache"
                    } else {
                        "public, max-age=31536000, immutable"
                    }
                    val etag = "\"ugram-${assetPath.hashCode()}-${bytes.size}\""

                    if (!isHtml && !isServiceWorker && rangeHeader == null && ifNoneMatchHeader == etag) {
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

        private const val ASSET_CACHE_MAX_BYTES = 16 * 1024 * 1024
        private const val ASSET_CACHE_MAX_ENTRY_BYTES = 4 * 1024 * 1024
        private const val KEEP_ALIVE_TIMEOUT_MS = 5_000
        private const val MAX_KEEP_ALIVE_REQUESTS = 64
        private val ENTRY_SCRIPT_REGEX = Regex("""<script[^>]+src=["']([^"']+\.js)["']""")
        private val ENTRY_STYLE_REGEX = Regex("""<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+\.css)["']""")

        fun getMimeType(path: String): String {
            val ext = path.substringAfterLast('.', "").lowercase(Locale.US)
            return MIME_TYPES[ext] ?: "application/octet-stream"
        }
    }
}
