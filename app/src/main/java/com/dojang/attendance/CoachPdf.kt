package com.dojang.attendance

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import org.json.JSONArray
import org.json.JSONObject

/** Draws the Coach Report as an A4 PDF, same layout as the agreed design: one row per class, with who was present and who was absent. */
object CoachPdf {
    private const val W = 595
    private const val H = 842
    private const val LEFT = 48f
    private const val RIGHT = 547f
    private const val BOTTOM = 777f
    private const val X1 = 56f
    private const val X2 = 245.6f
    private const val X3 = 400.3f
    private const val NAME = 138f
    private const val LINES = 30
    private const val INK = "#1B2A4A"
    private const val GREY = "#5A6478"

    fun make(ctx: Context, o: JSONObject): PdfDocument {
        fun font(w: Int) = Typeface.createFromAsset(ctx.assets, "www/fonts/Inter-$w.ttf")
        val regular = font(400)
        val semi = font(600)
        val bold = font(700)
        val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)
        fun width(s: String, size: Float, face: Typeface): Float { p.typeface = face; p.textSize = size; return p.measureText(s) }
        fun fit(s: String, size: Float, face: Typeface, max: Float): String {
            if (width(s, size, face) <= max) return s
            var n = s.length
            while (n > 1 && width(s.substring(0, n).trim() + "\u2026", size, face) > max) n--
            return s.substring(0, n).trim() + "\u2026"
        }
        /* a long name goes on to the next line, so nobody's name is cut */
        fun lines(a: JSONArray): List<String> {
            val out = mutableListOf<String>()
            for (i in 0 until a.length()) {
                var line = ""
                for (word in a.getString(i).trim().split(Regex("\\s+"))) {
                    var w = word
                    while (width(w, 12.5f, regular) > NAME && w.length > 1) {
                        if (line.isNotEmpty()) { out.add(line); line = "" }
                        var n = w.length
                        while (n > 1 && width(w.substring(0, n), 12.5f, regular) > NAME) n--
                        out.add(w.substring(0, n)); w = w.substring(n)
                    }
                    val next = if (line.isEmpty()) w else "$line $w"
                    if (width(next, 12.5f, regular) <= NAME) line = next else { out.add(line); line = w }
                }
                if (line.isNotEmpty()) out.add(line)
            }
            return out
        }

        /* first lay everything out, page by page; the page count is only known at the end */
        val pages = mutableListOf<MutableList<(Canvas) -> Unit>>()
        fun text(s: String, x: Float, base: Float, size: Float, face: Typeface, color: String, right: Boolean = false) {
            pages.last().add { c ->
                p.typeface = face; p.textSize = size; p.color = Color.parseColor(color)
                p.textAlign = if (right) Paint.Align.RIGHT else Paint.Align.LEFT
                c.drawText(s, x, base, p)
            }
        }
        fun line(y: Float, h: Float, color: String) { pages.last().add { c -> p.color = Color.parseColor(color); c.drawRect(LEFT, y, RIGHT, y + h, p) } }

        val name = o.getString("name")
        val range = o.getString("range")
        var y = 0f
        fun newPage() {
            pages.add(mutableListOf())
            if (pages.size == 1) {
                text("Coach Report", LEFT, 69f, 26f, bold, INK)
                text(fit(name, 15f, semi, 340f), LEFT, 96f, 15f, semi, "#3D4A63")
                text(range, RIGHT, 96f, 15f, semi, "#3D4A63", true)
                line(114f, 3f, "#C8102E")
                y = 139f
            } else {
                text(fit(name, 12f, semi, 340f), LEFT, 56f, 12f, semi, "#3D4A63")
                text(range, RIGHT, 56f, 12f, semi, "#3D4A63", true)
                line(69f, 1.5f, "#C8102E")
                y = 92.5f
            }
            text("Class", X1, y + 17f, 11f, semi, GREY)
            text("Student (Present)", X2, y + 17f, 11f, semi, GREY)
            text("Student (Absent)", X3, y + 17f, 11f, semi, GREY)
            line(y + 27f, 1f, "#B9C0CE")
            y += 28f
        }

        newPage()
        val classes = o.getJSONArray("classes")
        for (i in 0 until classes.length()) {
            val r = classes.getJSONObject(i)
            val here = lines(r.getJSONArray("present"))
            val away = lines(r.getJSONArray("absent"))
            val venue = fit(r.getString("venue"), 11f, regular, 173f)
            /* a class stays on one page; only one with more names than a page can hold goes on to the next, with its title again */
            var from = 0
            do {
                val a = here.drop(from).take(LINES)
                val b = away.drop(from).take(LINES)
                val tall = 19f + maxOf(49f, maxOf(a.size, b.size) * 19f)
                if (y + tall > BOTTOM) newPage()
                text(r.getString("date"), X1, y + 21f, 12.5f, semi, INK)
                text(venue, X1, y + 38f, 11f, regular, GREY)
                text(r.getString("time"), X1, y + 54f, 11f, regular, GREY)
                a.forEachIndexed { n, s -> text(s, X2, y + 23f + n * 19f, 12.5f, regular, INK) }
                b.forEachIndexed { n, s -> text(s, X3, y + 23f + n * 19f, 12.5f, regular, GREY) }
                line(y + tall - 1f, 1f, "#E2E5EC")
                y += tall
                from += LINES
            } while (from < maxOf(here.size, away.size))
        }

        val doc = PdfDocument()
        pages.forEachIndexed { n, list ->
            val page = doc.startPage(PdfDocument.PageInfo.Builder(W, H, n + 1).create())
            page.canvas.drawColor(Color.WHITE)
            list.forEach { it(page.canvas) }
            p.typeface = regular; p.textSize = 10.5f; p.color = Color.parseColor(GREY); p.textAlign = Paint.Align.RIGHT
            page.canvas.drawText("Generated ${o.getString("generated")} \u00B7 Page ${n + 1} of ${pages.size}", RIGHT, 795f, p)
            doc.finishPage(page)
        }
        return doc
    }
}
