package com.ugram.app

import android.webkit.WebView
import androidx.webkit.WebViewCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.util.UUID

class MediaCache(cacheDir: File) {
    private val folder = File(cacheDir, "media_cache")
    private val token = UUID.randomUUID().toString()
    private val fileId = Regex("[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}")

    fun connect(view: WebView, origin: String) {
        WebViewCompat.addWebMessageListener(view, "__ugramMediaCache", setOf(origin)) { _, _, _, main, reply ->
            if (main) reply.postMessage(JSONObject().put("path", folder.path).put("token", token).toString())
        }
    }

    fun serve(path: String, key: String?, length: Long, input: InputStream, output: OutputStream) {
        fun respond(status: String, size: Long = 0) {
            val header = "HTTP/1.1 $status\r\nCache-Control: no-store\r\nContent-Length: $size\r\nConnection: close\r\n\r\n"
            output.write(header.toByteArray())
        }
        if (token != key) return respond("403 Forbidden")
        val action = path.substringBefore('/')
        val id = path.substringAfter('/')
        if (action == "list") {
            val bytes = JSONArray(folder.list().orEmpty().filter(fileId::matches)).toString().toByteArray()
            respond("200 OK", bytes.size.toLong())
            output.write(bytes)
            return
        }
        if (!fileId.matches(id)) return respond("400 Bad Request")
        val file = File(folder, id)
        when (action) {
            "read" -> {
                if (!file.isFile) return respond("404 Not Found")
                file.inputStream().use {
                    respond("200 OK", file.length())
                    it.copyTo(output)
                }
            }
            "write" -> {
                if (length < 0) return respond("411 Length Required")
                folder.mkdirs()
                val buffer = ByteArray(65536)
                var remaining = length
                file.outputStream().use {
                    while (remaining > 0) {
                        val count = input.read(buffer, 0, minOf(remaining, buffer.size.toLong()).toInt())
                        if (count < 0) throw java.io.EOFException()
                        it.write(buffer, 0, count)
                        remaining -= count
                    }
                }
                respond("200 OK")
            }
            "delete" -> {
                if (!file.delete() && file.exists()) return respond("500 Delete Failed")
                respond("200 OK")
            }
            else -> respond("400 Bad Request")
        }
    }
}
