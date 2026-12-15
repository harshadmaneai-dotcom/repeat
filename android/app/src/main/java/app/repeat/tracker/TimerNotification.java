package app.repeat.tracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.Locale;

/**
 * Builds the two timer notifications. The countdown notification lets Android draw the
 * remaining time itself, so it keeps ticking when the app is not running.
 */
final class TimerNotification {

    static final String CHANNEL_TIMER = "meditation_timer";
    static final String CHANNEL_ALARM = "meditation_alarm";
    static final int ID_TIMER = 7101;
    static final int ID_ALARM = 7102;
    static final int ID_ALARM_FALLBACK = 7103;

    private static final String DEEP_LINK = "kivo://meditation/session";
    private static final int REQUEST_OPEN = 7200;
    private static final int REQUEST_STOP = 7201;

    private TimerNotification() {}

    static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        if (manager.getNotificationChannel(CHANNEL_TIMER) == null) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_TIMER,
                "Meditation countdown",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Shows the time left in a meditation session.");
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }

        if (manager.getNotificationChannel(CHANNEL_ALARM) == null) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ALARM,
                "Meditation alarm",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Rings when a meditation session finishes.");
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            AudioAttributes attributes = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            channel.setSound(Settings.System.DEFAULT_ALARM_ALERT_URI, attributes);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[] { 0, 500, 250, 500, 250, 800 });
            manager.createNotificationChannel(channel);
        }
    }

    /** Tapping any timer notification opens Kivo on the meditation page. */
    static PendingIntent openApp(Context context) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(DEEP_LINK));
        intent.setClass(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, REQUEST_OPEN, intent, flags);
    }

    private static int immutableFlags() {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return flags;
    }

    /** "09:42" or "1:09:42", rounded up so it never shows zero while time is left. */
    static String clock(long remainingMs) {
        long total = (Math.max(0, remainingMs) + 999) / 1000;
        long hours = total / 3600;
        long minutes = (total % 3600) / 60;
        long seconds = total % 60;
        if (hours > 0) return String.format(Locale.US, "%d:%02d:%02d", hours, minutes, seconds);
        return String.format(Locale.US, "%02d:%02d", minutes, seconds);
    }

    static Notification countdown(Context context, long endAtMs, long remainingMs, boolean paused) {
        ensureChannels(context);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_TIMER)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentIntent(openApp(context))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW);

        if (paused) {
            builder
                .setContentTitle("Meditation paused")
                .setContentText(clock(remainingMs) + " left · tap to resume")
                .setShowWhen(false)
                .setUsesChronometer(false);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            builder
                .setContentTitle("Meditation in progress")
                .setContentText("Time left")
                .setWhen(endAtMs)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(true);
        } else {
            builder
                .setContentTitle("Meditation in progress")
                .setContentText(clock(remainingMs) + " left")
                .setShowWhen(false)
                .setUsesChronometer(false);
        }

        return builder.build();
    }

    static void showCountdown(Context context, Notification notification) {
        try {
            NotificationManagerCompat.from(context).notify(ID_TIMER, notification);
        } catch (SecurityException error) {
            // Notifications are blocked. The in-app countdown still runs.
        }
    }

    static void cancelCountdown(Context context) {
        try {
            NotificationManagerCompat.from(context).cancel(ID_TIMER);
        } catch (Exception ignored) {
            // Nothing posted.
        }
    }

    static Notification alarm(Context context) {
        ensureChannels(context);
        Intent stop = new Intent(context, MeditationAlarmService.class).setAction(MeditationAlarmService.ACTION_STOP);
        PendingIntent stopIntent = PendingIntent.getService(context, REQUEST_STOP, stop, immutableFlags());
        return new NotificationCompat.Builder(context, CHANNEL_ALARM)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentTitle("Meditation complete")
            .setContentText("Your session is finished. Tap to open Kivo.")
            .setContentIntent(openApp(context))
            .setFullScreenIntent(openApp(context), true)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .addAction(0, "Dismiss alarm", stopIntent)
            .build();
    }

    /** Used when Android refuses to start the alarm service. */
    static void postAlarmFallback(Context context) {
        ensureChannels(context);
        Notification notification = new NotificationCompat.Builder(context, CHANNEL_ALARM)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentTitle("Meditation complete")
            .setContentText("Your session is finished. Tap to open Kivo.")
            .setContentIntent(openApp(context))
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setAutoCancel(true)
            .build();
        try {
            NotificationManagerCompat.from(context).notify(ID_ALARM_FALLBACK, notification);
        } catch (SecurityException error) {
            // Notifications are blocked.
        }
    }

    static void cancelAlarm(Context context) {
        try {
            NotificationManagerCompat.from(context).cancel(ID_ALARM);
            NotificationManagerCompat.from(context).cancel(ID_ALARM_FALLBACK);
        } catch (Exception ignored) {
            // Nothing posted.
        }
    }
}
