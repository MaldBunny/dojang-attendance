package com.dojang.attendance

import org.json.JSONArray
import org.json.JSONObject

/** Locks the IC of every student row on its way to the Sheet, and opens it on the way back. */
object IcRows {
    private const val IC = "IC No."

    private fun rows(ops: JSONArray) = (0 until ops.length()).map { ops.getJSONObject(it) }
        .filter { it.optString("sheet") == "Students" && it.optJSONObject("row")?.has(IC) == true }

    fun needKey(ops: JSONArray) = rows(ops).any { it.getJSONObject("row").getString(IC).isNotEmpty() }

    /** Without a key the IC is left out, so it is never sent readable. */
    fun lock(ops: JSONArray, key: ByteArray?) = rows(ops).forEach {
        val row = it.getJSONObject("row")
        val ic = row.getString(IC)
        if (ic.isEmpty()) return@forEach
        if (key == null) row.remove(IC) else row.put(IC, IcLock.seal(key, it.getString("id"), ic))
    }

    fun open(answer: JSONObject, key: ByteArray?) {
        val list = answer.optJSONObject("data")?.optJSONArray("Students") ?: return
        for (i in 0 until list.length()) {
            val r = list.getJSONObject(i)
            if (!r.has(IC)) continue
            val cell = r.get(IC)
            val text = (if (cell is Number) cell.toLong().toString() else cell.toString()).trim()
            val digits = text.filter { it.isDigit() }
            when {
                text.isEmpty() -> r.put(IC, "")
                // typed into the Sheet by hand; the Sheet drops zeros at the front of a number
                Regex("[0-9 -]+").matches(text) && digits.length in 9..12 -> r.put(IC, digits.padStart(12, '0')).put("IC typed", true)
                else -> r.put(IC, key?.let { IcLock.open(it, r.optString("Student ID"), text) } ?: JSONObject.NULL)
            }
        }
    }
}
