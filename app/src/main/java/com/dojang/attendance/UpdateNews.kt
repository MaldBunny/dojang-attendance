package com.dojang.attendance

import android.Manifest
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** "Dojang 1.0.9 is ready". The release build sends one message with the version number to every phone that has the app. */
object UpdateNews {
    const val OPEN = "open_update"
    private const val CHANNEL = "updates"

    /** Built without the Firebase settings (or on a phone without Google Play services) the app simply has no notifications. */
    fun follow(ctx: Context) {
        try {
            channel(ctx)
            if (FirebaseApp.getApps(ctx).isNotEmpty()) FirebaseMessaging.getInstance().subscribeToTopic(BuildConfig.UPDATE_TOPIC)
        } catch (_: Exception) {
        }
    }

    /** Android 13 and newer ask the coach. The app asks once only. */
    fun ask(a: Activity) {
        val prefs = a.getSharedPreferences("phone", Context.MODE_PRIVATE)
        if (Build.VERSION.SDK_INT < 33 || prefs.getBoolean("askedNotify", false)) return
        prefs.edit().putBoolean("askedNotify", true).apply()
        if (a.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) a.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 7)
    }

    private fun channel(ctx: Context) = ctx.getSystemService(NotificationManager::class.java)
        .createNotificationChannel(NotificationChannel(CHANNEL, "App updates", NotificationManager.IMPORTANCE_DEFAULT))

    fun show(ctx: Context, version: String) {
        if (!Regex("[0-9]{1,4}\\.[0-9]{1,4}\\.[0-9]{1,4}").matches(version) || !Updater.isNewer(version, BuildConfig.VERSION_NAME)) return
        channel(ctx)
        val open = Intent(ctx, MainActivity::class.java).putExtra(OPEN, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val tap = PendingIntent.getActivity(ctx, 1, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        ctx.getSystemService(NotificationManager::class.java).notify(1, NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_notify).setColor(0xFF000000.toInt()).setLargeIcon(android.graphics.BitmapFactory.decodeResource(ctx.resources, R.drawable.ic_notify_large)).setContentTitle("New update is ready").setContentText("Tap to get version $version").setContentIntent(tap).setAutoCancel(true).build())
    }
}

class PushService : FirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) { message.data["version"]?.let { UpdateNews.show(this, it) } }
}
