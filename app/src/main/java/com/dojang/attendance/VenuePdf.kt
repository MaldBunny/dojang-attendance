package com.dojang.attendance

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import org.json.JSONArray
import org.json.JSONObject

/** Draws the Venue Report as an A4 PDF, same layout as the agreed design, on as many pages as it needs. */
object VenuePdf {
    private const val W = 595
    private const val H = 842
    private const val LEFT = 48f
    private const val RIGHT = 547f
    private const val BOTTOM = 772f
    private const val NAME = 168f
    private val COLS = floatArrayOf(56f, 235.6f, 305.5f, 375.3f, 539f)
    private const val INK = "#1B2A4A"
    private const val GREY = "#5A6478"
    private const val GREEN = "#1E6B34"
    private const val RED = "#C8102E"
    private const val TOTAL = 35f

    private class Row(val name: List<String>, val also: List<String>, val height: Float, val cells: List<Triple<String, String, Boolean>>)

    fun make(ctx: Context, o: JSONObject): PdfDocument {
        fun font(w: Int) = Typeface.createFromAsset(ctx.assets, "www/fonts/Inter-$w.ttf")
        val regular = font(400)
        val semi = font(600)
        val bold = font(700)
        val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)
        fun width(s: String, size: Float, face: Typeface): Float { p.typeface = face; p.textSize = size; return p.measureText(s) }

        /* long names go on to the next line, so nobody's name is cut */
        fun wrap(s: String, size: Float, face: Typeface): List<String> {
            val out = mutableListOf<String>()
            var line = ""
            for (word in s.trim().split(Regex("\\s+"))) {
                var w = word
                while (width(w, size, face) > NAME && w.length > 1) {
                    if (line.isNotEmpty()) { out.add(line); line = "" }
                    var n = w.length
                    while (n > 1 && width(w.substring(0, n), size, face) > NAME) n--
                    out.add(w.substring(0, n)); w = w.substring(n)
                }
                val next = if (line.isEmpty()) w else "$line $w"
                if (width(next, size, face) <= NAME) line = next else { out.add(line); line = w }
            }
            if (line.isNotEmpty()) out.add(line)
            return out
        }
        fun fit(s: String, size: Float, face: Typeface, max: Float): String {
            if (width(s, size, face) <= max) return s
            var n = s.length
            while (n > 1 && width(s.substring(0, n).trim() + "\u2026", size, face) > max) n--
            return s.substring(0, n).trim() + "\u2026"
        }

        /* first lay everything out, page by page; the page count is only known at the end */
        val pages = mutableListOf<MutableList<(Canvas) -> Unit>>()
        fun put(f: (Canvas) -> Unit) { pages.last().add(f) }
        fun text(s: String, x: Float, base: Float, size: Float, face: Typeface, color: String, right: Boolean = false) = put { c ->
            p.style = Paint.Style.FILL; p.typeface = face; p.textSize = size; p.color = Color.parseColor(color)
            p.textAlign = if (right) Paint.Align.RIGHT else Paint.Align.LEFT
            c.drawText(s, x, base, p)
        }
        fun line(y: Float, h: Float, color: String) = put { c -> p.style = Paint.Style.FILL; p.color = Color.parseColor(color); c.drawRect(LEFT, y, RIGHT, y + h, p) }

        val venue = o.getString("venue")
        val range = o.getString("range")
        var y = 0f
        fun newPage() {
            pages.add(mutableListOf())
            if (pages.size == 1) {
                text("Venue Report", LEFT, 69f, 26f, bold, INK)
                text(fit(venue, 15f, semi, 370f), LEFT, 96f, 15f, semi, "#3D4A63")
                text(range, RIGHT, 96f, 15f, semi, "#3D4A63", true)
                line(114f, 3f, RED)
                y = 137f
            } else {
                text(fit(venue, 12f, semi, 370f), LEFT, 56f, 12f, semi, "#3D4A63")
                text(range, RIGHT, 56f, 12f, semi, "#3D4A63", true)
                line(69f, 1.5f, RED)
                y = 90.5f
            }
        }

        fun box(x: Float, w: Float, title: String, big: String, l: String, a: Int, lc: String, r: String, b: Int, rc: String) {
            val top = y
            put { c -> p.style = Paint.Style.STROKE; p.strokeWidth = 1f; p.color = Color.parseColor("#E2E5EC"); c.drawRoundRect(RectF(x + .5f, top + .5f, x + w - .5f, top + 90.5f), 10f, 10f, p) }
            text(title, x + 13, top + 27.5f, 12.5f, bold, INK)
            if (big.isNotEmpty()) text(big, x + w - 13, top + 29.5f, 18f, bold, INK, true)
            put { c ->
                p.style = Paint.Style.FILL
                val bar = RectF(x + 13, top + 47, x + w - 13, top + 57)
                val gap = if (a > 0 && b > 0) 2f else 0f
                val mid = bar.left + (bar.width() - gap) * a / maxOf(1, a + b)
                c.save()
                c.clipPath(Path().apply { addRoundRect(bar, 5f, 5f, Path.Direction.CW) })
                if (a > 0) { p.color = Color.parseColor(lc); c.drawRect(bar.left, bar.top, mid, bar.bottom, p) }
                if (b > 0) { p.color = Color.parseColor(rc); c.drawRect(mid + gap, bar.top, bar.right, bar.bottom, p) }
                c.restore()
            }
            text("$l $a", x + 13, top + 75, 11.5f, semi, lc)
            text("$r $b", x + w - 13, top + 75, 11.5f, semi, rc, true)
        }

        val monthly = o.getJSONArray("monthly")
        val credit = o.getJSONArray("credit")
        newPage()
        box(LEFT, 243.5f, "Students", o.getInt("count").toString(), "Monthly", monthly.length(), INK, "Credit", credit.length(), "#66728F")
        if (monthly.length() > 0) box(LEFT + 255.5f, 243.5f, "Monthly payment", "", "Paid", o.getInt("paid"), GREEN, "Unpaid", monthly.length() - o.getInt("paid"), RED)
        y += 111f

        fun row(r: JSONObject, cells: List<Triple<String, String, Boolean>>): Row {
            val name = wrap(r.getString("name"), 12.5f, semi)
            val also = if (r.getString("also").isEmpty()) emptyList() else wrap("Also " + r.getString("also"), 10.5f, semi)
            return Row(name, also, 30f + (name.size - 1) * 15f + (if (also.isEmpty()) 0f else 2f + also.size * 13f), cells)
        }
        fun rows(a: JSONArray, cells: (JSONObject) -> List<Triple<String, String, Boolean>>) = (0 until a.length()).map { row(a.getJSONObject(it), cells(a.getJSONObject(it))) }

        /* column titles come again on every page, a row is never split, and the total stays with the last student */
        fun table(heading: String, titles: List<String>, list: List<Row>, total: String?) {
            fun head() {
                titles.forEachIndexed { i, t -> val last = i == titles.size - 1; text(t, if (last) COLS[4] else COLS[i], y + 17.5f, 11f, semi, GREY, last) }
                line(y + 27.5f, 1f, "#B9C0CE"); y += 28.5f
            }
            fun need(i: Int) = list[i].height + if (i == list.size - 1 && total != null) TOTAL else 0f
            val top = if (heading.isEmpty()) 0f else 21f
            if (y + top + 28.5f + need(0) > BOTTOM) newPage()
            if (heading.isNotEmpty()) { text(heading, LEFT, y + 13.5f, 14f, bold, INK); y += top }
            head()
            list.forEachIndexed { i, r ->
                if (y + need(i) > BOTTOM) { newPage(); head() }
                r.name.forEachIndexed { n, s -> text(s, COLS[0], y + 19f + n * 15f, 12.5f, semi, INK) }
                r.also.forEachIndexed { n, s -> text(s, COLS[0], y + 19f + (r.name.size - 1) * 15f + 15f + n * 13f, 10.5f, semi, GREY) }
                val base = y + (r.height - 1f) / 2f + 4.5f
                r.cells.forEachIndexed { n, c -> val last = n == r.cells.size - 1; text(c.first, if (last) COLS[4] else COLS[n + 1], base, 12.5f, if (c.third) semi else regular, c.second, last) }
                line(y + r.height - 1f, 1f, "#E2E5EC")
                y += r.height
            }
            if (total != null) { text("Total credits used", COLS[0], y + 22f, 12.5f, bold, INK); text(total, COLS[4], y + 22.5f, 14f, bold, INK, true); y += TOTAL }
            y += 20f
        }
        if (monthly.length() > 0) table("", listOf("Student", "Present", "Absent", "Paid", "Amount"), rows(monthly) { r ->
            val paid = r.getBoolean("paid")
            listOf(Triple(r.getInt("present").toString(), INK, false), Triple(r.getInt("absent").toString(), INK, false),
                Triple(if (paid) "Paid" else "Unpaid", if (paid) GREEN else RED, true), Triple(if (paid) r.getString("amount") else "-", INK, true))
        }, null)
        if (credit.length() > 0) table("Credit", listOf("Student", "Present", "Absent", "Credits used"), rows(credit) { r ->
            listOf(Triple(r.getInt("present").toString(), INK, false), Triple(r.getInt("absent").toString(), INK, false), Triple(r.getInt("used").toString(), INK, true))
        }, o.getInt("used").toString())

        val doc = PdfDocument()
        pages.forEachIndexed { n, list ->
            val page = doc.startPage(PdfDocument.PageInfo.Builder(W, H, n + 1).create())
            page.canvas.drawColor(Color.WHITE)
            list.forEach { it(page.canvas) }
            p.style = Paint.Style.FILL; p.typeface = regular; p.textSize = 10.5f; p.color = Color.parseColor(GREY); p.textAlign = Paint.Align.RIGHT
            page.canvas.drawText("Generated ${o.getString("generated")} \u00B7 Page ${n + 1} of ${pages.size}", RIGHT, 795f, p)
            doc.finishPage(page)
        }
        return doc
    }
}
