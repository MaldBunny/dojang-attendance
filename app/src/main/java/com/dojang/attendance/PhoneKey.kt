package com.dojang.attendance

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.security.KeyStore
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Keeps IC numbers locked in the app's own file. The key is guarded by Android's Keystore and never leaves this phone. */
class PhoneKey(ctx: Context) {
    private val prefs = ctx.getSharedPreferences("phone", Context.MODE_PRIVATE)
    private val key: ByteArray? by lazy { try { read() ?: make() } catch (_: Exception) { try { make() } catch (_: Exception) { null } } }

    /** If this phone's Keystore is broken the number is stored as it is, inside the app's private storage. */
    fun hide(ic: String): String = key?.let { IcLock.seal(it, "phone", ic) } ?: ic

    fun unhide(text: String): String = if (text.startsWith("IC1.")) key?.let { IcLock.open(it, "phone", text) }.orEmpty() else text

    private fun store() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun read(): ByteArray? {
        val b = Base64.getDecoder().decode(prefs.getString("k", null) ?: return null)
        val guard = store().getKey("ic", null) as? SecretKey ?: return null
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, guard, GCMParameterSpec(128, b, 0, 12))
        return c.doFinal(b, 12, b.size - 12)
    }

    private fun make(): ByteArray {
        val g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        g.init(KeyGenParameterSpec.Builder("ic", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, g.generateKey())
        val k = ByteArray(32).also { SecureRandom().nextBytes(it) }
        prefs.edit().putString("k", Base64.getEncoder().encodeToString(c.iv + c.doFinal(k))).commit()
        return k
    }
}
