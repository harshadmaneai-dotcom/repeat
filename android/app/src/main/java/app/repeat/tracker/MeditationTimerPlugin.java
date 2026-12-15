package app.repeat.tracker;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Keeps one countdown notification and one exact alarm in step with the in-app timer.
 * Every call first cancels the pending alarm, so a paused or cancelled session can
 * never leave an alarm behind.
 */
@CapacitorPlugin(name = "MeditationTimer")
public class MeditationTimerPlugin extends Plugin {

    private static final int ALARM_REQUEST_CODE = 7100;
    private static final String FIRE_ACTION = "app.repeat.tracker.action.FIRE_ALARM";

    @PluginMethod
    public void sync(PluginCall call) {
        Context context = getContext();
        boolean countdown = Boolean.TRUE.equals(call.getBoolean("countdown", false));
        boolean paused = Boolean.TRUE.equals(call.getBoolean("paused", false));
        boolean alarm = Boolean.TRUE.equals(call.getBoolean("alarm", false));
        Long endAtMs = call.getLong("endAtMs");
        Long remainingMs = call.getLong("remainingMs");

        cancelAlarm(context);
        TimerNotification.ensureChannels(context);

        if (countdown) {
            long left = remainingMs == null ? 0L : Math.max(0L, remainingMs);
            long end = endAtMs == null ? System.currentTimeMillis() + left : endAtMs;
            TimerNotification.showCountdown(context, TimerNotification.countdown(context, end, left, paused));
        } else {
            TimerNotification.cancelCountdown(context);
        }

        boolean exact = true;
        if (alarm && !paused && endAtMs != null && endAtMs > System.currentTimeMillis()) {
            exact = scheduleAlarm(context, endAtMs);
        }

        JSObject result = new JSObject();
        result.put("exactAlarm", exact);
        result.put("notifications", areNotificationsEnabled(context));
        call.resolve(result);
    }

    private boolean scheduleAlarm(Context context, long endAtMs) {
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager == null) return false;
        PendingIntent pending = alarmIntent(context);
        manager.cancel(pending);

        boolean exact = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                exact = manager.canScheduleExactAlarms();
            } catch (Exception error) {
                exact = false;
            }
        }

        if (exact) {
            try {
                manager.setAlarmClock(new AlarmManager.AlarmClockInfo(endAtMs, TimerNotification.openApp(context)), pending);
                return true;
            } catch (SecurityException error) {
                exact = false;
            }
        }

        try {
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAtMs, pending);
        } catch (SecurityException error) {
            return false;
        }
        return exact;
    }

    private PendingIntent alarmIntent(Context context) {
        Intent intent = new Intent(context, MeditationAlarmReceiver.class).setAction(FIRE_ACTION);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(context, ALARM_REQUEST_CODE, intent, flags);
    }

    private void cancelAlarm(Context context) {
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager == null) return;
        try {
            manager.cancel(alarmIntent(context));
        } catch (Exception ignored) {
            // No alarm was set.
        }
    }

    /** Stops a ringing alarm and clears its notification. */
    @PluginMethod
    public void stopAlarm(PluginCall call) {
        Context context = getContext();
        cancelAlarm(context);
        TimerNotification.cancelAlarm(context);
        Intent stop = new Intent(context, MeditationAlarmService.class).setAction(MeditationAlarmService.ACTION_STOP);
        try {
            context.startService(stop);
        } catch (Exception error) {
            // The service was not running, so there is nothing left to stop.
        }
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context context = getContext();
        JSObject result = new JSObject();
        result.put("notifications", areNotificationsEnabled(context));
        result.put("exactAlarm", canScheduleExact(context));
        result.put("battery", isIgnoringBatteryOptimizations(context));
        result.put("fullScreen", canUseFullScreen(context));
        result.put("ringing", MeditationAlarmService.isRinging());
        call.resolve(result);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Context context = getContext();
        String target = call.getString("target", "notifications");
        Intent intent;
        if ("exactAlarm".equals(target) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            intent = new Intent(
                Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                Uri.parse("package:" + context.getPackageName())
            );
        } else if ("battery".equals(target)) {
            intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
        } else if ("fullScreen".equals(target) && Build.VERSION.SDK_INT >= 34) {
            intent = new Intent(
                Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                Uri.parse("package:" + context.getPackageName())
            );
        } else {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        try {
            context.startActivity(intent);
            call.resolve();
            return;
        } catch (Exception error) {
            // Fall through to the app details screen, which every Android version has.
        }

        Intent details = new Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.parse("package:" + context.getPackageName())
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            context.startActivity(details);
            call.resolve();
        } catch (Exception error) {
            call.reject("The settings screen could not be opened.");
        }
    }

    private static boolean areNotificationsEnabled(Context context) {
        try {
            return NotificationManagerCompat.from(context).areNotificationsEnabled();
        } catch (Exception error) {
            return false;
        }
    }

    private static boolean canScheduleExact(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        try {
            return manager != null && manager.canScheduleExactAlarms();
        } catch (Exception error) {
            return false;
        }
    }

    private static boolean isIgnoringBatteryOptimizations(Context context) {
        PowerManager manager = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        try {
            return manager != null && manager.isIgnoringBatteryOptimizations(context.getPackageName());
        } catch (Exception error) {
            return false;
        }
    }

    private static boolean canUseFullScreen(Context context) {
        if (Build.VERSION.SDK_INT < 34) return true;
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        try {
            return manager != null && manager.canUseFullScreenIntent();
        } catch (Exception error) {
            return false;
        }
    }
}
