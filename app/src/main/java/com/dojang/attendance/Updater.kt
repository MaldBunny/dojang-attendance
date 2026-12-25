package com.dojang.attendance

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** Checks the GitHub releases of the repo for a newer APK, downloads it and opens Android's installer. */
object Updater {
    /* The build fills in the GitHub repository it was built from. */
    private const val REPO = BuildConfig.GITHUB_REPO
    private const val API = "https://api.github.com/repos/" + REPO + "/releases/latest"
    private const val PAGE = "https://github.com/" + REPO + "/releases/latest"

    class Release(val version: String, val apkUrl: String)

    /**
     * The releases page forwards to the newest version, and has no limit on how often it is asked.
     * GitHub's API does (per internet address, which phones on mobile data share), so it is only the back-up.
     */
    fun fetchLatest(): Release = try { fromPage() } catch (_: Exception) { fromApi() }

    private fun fromPage(): Release {
        val c = URL(PAGE).openConnection() as HttpURLConnection
        c.instanceFollowRedirects = false
        c.connectTimeout = 10000
        c.readTimeout = 15000
        c.setRequestProperty("User-Agent", "Dojang-Android")
        try {
            c.responseCode
            val v = Regex("/releases/tag/v([0-9]+\\.[0-9]+\\.[0-9]+)$").find(c.getHeaderField("Location").orEmpty())?.groupValues?.get(1)
                ?: throw IOException("No release found")
            return Release(v, "https://github.com/$REPO/releases/download/v$v/Dojang-v$v.apk")
        } finally {
            c.disconnect()
        }
    }

    private fun fromApi(): Release {
        val c = URL(API).openConnection() as HttpURLConnection
        c.connectTimeout = 10000
        c.readTimeout = 15000
        c.setRequestProperty("Accept", "application/vnd.github+json")
        c.setRequestProperty("User-Agent", "Dojang-Android")
        try {
            val code = c.responseCode
            if (code == 404) throw IOException("No release published yet")
            if (code != 200) throw IOException("GitHub answered $code")
            val o = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
            val tag = o.getString("tag_name").trimStart('v', 'V')
            val assets = o.getJSONArray("assets")
            for (i in 0 until assets.length()) {
                val a = assets.getJSONObject(i)
                if (a.getString("name").endsWith(".apk", ignoreCase = true)) {
                    return Release(tag, a.getString("browser_download_url"))
                }
            }
            throw IOException("The latest release has no APK")
        } finally {
            c.disconnect()
        }
    }

    fun isNewer(remote: String, local: String): Boolean {
        fun parts(v: String) = v.split('.').map { p -> p.filter { it.isDigit() }.toIntOrNull() ?: 0 }
        val r = parts(remote)
        val l = parts(local)
        for (i in 0 until maxOf(r.size, l.size)) {
            val a = r.getOrElse(i) { 0 }
            val b = l.getOrElse(i) { 0 }
            if (a != b) return a > b
        }
        return false
    }

    fun download(ctx: Context, url: String, onProgress: (Int) -> Unit): File {
        val dir = File(ctx.cacheDir, "updates").apply { mkdirs() }
        val out = File(dir, "Dojang-update.apk")
        var target = URL(url)
        var redirects = 0
        var c: HttpURLConnection
        while (true) {
            c = target.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 15000
            c.readTimeout = 30000
            c.setRequestProperty("User-Agent", "Dojang-Android")
            val code = c.responseCode
            if (code in 300..399) {
                val loc = c.getHeaderField("Location")
                c.disconnect()
                if (loc == null || ++redirects > 6) throw IOException("Download was redirected too often")
                target = URL(target, loc)
                continue
            }
            if (code != 200) { c.disconnect(); throw IOException("Download failed ($code)") }
            break
        }
        val total = c.contentLengthLong
        try {
            c.inputStream.use { input ->
                FileOutputStream(out).use { o ->
                    val buf = ByteArray(16 * 1024)
                    var done = 0L
                    var last = -1
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        o.write(buf, 0, n)
                        done += n
                        if (total > 0) {
                            val p = (done * 100 / total).toInt()
                            if (p != last) { last = p; onProgress(p) }
                        }
                    }
                }
            }
        } finally {
            c.disconnect()
        }
        if (total > 0 && out.length() != total) throw IOException("Download was cut off")
        return out
    }

    /** Returns false if Android first needs the user to allow installs from this app. */
    fun install(a: Activity, file: File): Boolean {
        if (!a.packageManager.canRequestPackageInstalls()) {
            a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.packageName)))
            return false
        }
        val uri = FileProvider.getUriForFile(a, a.packageName + ".fileprovider", file)
        val i = Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        a.startActivity(i)
        return true
    }
}
