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
 * Builds the ongoing notifications for active timers and bedtime tracking, plus
 * the alarm notification. Android draws the ticking time itself (chronometer), so
 * the time stays accurate while Kivo is in the background or the screen is locked.
 */
final class TimerNotification {

    static final String CHANNEL_TIMER = "meditation_timer";
    static final String CHANNEL_SLEEP = "sleep_tracking";
    static final String CHANNEL_ALARM = "meditation_alarm";
    static final int ID_TIMER = 7101;
    static final int ID_ALARM = 7102;
    static final int ID_ALARM_FALLBACK = 7103;
    static final int ID_SLEEP = 7104;

    private static final String OPEN_LINK_BASE = "kivo://open?path=";
    private static final int REQUEST_OPEN_TIMER = 7200;
    private static final int REQUEST_OPEN_SLEEP = 7205;
    private static final int REQUEST_OPEN_ALARM = 7206;
    private static final int REQUEST_STOP = 7201;

    private TimerNotification() {}

    static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        NotificationChannel timer = new NotificationChannel(
            CHANNEL_TIMER,
            "Active timers",
            NotificationManager.IMPORTANCE_LOW
        );
        timer.setDescription("Shows the time left or elapsed in a running session.");
        timer.setShowBadge(false);
        manager.createNotificationChannel(timer);

        NotificationChannel sleep = new NotificationChannel(
            CHANNEL_SLEEP,
            "Sleep tracking",
            NotificationManager.IMPORTANCE_LOW
        );
        sleep.setDescription("Shows the time elapsed since bedtime tracking started.");
        sleep.setShowBadge(false);
        manager.createNotificationChannel(sleep);

        NotificationChannel alarm = new NotificationChannel(
            CHANNEL_ALARM,
            "Session alarm",
            NotificationManager.IMPORTANCE_HIGH
        );
        alarm.setDescription("Rings when a countdown session finishes.");
        alarm.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        AudioAttributes attributes = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        alarm.setSound(Settings.System.DEFAULT_ALARM_ALERT_URI, attributes);
        alarm.enableVibration(true);
        alarm.setVibrationPattern(new long[] { 0, 500, 250, 500, 250, 800 });
        manager.createNotificationChannel(alarm);
    }

    private static int immutableFlags() {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return flags;
    }

    /** Tapping the notification opens Kivo at the given in-app path. */
    static PendingIntent openApp(Context context, String path, int requestCode) {
        String safePath = path == null || !path.startsWith("/") || path.startsWith("//") ? "/" : path;
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(OPEN_LINK_BASE + Uri.encode(safePath)));
        intent.setClass(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, requestCode, intent, immutableFlags());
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

    private static String cleanTitle(String title) {
        if (title == null) return "Timer";
        String trimmed = title.trim();
        return trimmed.isEmpty() ? "Timer" : trimmed;
    }

    /**
     * countdown = time left (paired with the alarm), elapsed = time since start.
     */
    static Notification timer(
        Context context,
        String kind,
        String title,
        boolean paused,
        long remainingMs,
        Long endAtMs,
        long elapsedMs,
        Long runStartedAtMs,
        String openPath
    ) {
        ensureChannels(context);
        boolean countdown = "countdown".equals(kind);
        String name = cleanTitle(title);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_TIMER)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentIntent(openApp(context, openPath, REQUEST_OPEN_TIMER))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW);

        if (paused) {
            builder
                .setContentTitle(name + " paused")
                .setContentText(countdown
                    ? clock(remainingMs) + " left · tap to resume"
                    : clock(elapsedMs) + " elapsed · tap to resume")
                .setShowWhen(false)
                .setUsesChronometer(false);
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            if (countdown) {
                long end = endAtMs != null ? endAtMs : System.currentTimeMillis() + Math.max(0L, remainingMs);
                builder
                    .setContentTitle(name)
                    .setContentText("Time left")
                    .setWhen(end)
                    .setShowWhen(true)
                    .setUsesChronometer(true)
                    .setChronometerCountDown(true);
            } else {
                long base = System.currentTimeMillis() - Math.max(0L, elapsedMs);
                builder
                    .setContentTitle(name)
                    .setContentText("Elapsed")
                    .setWhen(base)
                    .setShowWhen(true)
                    .setUsesChronometer(true)
                    .setChronometerCountDown(false);
            }
        } else {
            builder
                .setContentTitle(name)
                .setContentText(countdown ? clock(remainingMs) + " left" : clock(elapsedMs) + " elapsed")
                .setShowWhen(false)
                .setUsesChronometer(false);
        }

        return builder.build();
    }

    static void showTimer(Context context, Notification notification) {
        try {
            NotificationManagerCompat.from(context).notify(ID_TIMER, notification);
        } catch (SecurityException error) {
            // Notifications are blocked. The in-app timer still runs.
        }
    }

    static void cancelCountdown(Context context) {
        try {
            NotificationManagerCompat.from(context).cancel(ID_TIMER);
        } catch (Exception ignored) {
            // Nothing posted.
        }
    }

    static Notification sleep(Context context, long startedAtMs, String openPath) {
        ensureChannels(context);
        long start = startedAtMs > 0 ? startedAtMs : System.currentTimeMillis();
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_SLEEP)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentIntent(openApp(context, openPath, REQUEST_OPEN_SLEEP))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentTitle("Sleep tracking active");

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            builder
                .setContentText("Elapsed · tap to open")
                .setWhen(start)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(false);
        } else {
            builder
                .setContentText(clock(System.currentTimeMillis() - start) + " elapsed · tap to open")
                .setShowWhen(false)
                .setUsesChronometer(false);
        }
        return builder.build();
    }

    static void showSleep(Context context, Notification notification) {
        try {
            NotificationManagerCompat.from(context).notify(ID_SLEEP, notification);
        } catch (SecurityException error) {
            // Notifications are blocked. Bedtime tracking still runs in the app.
        }
    }

    static void cancelSleep(Context context) {
        try {
            NotificationManagerCompat.from(context).cancel(ID_SLEEP);
        } catch (Exception ignored) {
            // Nothing posted.
        }
    }

    static Notification alarm(Context context) {
        ensureChannels(context);
        Intent stop = new Intent(context, MeditationAlarmService.class).setAction(MeditationAlarmService.ACTION_STOP);
        PendingIntent stopIntent = PendingIntent.getService(context, REQUEST_STOP, stop, immutableFlags());
        PendingIntent open = openApp(context, "/meditation", REQUEST_OPEN_ALARM);
        return new NotificationCompat.Builder(context, CHANNEL_ALARM)
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentTitle("Meditation complete")
            .setContentText("Your session is finished. Tap to open Kivo.")
            .setContentIntent(open)
            .setFullScreenIntent(open, true)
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
            .setContentIntent(openApp(context, "/meditation", REQUEST_OPEN_ALARM))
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
