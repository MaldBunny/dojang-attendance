package com.dojang.attendance

import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File

/** Draws the Attendance Report as an A4 PDF, same layout as the agreed design. */
object Report {
    private const val W = 595
    private const val H = 842
    private const val LEFT = 48f
    private const val RIGHT = 547f
    private const val ROWS = 20

    @Synchronized
    fun make(ctx: Context, o: JSONObject): File {
        if (o.optString("kind") == "venue") return save(ctx, VenuePdf.make(ctx, o), o)
        if (o.optString("kind") == "coach") return save(ctx, CoachPdf.make(ctx, o), o)
        fun font(w: Int) = Typeface.createFromAsset(ctx.assets, "www/fonts/Inter-$w.ttf")
        val regular = font(400)
        val semi = font(600)
        val bold = font(700)
        val rows = o.getJSONArray("rows")
        val credits = o.getBoolean("credits")
        val pages = maxOf(1, (rows.length() + ROWS - 1) / ROWS)
        val doc = PdfDocument()
        val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)
        val statusX = if (credits) 318f else 390f

        for (n in 0 until pages) {
            val page = doc.startPage(PdfDocument.PageInfo.Builder(W, H, n + 1).create())
            val c: Canvas = page.canvas
            c.drawColor(Color.WHITE)
            fun text(s: String, x: Float, base: Float, size: Float, face: Typeface, color: String, right: Boolean = false) {
                p.typeface = face; p.textSize = size; p.color = Color.parseColor(color)
                p.textAlign = if (right) Paint.Align.RIGHT else Paint.Align.LEFT
                c.drawText(s, x, base, p)
            }
            fun line(y: Float, h: Float, color: String) { p.color = Color.parseColor(color); c.drawRect(LEFT, y, RIGHT, y + h, p) }

            text("Attendance Report", LEFT, 69f, 26f, bold, "#1B2A4A")
            val range = o.getString("range")
            text(range, RIGHT, 96f, 15f, semi, "#3D4A63", true)
            var name = o.getString("name")
            val room = RIGHT - LEFT - 16f - p.measureText(range)
            if (p.measureText(name) > room) { while (name.isNotEmpty() && p.measureText("$name…") > room) name = name.dropLast(1); name += "…" }
            text(name, LEFT, 96f, 15f, semi, "#3D4A63")
            line(114f, 3f, "#C8102E")

            text("Date", LEFT + 8, 156f, 11f, semi, "#5A6478")
            text("Status", statusX, 156f, 11f, semi, "#5A6478")
            if (credits) text("Credit", RIGHT - 8, 156f, 11f, semi, "#5A6478", true)
            line(166f, 1f, "#B9C0CE")

            for (k in n * ROWS until minOf(rows.length(), (n + 1) * ROWS)) {
                val r = rows.getJSONObject(k)
                val y = 167f + (k - n * ROWS) * 30f
                val here = r.getBoolean("present")
                text(r.getString("date"), LEFT + 8, y + 19f, 12.5f, regular, "#1B2A4A")
                text(r.getString("status"), statusX, y + 19f, 12.5f, semi, if (here) "#1B2A4A" else "#5A6478")
                if (credits) text(r.getString("credit"), RIGHT - 8, y + 19f, 12.5f, regular, "#1B2A4A", true)
                line(y + 29f, 1f, "#E2E5EC")
            }
            text("Generated ${o.getString("generated")} · Page ${n + 1} of $pages", RIGHT, 795f, 10.5f, regular, "#8A93A6", true)
            doc.finishPage(page)
        }
        return save(ctx, doc, o)
    }

    private fun save(ctx: Context, doc: PdfDocument, o: JSONObject): File {
        val dir = File(ctx.cacheDir, "reports").apply { mkdirs() }
        dir.listFiles()?.forEach { if (System.currentTimeMillis() - it.lastModified() > 24 * 3600_000L) it.delete() }
        val out = File(dir, File(o.getString("file")).name)
        out.outputStream().use { doc.writeTo(it) }
        doc.close()
        return out
    }

    /** The real PDF pages as pictures, for the preview screen. */
    fun pictures(f: File): JSONArray {
        val list = JSONArray()
        ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
            PdfRenderer(fd).use { pdf ->
                for (i in 0 until pdf.pageCount) pdf.openPage(i).use { page ->
                    val b = Bitmap.createBitmap(W * 2, H * 2, Bitmap.Config.ARGB_8888)
                    b.eraseColor(Color.WHITE)
                    page.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    val s = ByteArrayOutputStream()
                    b.compress(Bitmap.CompressFormat.PNG, 100, s)
                    b.recycle()
                    list.put("data:image/png;base64," + Base64.encodeToString(s.toByteArray(), Base64.NO_WRAP))
                }
            }
        }
        return list
    }

    /** Opens Android's own share sheet with the PDF. */
    fun share(a: Activity, f: File) {
        val uri = FileProvider.getUriForFile(a, a.packageName + ".fileprovider", f)
        val i = Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        i.clipData = ClipData.newRawUri(f.name, uri)
        a.startActivity(Intent.createChooser(i, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
    }
}
