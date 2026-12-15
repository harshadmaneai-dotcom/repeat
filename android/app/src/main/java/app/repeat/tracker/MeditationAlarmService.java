package app.repeat.tracker;

import android.app.Notification;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;

/**
 * Rings the meditation alarm. It runs as a foreground service, so it keeps ringing
 * while Kivo is in the background, swiped out of Recent Apps, or the screen is off.
 */
public class MeditationAlarmService extends Service {

    static final String ACTION_START = "app.repeat.tracker.action.START_ALARM";
    static final String ACTION_STOP = "app.repeat.tracker.action.STOP_ALARM";

    /** The alarm stops by itself after this long, so it can never ring forever. */
    private static final long MAX_RING_MS = 10L * 60L * 1000L;

    private static volatile boolean ringing = false;

    static boolean isRinging() {
        return ringing;
    }

    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable safetyStop = new Runnable() {
        @Override
        public void run() {
            stopRinging();
        }
    };

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? ACTION_START : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopRinging();
            return START_NOT_STICKY;
        }

        Notification notification = TimerNotification.alarm(this);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(TimerNotification.ID_ALARM, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(TimerNotification.ID_ALARM, notification);
            }
        } catch (Exception error) {
            TimerNotification.postAlarmFallback(this);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ringing) return START_NOT_STICKY;
        ringing = true;
        playSound();
        startVibration();
        acquireWakeLock();
        handler.removeCallbacks(safetyStop);
        handler.postDelayed(safetyStop, MAX_RING_MS);
        return START_NOT_STICKY;
    }

    private void playSound() {
        stopSound();
        player = buildPlayer(Settings.System.DEFAULT_ALARM_ALERT_URI);
        if (player == null) player = buildPlayer(Settings.System.DEFAULT_RINGTONE_URI);
        if (player == null) player = buildPlayer(Settings.System.DEFAULT_NOTIFICATION_URI);
    }

    /** Prepares a looping player on the alarm stream. Starts as soon as it is ready. */
    private MediaPlayer buildPlayer(Uri uri) {
        if (uri == null) return null;
        MediaPlayer created = new MediaPlayer();
        try {
            created.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );
            created.setDataSource(this, uri);
            created.setLooping(true);
            created.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
                @Override
                public void onPrepared(MediaPlayer mediaPlayer) {
                    try {
                        mediaPlayer.start();
                    } catch (Exception ignored) {
                        // The alarm notification and the vibration still run.
                    }
                }
            });
            created.prepareAsync();
            return created;
        } catch (Exception error) {
            created.release();
            return null;
        }
    }

    private void stopSound() {
        if (player == null) return;
        try {
            if (player.isPlaying()) player.stop();
        } catch (Exception ignored) {
            // Already stopped.
        }
        try {
            player.release();
        } catch (Exception ignored) {
            // Already released.
        }
        player = null;
    }

    private void startVibration() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) vibrator.vibrate(new long[] { 0, 500, 250, 500, 250, 800 }, 0);
            return;
        }
        Vibrator modern = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (modern == null || !modern.hasVibrator()) return;
        vibrator = modern;
        modern.vibrate(VibrationEffect.createWaveform(new long[] { 0, 500, 250, 500, 250, 800 }, 0));
    }

    private void stopVibration() {
        if (vibrator == null) return;
        try {
            vibrator.cancel();
        } catch (Exception ignored) {
            // Already stopped.
        }
        vibrator = null;
    }

    private void acquireWakeLock() {
        PowerManager manager = (PowerManager) getSystemService(POWER_SERVICE);
        if (manager == null) return;
        wakeLock = manager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Kivo::MeditationAlarm");
        wakeLock.setReferenceCounted(false);
        wakeLock.acquire(MAX_RING_MS + 5000);
    }

    private void releaseWakeLock() {
        if (wakeLock == null) return;
        try {
            if (wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) {
            // Already released.
        }
        wakeLock = null;
    }

    private void stopRinging() {
        ringing = false;
        handler.removeCallbacks(safetyStop);
        stopSound();
        stopVibration();
        releaseWakeLock();
        try {
            NotificationManagerCompat.from(this).cancel(TimerNotification.ID_ALARM);
        } catch (Exception ignored) {
            // Nothing posted.
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    @Override
    public void onDestroy() {
        ringing = false;
        handler.removeCallbacks(safetyStop);
        stopSound();
        stopVibration();
        releaseWakeLock();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
