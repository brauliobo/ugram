package com.ugram.app

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.Settings
import android.util.Log
import android.webkit.MimeTypeMap
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.util.Locale

/**
 * Manages persistent downloaded files for Ugram Android and bridges them to
 * Android's system `ACTION_VIEW` (including `.apk` Package Installer) and
 * `ACTION_SEND` / `ACTION_SEND_MULTIPLE` share sheets via `FileProvider`.
 */
class AndroidFileHelper(private val appContext: Context) {
    private val baseDir: File
        get() {
            val ext = appContext.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
            val root = if (ext != null) File(ext, "Ugram") else File(appContext.filesDir, "ugram_files")
            if (!root.exists()) {
                root.mkdirs()
            }
            return root
        }

    fun sanitizeKey(raw: String?): String {
        val cleaned = raw.orEmpty().trim().replace(Regex("""[^a-zA-Z0-9._-]"""), "_")
        return if (cleaned.isNotEmpty()) cleaned.take(96) else "file_${System.currentTimeMillis()}"
    }

    fun sanitizeFileName(raw: String?, fallbackKey: String): String {
        val base = raw.orEmpty().trim()
            .substringAfterLast('/')
            .substringAfterLast('\\')
            .replace(Regex("""[\u0000-\u001F:*?"<>|]"""), "_")
            .trim('.')
        return if (base.isNotEmpty()) base.take(180) else fallbackKey
    }

    fun findSavedFile(fileKeyOrPath: String?): File? {
        val query = fileKeyOrPath.orEmpty().trim()
        if (query.isEmpty()) return null

        val direct = File(query)
        if (direct.isAbsolute && direct.isFile && direct.length() > 0 && isInsideManagedDirs(direct)) {
            return direct
        }

        val keyDir = File(baseDir, sanitizeKey(query))
        if (!keyDir.isDirectory) return null
        val files = keyDir.listFiles { f -> f.isFile && !f.name.endsWith(".tmp") && f.length() > 0 }
        return files?.maxByOrNull { it.lastModified() }
    }

    fun hasSavedFile(fileKey: String?): Boolean = findSavedFile(fileKey) != null

    fun getSavedFilePath(fileKey: String?): String = findSavedFile(fileKey)?.absolutePath.orEmpty()

    fun saveStream(
        rawKey: String?,
        rawFileName: String?,
        input: InputStream,
        contentLength: Long
    ): File {
        val key = sanitizeKey(rawKey)
        val fileName = sanitizeFileName(rawFileName, key)
        val keyDir = File(baseDir, key)
        if (!keyDir.exists()) {
            keyDir.mkdirs()
        }
        val target = File(keyDir, fileName)
        val tmp = File(keyDir, "$fileName.tmp")
        var remaining = contentLength
        val buffer = ByteArray(64 * 1024)
        FileOutputStream(tmp).use { out ->
            while (remaining > 0L) {
                val toRead = minOf(buffer.size.toLong(), remaining).toInt()
                val read = input.read(buffer, 0, toRead)
                if (read <= 0) break
                out.write(buffer, 0, read)
                remaining -= read.toLong()
            }
            out.flush()
        }
        if (contentLength > 0L && remaining > 0L) {
            tmp.delete()
            throw IllegalStateException("Truncated upload stream ($remaining bytes missing)")
        }
        // Clean any older filename under the same key before atomic rename
        keyDir.listFiles { f -> f.isFile && f != tmp && f != target }?.forEach { it.delete() }
        if (target.exists()) {
            target.delete()
        }
        if (!tmp.renameTo(target)) {
            tmp.copyTo(target, overwrite = true)
            tmp.delete()
        }
        return target
    }

    fun resolveMimeType(file: File, explicitMime: String?): String {
        val nameLower = file.name.lowercase(Locale.US)
        if (nameLower.endsWith(".apk")) {
            return APK_MIME_TYPE
        }
        val trimmed = explicitMime.orEmpty().trim().substringBefore(';').trim().lowercase(Locale.US)
        if (trimmed.isNotEmpty() && trimmed != "application/octet-stream") {
            return trimmed
        }
        val ext = nameLower.substringAfterLast('.', "")
        if (ext.isNotEmpty()) {
            MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)?.let {
                if (it.isNotBlank()) return it
            }
        }
        return if (trimmed.isNotEmpty()) trimmed else "*/*"
    }

    fun getContentUri(file: File): Uri {
        return FileProvider.getUriForFile(
            appContext,
            "${appContext.packageName}.fileprovider",
            file
        )
    }

    fun openFileWithSystem(hostContext: Context, file: File, explicitMime: String? = null): Boolean {
        if (!file.isFile || file.length() <= 0L) {
            return false
        }
        val mime = resolveMimeType(file, explicitMime)
        val uri = try {
            getContentUri(file)
        } catch (t: Throwable) {
            Log.e(TAG, "FileProvider URI failed for ${file.absolutePath}: ${t.message}")
            return false
        }

        if (mime == APK_MIME_TYPE && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val canInstall = try {
                appContext.packageManager.canRequestPackageInstalls()
            } catch (_: Throwable) {
                true
            }
            if (!canInstall) {
                try {
                    val settingsIntent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${appContext.packageName}")
                    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    hostContext.startActivity(settingsIntent)
                    Toast.makeText(
                        appContext,
                        "Allow installing apps from Ugram, then tap the APK again",
                        Toast.LENGTH_LONG
                    ).show()
                    return true
                } catch (t: Throwable) {
                    Log.w(TAG, "Failed to open unknown app sources settings: ${t.message}")
                }
            }
        }

        val viewIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mime)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            hostContext.startActivity(viewIntent)
            true
        } catch (_: ActivityNotFoundException) {
            try {
                val fallbackIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(uri, "*/*")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                val chooser = Intent.createChooser(fallbackIntent, file.name)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                hostContext.startActivity(chooser)
                true
            } catch (t: Throwable) {
                Log.w(TAG, "No app available to open ${file.name}: ${t.message}")
                Toast.makeText(appContext, "No app found to open ${file.name}", Toast.LENGTH_SHORT).show()
                false
            }
        } catch (t: Throwable) {
            Log.e(TAG, "Failed to open file ${file.name}: ${t.message}")
            false
        }
    }

    fun shareFileToSystem(
        hostContext: Context,
        file: File,
        explicitMime: String? = null,
        text: String? = null,
        title: String? = null
    ): Boolean {
        if (!file.isFile || file.length() <= 0L) {
            return false
        }
        val mime = resolveMimeType(file, explicitMime)
        val uri = try {
            getContentUri(file)
        } catch (t: Throwable) {
            Log.e(TAG, "FileProvider URI failed for share ${file.absolutePath}: ${t.message}")
            return false
        }
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = mime
            putExtra(Intent.EXTRA_STREAM, uri)
            if (!text.isNullOrBlank()) {
                putExtra(Intent.EXTRA_TEXT, text.trim())
            }
            if (!title.isNullOrBlank()) {
                putExtra(Intent.EXTRA_SUBJECT, title.trim())
            }
            clipData = ClipData.newRawUri(file.name, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        return try {
            val chooser = Intent.createChooser(shareIntent, title?.takeIf { it.isNotBlank() } ?: "Share via")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            hostContext.startActivity(chooser)
            true
        } catch (t: Throwable) {
            Log.e(TAG, "Failed to share file ${file.name}: ${t.message}")
            false
        }
    }

    fun shareFilesToSystem(
        hostContext: Context,
        files: List<File>,
        explicitMime: String? = null,
        text: String? = null
    ): Boolean {
        val valid = files.filter { it.isFile && it.length() > 0L }
        if (valid.isEmpty()) return false
        if (valid.size == 1) {
            return shareFileToSystem(hostContext, valid.first(), explicitMime, text, valid.first().name)
        }
        val uris = ArrayList<Uri>(valid.size)
        var clip: ClipData? = null
        val resolvedMimes = mutableSetOf<String>()
        for (file in valid) {
            val uri = try {
                getContentUri(file)
            } catch (_: Throwable) {
                continue
            }
            uris.add(uri)
            resolvedMimes.add(resolveMimeType(file, explicitMime))
            if (clip == null) {
                clip = ClipData.newRawUri(file.name, uri)
            } else {
                clip.addItem(ClipData.Item(uri))
            }
        }
        if (uris.isEmpty()) return false

        val sharedType = when {
            resolvedMimes.size == 1 -> resolvedMimes.first()
            resolvedMimes.all { it.startsWith("image/") } -> "image/*"
            resolvedMimes.all { it.startsWith("video/") } -> "video/*"
            resolvedMimes.all { it.startsWith("audio/") } -> "audio/*"
            else -> "*/*"
        }
        val shareIntent = Intent(Intent.ACTION_SEND_MULTIPLE).apply {
            type = sharedType
            putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
            if (!text.isNullOrBlank()) {
                putExtra(Intent.EXTRA_TEXT, text.trim())
            }
            clipData = clip
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        return try {
            val chooser = Intent.createChooser(shareIntent, "Share via")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            hostContext.startActivity(chooser)
            true
        } catch (t: Throwable) {
            Log.e(TAG, "Failed to share ${uris.size} files: ${t.message}")
            false
        }
    }

    /**
     * Exports a saved file into the public Android Gallery (Images/Video) or
     * public Downloads collection via `MediaStore` (matching Telegram Android's
     * `MediaController.saveFile` behavior on API 29+).
     */
    fun exportToPublicMediaStore(file: File, explicitMime: String? = null): Boolean {
        if (!file.isFile || file.length() <= 0L) return false
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return true
        }
        val mime = resolveMimeType(file, explicitMime)
        val resolver = appContext.contentResolver
        val (collection, relativePath) = when {
            mime.startsWith("image/") ->
                MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) to "${Environment.DIRECTORY_PICTURES}/Ugram"
            mime.startsWith("video/") ->
                MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) to "${Environment.DIRECTORY_MOVIES}/Ugram"
            mime.startsWith("audio/") ->
                MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) to "${Environment.DIRECTORY_MUSIC}/Ugram"
            else ->
                MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) to "${Environment.DIRECTORY_DOWNLOADS}/Ugram"
        }
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, file.name)
            put(MediaStore.MediaColumns.MIME_TYPE, if (mime == "*/*") "application/octet-stream" else mime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val itemUri = try {
            resolver.insert(collection, values)
        } catch (t: Throwable) {
            Log.w(TAG, "MediaStore insert failed for ${file.name}: ${t.message}")
            null
        } ?: return false
        return try {
            resolver.openOutputStream(itemUri)?.use { out ->
                file.inputStream().use { input -> input.copyTo(out) }
            } ?: return false
            values.clear()
            values.put(MediaStore.MediaColumns.IS_PENDING, 0)
            resolver.update(itemUri, values, null, null)
            true
        } catch (t: Throwable) {
            try {
                resolver.delete(itemUri, null, null)
            } catch (_: Throwable) {}
            Log.w(TAG, "MediaStore write failed for ${file.name}: ${t.message}")
            false
        }
    }

    private fun isInsideManagedDirs(candidate: File): Boolean {
        return try {
            val canonical = candidate.canonicalPath
            val bases = listOfNotNull(
                baseDir.canonicalPath,
                File(appContext.filesDir, "ugram_files").canonicalPath
            )
            bases.any { canonical.startsWith("$it/") || canonical == it }
        } catch (_: Throwable) {
            false
        }
    }

    companion object {
        private const val TAG = "AndroidFileHelper"
        const val APK_MIME_TYPE = "application/vnd.android.package-archive"
    }
}
