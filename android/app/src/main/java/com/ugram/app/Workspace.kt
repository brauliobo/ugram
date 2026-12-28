package com.ugram.app

import org.json.JSONArray
import org.json.JSONObject

enum class Workspace(
    val id: String,
    val label: String,
    val defaultUrl: String?,
    val desktopUserAgent: Boolean,
    val allowedHosts: Set<String>
) {
    TELEGRAM(
        id = "telegram",
        label = "Telegram",
        defaultUrl = null,
        desktopUserAgent = false,
        allowedHosts = setOf("localhost", "127.0.0.1")
    ),
    X(
        id = "x",
        label = "X",
        defaultUrl = "https://x.com/home",
        desktopUserAgent = false,
        allowedHosts = setOf(
            "x.com",
            "twitter.com",
            "t.co",
            "accounts.google.com",
            "appleid.apple.com"
        )
    ),
    WHATSAPP(
        id = "whatsapp",
        label = "WhatsApp",
        defaultUrl = "https://web.whatsapp.com/",
        desktopUserAgent = true,
        allowedHosts = setOf(
            "web.whatsapp.com",
            "whatsapp.com"
        )
    ),
    REDDIT(
        id = "reddit",
        label = "Reddit",
        defaultUrl = "https://www.reddit.com/",
        desktopUserAgent = false,
        allowedHosts = setOf(
            "reddit.com",
            "www.reddit.com",
            "old.reddit.com",
            "sh.reddit.com",
            "oauth.reddit.com",
            "redd.it",
            "i.redd.it",
            "v.redd.it",
            "accounts.google.com",
            "appleid.apple.com"
        )
    );

    fun isHostAllowed(host: String): Boolean {
        val lower = host.lowercase()
        return allowedHosts.any { allowed ->
            lower == allowed || lower.endsWith(".$allowed")
        }
    }

    companion object {
        fun fromId(id: String?): Workspace {
            return entries.firstOrNull { it.id.equals(id, ignoreCase = true) } ?: TELEGRAM
        }
    }
}

data class ShareBridgeItem(
    val id: String,
    val source: String,
    val target: String,
    val title: String,
    val text: String,
    val url: String,
    val author: String = "",
    val timestamp: Long = System.currentTimeMillis()
) {
    fun formattedText(): String {
        val parts = mutableListOf<String>()
        if (title.isNotBlank() && !text.contains(title)) {
            parts.add(title.trim())
        }
        if (text.isNotBlank()) {
            parts.add(text.trim())
        }
        if (url.isNotBlank() && !text.contains(url)) {
            parts.add(url.trim())
        }
        return parts.joinToString("\n")
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("source", source)
        put("target", target)
        put("title", title)
        put("text", text)
        put("url", url)
        put("author", author)
        put("timestamp", timestamp)
    }

    companion object {
        fun fromJson(obj: JSONObject): ShareBridgeItem = ShareBridgeItem(
            id = obj.optString("id", System.currentTimeMillis().toString()),
            source = obj.optString("source", "android"),
            target = obj.optString("target", "telegram"),
            title = obj.optString("title", ""),
            text = obj.optString("text", ""),
            url = obj.optString("url", ""),
            author = obj.optString("author", ""),
            timestamp = obj.optLong("timestamp", System.currentTimeMillis())
        )
    }
}

data class AutomationRule(
    val id: String,
    val name: String,
    val eventType: String,
    val targetWorkspace: String = "telegram",
    val enabled: Boolean = true
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("name", name)
        put("eventType", eventType)
        put("targetWorkspace", targetWorkspace)
        put("enabled", enabled)
    }

    companion object {
        fun fromJson(obj: JSONObject): AutomationRule = AutomationRule(
            id = obj.optString("id"),
            name = obj.optString("name"),
            eventType = obj.optString("eventType"),
            targetWorkspace = obj.optString("targetWorkspace", "telegram"),
            enabled = obj.optBoolean("enabled", true)
        )
    }
}

data class AutomationRun(
    val ruleId: String,
    val ruleName: String,
    val eventType: String,
    val itemKey: String,
    val summary: String,
    val status: String,
    val timestamp: Long = System.currentTimeMillis()
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("ruleId", ruleId)
        put("ruleName", ruleName)
        put("eventType", eventType)
        put("itemKey", itemKey)
        put("summary", summary)
        put("status", status)
        put("timestamp", timestamp)
    }

    companion object {
        fun fromJson(obj: JSONObject): AutomationRun = AutomationRun(
            ruleId = obj.optString("ruleId"),
            ruleName = obj.optString("ruleName"),
            eventType = obj.optString("eventType"),
            itemKey = obj.optString("itemKey"),
            summary = obj.optString("summary"),
            status = obj.optString("status", "relayed"),
            timestamp = obj.optLong("timestamp", System.currentTimeMillis())
        )
    }
}

fun JSONArray.toObjectList(): List<JSONObject> {
    val result = ArrayList<JSONObject>(length())
    for (i in 0 until length()) {
        optJSONObject(i)?.let { result.add(it) }
    }
    return result
}
