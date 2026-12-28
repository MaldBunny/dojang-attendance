package com.dojang.attendance

import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Locks IC numbers with AES-256-GCM. The same IC looks different every time it is locked,
 * a changed cell is refused, and a locked IC only opens for the student it was locked for.
 */
object IcLock {
    private const val MARK = "IC1."

    fun seal(key: ByteArray, owner: String, ic: String): String {
        val iv = ByteArray(12).also { SecureRandom().nextBytes(it) }
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, iv))
        c.updateAAD(owner.toByteArray())
        return MARK + Base64.getEncoder().encodeToString(iv + c.doFinal(ic.toByteArray()))
    }

    /** Null when the text was not locked by this key for this owner. */
    fun open(key: ByteArray, owner: String, text: String): String? = try {
        if (!text.startsWith(MARK)) null else {
            val b = Base64.getDecoder().decode(text.substring(MARK.length))
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, b, 0, 12))
            c.updateAAD(owner.toByteArray())
            String(c.doFinal(b, 12, b.size - 12))
        }
    } catch (_: Exception) {
        null
    }

    fun key(hex: String): ByteArray? =
        if (Regex("[0-9a-f]{64}").matches(hex)) ByteArray(32) { hex.substring(it * 2, it * 2 + 2).toInt(16).toByte() } else null
}
