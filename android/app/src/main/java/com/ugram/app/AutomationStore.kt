package com.ugram.app

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/**
 * Persistent SharedPreferences store for Ugram Android's Share Bridge history,
 * Cross-Platform Automation rules, seen-key deduplication, and recent run logs.
 */
class AutomationStore(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Synchronized
    fun getLastWorkspace(): Workspace = Workspace.fromId(prefs.getString(KEY_LAST_WORKSPACE, Workspace.TELEGRAM.id))

    @Synchronized
    fun setLastWorkspace(workspace: Workspace) {
        prefs.edit().putString(KEY_LAST_WORKSPACE, workspace.id).apply()
    }

    @Synchronized
    fun isMasterEnabled(): Boolean = prefs.getBoolean(KEY_MASTER_ENABLED, true)

    @Synchronized
    fun setMasterEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_MASTER_ENABLED, enabled).apply()
    }

    @Synchronized
    fun getRules(): List<AutomationRule> {
        val raw = prefs.getString(KEY_RULES, null)
        if (raw.isNullOrBlank()) {
            val defaults = defaultRules()
            saveRules(defaults)
            return defaults
        }
        return try {
            JSONArray(raw).toObjectList().map(AutomationRule::fromJson)
        } catch (_: Exception) {
            defaultRules()
        }
    }

    @Synchronized
    fun toggleRule(ruleId: String, enabled: Boolean): List<AutomationRule> {
        val updated = getRules().map { rule ->
            if (rule.id == ruleId) rule.copy(enabled = enabled) else rule
        }
        saveRules(updated)
        return updated
    }

    @Synchronized
    fun saveRules(rules: List<AutomationRule>) {
        val arr = JSONArray()
        rules.forEach { arr.put(it.toJson()) }
        prefs.edit().putString(KEY_RULES, arr.toString()).apply()
    }

    @Synchronized
    fun getRuns(): List<AutomationRun> {
        val raw = prefs.getString(KEY_RUNS, null) ?: return emptyList()
        return try {
            JSONArray(raw).toObjectList().map(AutomationRun::fromJson)
        } catch (_: Exception) {
            emptyList()
        }
    }

    @Synchronized
    fun recordRun(run: AutomationRun) {
        val current = getRuns().toMutableList()
        current.add(0, run)
        val trimmed = current.take(MAX_RUNS)
        val arr = JSONArray()
        trimmed.forEach { arr.put(it.toJson()) }
        prefs.edit().putString(KEY_RUNS, arr.toString()).apply()
    }

    @Synchronized
    fun clearRuns() {
        prefs.edit().remove(KEY_RUNS).apply()
    }

    @Synchronized
    fun isSeen(ruleId: String, itemKey: String): Boolean {
        val key = "$ruleId::$itemKey"
        return getSeenList().contains(key)
    }

    @Synchronized
    fun markSeen(ruleId: String, itemKey: String) {
        val key = "$ruleId::$itemKey"
        val list = getSeenList().toMutableList()
        if (!list.contains(key)) {
            list.add(key)
            val trimmed = if (list.size > MAX_SEEN) list.takeLast(MAX_SEEN) else list
            val arr = JSONArray()
            trimmed.forEach { arr.put(it) }
            prefs.edit().putString(KEY_SEEN, arr.toString()).apply()
        }
    }

    @Synchronized
    fun getSeenCount(): Int = getSeenList().size

    @Synchronized
    fun clearSeen() {
        prefs.edit().remove(KEY_SEEN).apply()
    }

    @Synchronized
    fun getBridgeHistory(): List<ShareBridgeItem> {
        val raw = prefs.getString(KEY_BRIDGE_HISTORY, null) ?: return emptyList()
        return try {
            JSONArray(raw).toObjectList().map(ShareBridgeItem::fromJson)
        } catch (_: Exception) {
            emptyList()
        }
    }

    @Synchronized
    fun addBridgeItem(item: ShareBridgeItem) {
        val current = getBridgeHistory().toMutableList()
        current.add(0, item)
        val trimmed = current.take(MAX_HISTORY)
        val arr = JSONArray()
        trimmed.forEach { arr.put(it.toJson()) }
        prefs.edit().putString(KEY_BRIDGE_HISTORY, arr.toString()).apply()
    }

    @Synchronized
    fun clearBridgeHistory() {
        prefs.edit().remove(KEY_BRIDGE_HISTORY).apply()
    }

    @Synchronized
    fun buildStateJson(): String {
        val root = JSONObject()
        root.put("masterEnabled", isMasterEnabled())
        root.put("seenCount", getSeenCount())

        val rulesArr = JSONArray()
        getRules().forEach { rulesArr.put(it.toJson()) }
        root.put("rules", rulesArr)

        val runsArr = JSONArray()
        getRuns().forEach { runsArr.put(it.toJson()) }
        root.put("runs", runsArr)

        return root.toString()
    }

    @Synchronized
    fun buildBridgeHistoryJson(): String {
        val arr = JSONArray()
        getBridgeHistory().forEach { arr.put(it.toJson()) }
        return arr.toString()
    }

    private fun getSeenList(): List<String> {
        val raw = prefs.getString(KEY_SEEN, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            val result = ArrayList<String>(arr.length())
            for (i in 0 until arr.length()) {
                arr.optString(i)?.takeIf { it.isNotBlank() }?.let { result.add(it) }
            }
            result
        } catch (_: Exception) {
            emptyList()
        }
    }

    companion object {
        private const val PREFS_NAME = "ugram_android_automation_store"
        private const val KEY_LAST_WORKSPACE = "last_workspace"
        private const val KEY_MASTER_ENABLED = "master_enabled"
        private const val KEY_RULES = "rules_json"
        private const val KEY_RUNS = "runs_json"
        private const val KEY_SEEN = "seen_keys_json"
        private const val KEY_BRIDGE_HISTORY = "bridge_history_json"
        private const val MAX_RUNS = 50
        private const val MAX_SEEN = 1000
        private const val MAX_HISTORY = 50

        fun defaultRules(): List<AutomationRule> = listOf(
            AutomationRule(
                id = "x-like-to-telegram",
                name = "X Likes → Telegram",
                eventType = "x.like",
                targetWorkspace = "telegram",
                enabled = true
            ),
            AutomationRule(
                id = "x-bookmark-to-telegram",
                name = "X Bookmarks → Telegram",
                eventType = "x.bookmark",
                targetWorkspace = "telegram",
                enabled = true
            ),
            AutomationRule(
                id = "reddit-upvote-to-telegram",
                name = "Reddit Upvotes → Telegram",
                eventType = "reddit.upvote",
                targetWorkspace = "telegram",
                enabled = true
            ),
            AutomationRule(
                id = "reddit-save-to-telegram",
                name = "Reddit Saves → Telegram",
                eventType = "reddit.save",
                targetWorkspace = "telegram",
                enabled = true
            )
        )
    }
}
