package app.repeat.tracker;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.content.ContextCompat;

/**
 * Woken by the exact alarm. Starts the ringing service, so the alarm works with the
 * app closed, the screen off and the phone locked.
 */
public class MeditationAlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        TimerNotification.cancelCountdown(context);
        Intent service = new Intent(context, MeditationAlarmService.class)
            .setAction(MeditationAlarmService.ACTION_START);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(context, service);
            } else {
                context.startService(service);
            }
        } catch (Exception error) {
            // Android can refuse a background start. The notification still tells the user.
            TimerNotification.postAlarmFallback(context);
        }
    }
}
