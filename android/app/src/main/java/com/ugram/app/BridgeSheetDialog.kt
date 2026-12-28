package com.ugram.app

import android.app.Dialog
import android.content.Context
import android.graphics.Typeface
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast

/**
 * Compact dark Material dialog providing native Android controls for:
 * - Quick Share Bridge (share current page to Telegram / X / WhatsApp / Reddit / Android)
 * - Cross-Platform Automations (master toggle, per-rule switches, seen dedup reset, recent runs)
 * - Share Bridge History (tap to deliver into Telegram)
 * - Picture-in-Picture trigger & LocalDistServer diagnostics
 */
class BridgeSheetDialog(
    private val context: Context,
    private val store: AutomationStore,
    private val activeWorkspace: Workspace,
    private val currentTitle: String,
    private val currentUrl: String,
    private val localOrigin: String,
    private val onShareToWorkspace: (Workspace, ShareBridgeItem) -> Unit,
    private val onShareToSystem: (String, String, String) -> Unit,
    private val onEnterPip: () -> Unit
) {
    fun show() {
        val dialog = Dialog(context, R.style.Theme_Ugram_Dialog)
        val dp = context.resources.displayMetrics.density
        fun Int.dp(): Int = (this * dp).toInt()

        val root = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(18.dp(), 16.dp(), 18.dp(), 16.dp())
        }

        // Header
        root.addView(TextView(context).apply {
            text = "Ugram Bridge & Automations"
            textSize = 17f
            setTypeface(null, Typeface.BOLD)
            setTextColor(0xFFE6EDF3.toInt())
        })
        root.addView(TextView(context).apply {
            text = "Active: ${activeWorkspace.label}  •  Origin: $localOrigin"
            textSize = 12f
            setTextColor(0xFF8B949E.toInt())
            setPadding(0, 4.dp(), 0, 12.dp())
        })

        // Quick Share section
        root.addView(sectionTitle("Quick Share Current Page"))
        val shareRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, 4.dp(), 0, 12.dp())
        }
        val targets = listOf(Workspace.TELEGRAM, Workspace.X, Workspace.WHATSAPP, Workspace.REDDIT)
        for (target in targets) {
            shareRow.addView(makeChipButton(target.label) {
                val item = ShareBridgeItem(
                    id = "quick-${System.currentTimeMillis()}",
                    source = activeWorkspace.id,
                    target = target.id,
                    title = currentTitle,
                    text = currentTitle,
                    url = currentUrl
                )
                store.addBridgeItem(item)
                dialog.dismiss()
                onShareToWorkspace(target, item)
            }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = 4.dp()
            })
        }
        root.addView(shareRow)

        val utilRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, 0, 0, 14.dp())
        }
        utilRow.addView(makeChipButton("Android Share") {
            dialog.dismiss()
            onShareToSystem(currentTitle, currentTitle, currentUrl)
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
            marginEnd = 6.dp()
        })
        utilRow.addView(makeChipButton("Picture-in-Picture") {
            dialog.dismiss()
            onEnterPip()
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        root.addView(utilRow)

        // Automations section
        root.addView(sectionTitle("Cross-Platform Automations"))
        val masterSwitch = Switch(context).apply {
            text = "Enable Automations"
            isChecked = store.isMasterEnabled()
            setTextColor(0xFFE6EDF3.toInt())
            textSize = 13f
            setPadding(0, 6.dp(), 0, 6.dp())
            setOnCheckedChangeListener { _, checked ->
                store.setMasterEnabled(checked)
            }
        }
        root.addView(masterSwitch)

        for (rule in store.getRules()) {
            root.addView(Switch(context).apply {
                text = rule.name
                isChecked = rule.enabled
                setTextColor(0xFFC9D1D9.toInt())
                textSize = 12.5f
                setPadding(8.dp(), 4.dp(), 0, 4.dp())
                setOnCheckedChangeListener { _, checked ->
                    store.toggleRule(rule.id, checked)
                }
            })
        }

        val seenRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, 6.dp(), 0, 12.dp())
        }
        val seenText = TextView(context).apply {
            text = "Deduplicated seen keys: ${store.getSeenCount()}  •  Runs: ${store.getRuns().size}"
            textSize = 11.5f
            setTextColor(0xFF8B949E.toInt())
        }
        seenRow.addView(seenText, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        seenRow.addView(makeChipButton("Reset Seen") {
            store.clearSeen()
            seenText.text = "Deduplicated seen keys: 0  •  Runs: ${store.getRuns().size}"
            Toast.makeText(context, "Cleared automation dedup cache", Toast.LENGTH_SHORT).show()
        })
        root.addView(seenRow)

        // Share Bridge History
        val history = store.getBridgeHistory()
        root.addView(sectionTitle("Recent Share Bridge (${history.size})"))
        if (history.isEmpty()) {
            root.addView(TextView(context).apply {
                text = "No shared items yet. Share from Android, X, Reddit, or WhatsApp to relay into Telegram."
                textSize = 12f
                setTextColor(0xFF8B949E.toInt())
                setPadding(0, 4.dp(), 0, 12.dp())
            })
        } else {
            for (item in history.take(6)) {
                val preview = item.formattedText().replace('\n', ' ').take(90)
                root.addView(TextView(context).apply {
                    text = "[${item.source} → ${item.target}] $preview"
                    textSize = 12f
                    setTextColor(0xFFE6EDF3.toInt())
                    setBackgroundResource(R.drawable.bg_action_chip)
                    setPadding(10.dp(), 8.dp(), 10.dp(), 8.dp())
                    layoutParams = LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                    ).apply {
                        topMargin = 4.dp()
                    }
                    setOnClickListener {
                        dialog.dismiss()
                        onShareToWorkspace(Workspace.TELEGRAM, item)
                    }
                })
            }
        }

        // Close button
        root.addView(Button(context).apply {
            text = "Close"
            isAllCaps = false
            setTextColor(0xFFE6EDF3.toInt())
            setBackgroundResource(R.drawable.bg_tab_active)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                40.dp()
            ).apply {
                topMargin = 14.dp()
            }
            setOnClickListener { dialog.dismiss() }
        })

        val scroll = ScrollView(context).apply {
            addView(root)
        }
        dialog.setContentView(scroll)
        dialog.window?.setLayout(
            (context.resources.displayMetrics.widthPixels * 0.92f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT
        )
        dialog.show()
    }

    private fun sectionTitle(title: String): TextView = TextView(context).apply {
        text = title
        textSize = 12f
        setTypeface(null, Typeface.BOLD)
        setTextColor(0xFF2EA6FF.toInt())
    }

    private fun makeChipButton(label: String, onClick: () -> Unit): TextView {
        val dp = context.resources.displayMetrics.density
        return TextView(context).apply {
            text = label
            textSize = 11.5f
            gravity = Gravity.CENTER
            setTypeface(null, Typeface.BOLD)
            setTextColor(0xFFE6EDF3.toInt())
            setBackgroundResource(R.drawable.bg_action_chip)
            setPadding((8 * dp).toInt(), (8 * dp).toInt(), (8 * dp).toInt(), (8 * dp).toInt())
            setOnClickListener { onClick() }
        }
    }
}
