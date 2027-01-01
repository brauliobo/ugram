package com.ugram.app

import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.webkit.WebView
import androidx.webkit.WebViewCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.DataInputStream
import java.io.EOFException
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.nio.file.FileAlreadyExistsException
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.attribute.BasicFileAttributes
import java.util.UUID

class MediaCache(private val context: Context) {
    private val folder = context.externalMediaDirs.firstOrNull()?.resolve("Ugram")
    private val index = context.getSharedPreferences("managed_media", Context.MODE_PRIVATE)
    private val token = UUID.randomUUID().toString()
    private val fileId = Regex("[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}")
    private val mediaName = Regex("""\d+/[A-Za-z]+/[^. /\\\p{Cc}][^/\\\p{Cc}]*""")

    fun connect(view: WebView, origin: String) {
        WebViewCompat.addWebMessageListener(view, "__ugramMediaCache", setOf(origin)) { _, _, _, main, reply ->
            if (main) reply.postMessage(JSONObject().put("path", folder?.path).put("token", token).toString())
        }
    }

    private fun resolve(relative: String): File? {
        val root = folder ?: return null
        if (!mediaName.matches(relative)) return null
        val file = root.resolve(relative)
        return file.takeIf { it.canonicalFile == it }
    }

    private fun identity(file: File): String {
        val stat = Files.readAttributes(file.toPath(), BasicFileAttributes::class.java, LinkOption.NOFOLLOW_LINKS)
        return "${stat.fileKey()}:${stat.lastModifiedTime()}:${stat.size()}"
    }

    private fun owned(record: JSONObject): File? {
        val file = resolve(record.getString("path")) ?: return null
        return file.takeIf { it.isFile && identity(it) == record.getString("stamp") }
    }

    private fun scan(file: File) {
        MediaScannerConnection.scanFile(context, arrayOf(file.path), null, null)
    }

    private fun save(file: File, length: Long, input: InputStream) {
        val parent = requireNotNull(file.parentFile)
        parent.mkdirs()
        val temp = File.createTempFile(".media", ".part", parent)
        try {
            val buffer = ByteArray(65536)
            var remaining = length
            temp.outputStream().use {
                while (remaining > 0) {
                    val count = input.read(buffer, 0, minOf(remaining, buffer.size.toLong()).toInt())
                    if (count < 0) throw EOFException()
                    it.write(buffer, 0, count)
                    remaining -= count
                }
            }
            Files.move(temp.toPath(), file.toPath())
        } finally {
            Files.deleteIfExists(temp.toPath())
        }
    }

    fun serve(path: String, key: String?, length: Long, input: InputStream, output: OutputStream) {
        fun respond(status: String, size: Long = 0) {
            val header = "HTTP/1.1 $status\r\nCache-Control: no-store\r\nContent-Length: $size\r\nConnection: close\r\n\r\n"
            output.write(header.toByteArray())
        }
        fun json(value: String) {
            val bytes = value.toByteArray()
            respond("200 OK", bytes.size.toLong())
            output.write(bytes)
        }
        if (token != key) return respond("403 Forbidden")
        val arg = Uri.decode(path.substringAfter('/'))
        when (val action = path.substringBefore('/')) {
            "legacy" -> {
                val data = ByteArray(length.toInt())
                DataInputStream(input).readFully(data)
                val old = context.cacheDir.resolve("media_cache")
                if (old.isDirectory && old.canonicalFile == old) {
                    val ids = JSONArray(String(data))
                    for (i in 0 until ids.length()) {
                        val id = ids.getString(i)
                        if (fileId.matches(id)) old.resolve(id).delete()
                    }
                    old.delete()
                }
                respond("200 OK")
            }
            "list" -> {
                val files = JSONArray()
                val editor = index.edit()
                for ((id, value) in index.all) {
                    val record = JSONObject(value as String)
                    if (owned(record) == null) editor.remove(id)
                    else files.put(JSONObject().put("id", id).put("path", record.getString("path")))
                }
                editor.apply()
                json(files.toString())
            }
            "write" -> {
                if (length <= 0) return respond("411 Length Required")
                val file = resolve(arg) ?: return respond("400 Bad Request")
                try {
                    save(file, length, input)
                } catch (_: FileAlreadyExistsException) {
                    return respond("409 Conflict")
                }
                val id = UUID.randomUUID().toString()
                val record = JSONObject().put("path", arg).put("stamp", identity(file))
                index.edit().putString(id, record.toString()).apply()
                scan(file)
                json(JSONObject.quote(id))
            }
            "read", "delete" -> {
                if (!fileId.matches(arg)) return respond("400 Bad Request")
                val file = index.getString(arg, null)?.let { owned(JSONObject(it)) }
                if (action == "delete") {
                    if (file != null) {
                        if (!file.delete() && file.exists()) return respond("500 Delete Failed")
                        scan(file)
                    }
                    index.edit().remove(arg).apply()
                    return respond("200 OK")
                }
                if (file == null) return respond("404 Not Found")
                file.inputStream().use {
                    respond("200 OK", file.length())
                    it.copyTo(output)
                }
            }
            else -> respond("400 Bad Request")
        }
    }
}
