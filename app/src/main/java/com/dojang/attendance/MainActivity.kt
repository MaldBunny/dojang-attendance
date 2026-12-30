package com.dojang.attendance

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.os.Bundle
import android.os.PersistableBundle
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.util.concurrent.Executors

/** Shows the app's own screens (packed inside the APK) and gives them the phone features they need. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var sheet: SheetLink
    private lateinit var phoneKey: PhoneKey
    private val work = Executors.newSingleThreadExecutor()
    private val net = Executors.newSingleThreadExecutor()
    @Volatile private var release: Updater.Release? = null
    @Volatile private var apk: File? = null
    @Volatile private var openUpdate = false
    @Volatile private var started = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sheet = SheetLink(this)
        phoneKey = PhoneKey(this)
        UpdateNews.follow(this)
        if (savedInstanceState == null && intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) openUpdate = intent.getBooleanExtra(UpdateNews.OPEN, false)
        web = WebView(this)
        web.setBackgroundColor(Color.BLACK)
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.isVerticalScrollBarEnabled = false
        web.isLongClickable = true
        web.settings.apply {
            javaScriptEnabled = true
            textZoom = 100
            allowFileAccess = false
            allowContentAccess = false
            setSupportZoom(false)
        }
        web.webViewClient = LocalPages()
        web.addJavascriptInterface(Phone(), "Native")
        setContentView(web)
        web.loadUrl("$HOME/index.html")
    }

    /** Only files packed in the app are ever loaded. Every web address is refused. */
    private inner class LocalPages : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
            val url = request.url.toString()
            val path = request.url.path.orEmpty().trimStart('/')
            if (url.startsWith("$HOME/") && !path.contains("..")) {
                try {
                    val type = when (path.substringAfterLast('.')) {
                        "html" -> "text/html"
                        "js" -> "application/javascript"
                        "css" -> "text/css"
                        "ttf" -> "font/ttf"
                        else -> "application/octet-stream"
                    }
                    return WebResourceResponse(type, if (type == "font/ttf") null else "utf-8", assets.open("www/$path"))
                } catch (_: Exception) {
                }
            }
            return WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            recreate()
            return true
        }
    }

    private fun js(name: String, vararg args: Any) {
        val a = args.joinToString(",") { if (it is String) JSONObject.quote(it) else it.toString() }
        runOnUiThread { if (!isDestroyed) web.evaluateJavascript("window.$name&&$name($a)", null) }
    }

    /** The update notification was tapped while the app was already open. */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (!intent.getBooleanExtra(UpdateNews.OPEN, false)) return
        if (started) js("openUpdate") else openUpdate = true
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
        js("onAppResume")
        if (apk != null && packageManager.canRequestPackageInstalls()) js("onUpdate", "ready", "")
    }

    override fun onPause() {
        web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        work.shutdown()
        net.shutdown()
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() = js("onBack")

    /** Everything the screens can ask the phone to do. */
    inner class Phone {
        private val file = File(filesDir, "data.json")

        @JavascriptInterface fun load(): String? = try { if (file.exists()) file.readText() else null } catch (_: Exception) { null }

        @JavascriptInterface fun save(text: String) {
            val tmp = File(filesDir, "data.tmp")
            tmp.writeText(text)
            if (!tmp.renameTo(file)) { file.writeText(text); tmp.delete() }
        }

        @JavascriptInterface fun connected() = sheet.connected()
        @JavascriptInterface fun connect(code: String) = sheet.tryCode(code)
        @JavascriptInterface fun keepConnection() = sheet.keep()
        @JavascriptInterface fun dropConnection() = sheet.drop()

        @JavascriptInterface fun sync(ops: String) {
            net.execute {
                try { js("onSync", true, sheet.send(JSONArray(ops))) } catch (_: Exception) { js("onSync", false, "") }
            }
        }

        @JavascriptInterface fun hide(ic: String): String = phoneKey.hide(ic)
        @JavascriptInterface fun unhide(text: String): String = phoneKey.unhide(text)

        /** Marked private, so Android doesn't show the number in its "copied" pop-up. */
        @JavascriptInterface fun copy(text: String) {
            runOnUiThread {
                val clip = ClipData.newPlainText("", text)
                clip.description.extras = PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
                getSystemService(ClipboardManager::class.java).setPrimaryClip(clip)
            }
        }

        @JavascriptInterface fun dial(number: String) {
            runOnUiThread { try { startActivity(Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", number, null))) } catch (_: Exception) { } }
        }

        @JavascriptInterface fun preview(report: String): String = try { Report.pictures(Report.make(this@MainActivity, JSONObject(report))).toString() } catch (_: Exception) { "[]" }

        @JavascriptInterface fun share(report: String) {
            work.execute {
                try {
                    val f = Report.make(this@MainActivity, JSONObject(report))
                    runOnUiThread { Report.share(this@MainActivity, f) }
                } catch (_: Exception) { }
            }
        }

        @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME

        @JavascriptInterface fun checkUpdate() {
            work.execute {
                try {
                    val r = Updater.fetchLatest()
                    if (Updater.isNewer(r.version, BuildConfig.VERSION_NAME)) { release = r; apk = null; js("onUpdate", "found", r.version) } else js("onUpdate", "latest", "")
                } catch (_: Exception) {
                    js("onUpdate", "error", "Could not check for updates")
                }
            }
        }

        @JavascriptInterface fun installUpdate() {
            work.execute {
                try {
                    val f = apk ?: Updater.download(this@MainActivity, release!!.apkUrl) { js("onUpdate", "loading", it.toString()) }.also { apk = it }
                    js("onUpdate", "ready", "")
                    runOnUiThread { Updater.install(this@MainActivity, f) }
                } catch (_: Exception) {
                    js("onUpdate", "error", "Download failed")
                }
            }
        }

        @Suppress("DEPRECATION")
        @JavascriptInterface fun bars(top: String, bottom: String, darkIcons: Boolean) {
            runOnUiThread {
                window.statusBarColor = Color.parseColor(top)
                window.navigationBarColor = Color.parseColor(bottom)
                val icons = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                window.decorView.systemUiVisibility = if (darkIcons) icons else 0
                if (top != "#000000") {
                    web.setBackgroundColor(Color.parseColor("#F4F5F8"))
                    window.setBackgroundDrawable(ColorDrawable(Color.parseColor("#F4F5F8")))
                }
            }
        }

        @JavascriptInterface fun exit() { runOnUiThread { moveTaskToBack(true) } }
        @JavascriptInterface fun askNotify() { runOnUiThread { UpdateNews.ask(this@MainActivity) } }
        @JavascriptInterface fun ready() {
            started = true
            if (openUpdate) { openUpdate = false; js("openUpdate") }
        }
    }

    companion object {
        private const val HOME = "https://dojang.app.local"
    }
}
