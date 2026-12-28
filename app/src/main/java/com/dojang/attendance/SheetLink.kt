package com.dojang.attendance

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/**
 * Talks to the coach's private Google Sheet through its Apps Script.
 * The address and key are typed in once on the phone and kept only in the app's private storage.
 * They are never part of this code or the APK.
 */
class SheetLink(ctx: Context) {
    private val prefs = ctx.getSharedPreferences("sheet", Context.MODE_PRIVATE)
    @Volatile private var trial: Pair<String, String>? = null
    /** Opens the IC numbers. Handed over by the Sheet's script at each sync, and never saved on the phone. */
    @Volatile private var icKey: ByteArray? = null

    private fun saved(): Pair<String, String>? {
        val u = prefs.getString("url", null) ?: return null
        val k = prefs.getString("key", null) ?: return null
        return u to k
    }

    fun connected() = trial != null || saved() != null

    fun tryCode(code: String): Boolean {
        val m = Regex("""(https://script\.google\.com/macros/s/[\w-]+/exec)#(\w{32,})""").find(code.trim()) ?: return false
        trial = m.groupValues[1] to m.groupValues[2]
        icKey = null
        return true
    }

    fun keep() {
        val t = trial ?: return
        prefs.edit().putString("url", t.first).putString("key", t.second).commit()
        trial = null
    }

    fun drop() { trial = null; icKey = null }

    fun send(ops: JSONArray): String {
        if (icKey == null && IcRows.needKey(ops)) learn(JSONObject(post(JSONArray())))
        IcRows.lock(ops, icKey)
        val answer = JSONObject(post(ops))
        learn(answer)
        IcRows.open(answer, icKey)
        return answer.toString()
    }

    private fun learn(answer: JSONObject) { IcLock.key(answer.optString("icKey"))?.let { icKey = it }; answer.remove("icKey") }

    private fun post(ops: JSONArray): String {
        val (address, key) = trial ?: saved() ?: throw IOException("Not connected")
        val body = JSONObject().put("key", key).put("ops", ops).toString().toByteArray()
        var c = open(address)
        c.requestMethod = "POST"
        c.doOutput = true
        c.setRequestProperty("Content-Type", "application/json; charset=utf-8")
        c.setFixedLengthStreamingMode(body.size)
        c.outputStream.use { it.write(body) }
        var hops = 0
        // Apps Script answers with a redirect to where the reply can be read. The key is not sent on.
        while (c.responseCode in 300..399) {
            val next = URL(c.url, c.getHeaderField("Location") ?: throw IOException("No reply address"))
            c.disconnect()
            if (next.protocol != "https" || !(next.host == "script.google.com" || next.host.endsWith(".googleusercontent.com")) || ++hops > 5) throw IOException("Unexpected address")
            c = open(next.toString())
        }
        try {
            if (c.responseCode != 200) throw IOException("Answer ${c.responseCode}")
            return c.inputStream.bufferedReader().use { it.readText() }
        } finally {
            c.disconnect()
        }
    }

    private fun open(address: String) = (URL(address).openConnection() as HttpURLConnection).apply {
        instanceFollowRedirects = false
        connectTimeout = 15000
        readTimeout = 90000
    }
}
