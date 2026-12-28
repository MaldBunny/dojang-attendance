package com.dojang.attendance
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class IcTest {
    private val hex = (0 until 32).joinToString("") { "%02x".format(it * 7 % 256) }
    private val key = IcLock.key(hex)!!
    private val other = IcLock.key("ab".repeat(32))!!
    private val ic = "140826001234"

    @Test fun lockAndOpen() {
        val a = IcLock.seal(key, "S1", ic); val b = IcLock.seal(key, "S1", ic)
        println("LOCKED $a")
        assertNotEquals(a, b)
        assertFalse(a.contains("140826"))
        assertEquals(ic, IcLock.open(key, "S1", a))
        assertNull(IcLock.open(other, "S1", a))
        assertNull(IcLock.open(key, "S2", a))
        val i = 20
        assertNull(IcLock.open(key, "S1", a.substring(0, i) + (if (a[i] == 'A') 'B' else 'A') + a.substring(i + 1)))
        assertNull(IcLock.open(key, "S1", "IC1.x")); assertNull(IcLock.open(key, "S1", "hello"))
        assertNull(IcLock.key("abc")); assertNull(IcLock.key(""))
    }
    private fun ops(v: String) = JSONArray().put(JSONObject().put("sheet", "Students").put("id", "S1").put("row", JSONObject().put("Name", "Test Kid").put("IC No.", v)))
        .put(JSONObject().put("sheet", "Students").put("id", "S9").put("row", JSONObject().put("Name", "No IC sent")))
        .put(JSONObject().put("sheet", "Payments").put("id", "P1").put("del", true))
    @Test fun rows() {
        val o = ops(ic); assertTrue(IcRows.needKey(o)); IcRows.lock(o, key)
        assertFalse(o.toString().contains(ic))
        val cell = o.getJSONObject(0).getJSONObject("row").getString("IC No.")
        val n = ops(ic); IcRows.lock(n, null); assertFalse(n.toString().contains(ic)); assertFalse(n.getJSONObject(0).getJSONObject("row").has("IC No."))
        val e = ops(""); assertFalse(IcRows.needKey(e)); IcRows.lock(e, null); assertEquals("", e.getJSONObject(0).getJSONObject("row").getString("IC No."))
        fun st(id: String, v: Any) = JSONObject().put("Student ID", id).put("IC No.", v)
        val list = JSONArray().put(st("S1", cell)).put(st("S2", cell)).put(st("S3", 80512141234L)).put(st("S4", "080512-14-1234")).put(st("S5", "")).put(st("S6", "ask mum")).put(JSONObject().put("Student ID", "S7"))
        val a = JSONObject().put("data", JSONObject().put("Students", list)); IcRows.open(a, key)
        fun got(i: Int) = list.getJSONObject(i)
        assertEquals(ic, got(0).get("IC No.")); assertTrue(got(1).isNull("IC No.")); assertEquals("080512141234", got(2).get("IC No.")); assertTrue(got(2).getBoolean("IC typed"))
        assertEquals("080512141234", got(3).get("IC No.")); assertEquals("", got(4).get("IC No.")); assertTrue(got(5).isNull("IC No.")); assertFalse(got(6).has("IC No."))
        assertTrue(a.toString().contains("\"IC No.\":null"))
        IcRows.open(JSONObject().put("ok", false), key)
    }
}
