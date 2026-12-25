package app.repeat.tracker;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsAnimationCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.util.List;

public class MainActivity extends BridgeActivity {
    private View contentView;
    private boolean edgeToEdgeKeyboardResize;
    private int appliedKeyboardPadding = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RepeatUpdaterPlugin.class);
        registerPlugin(MeditationTimerPlugin.class);
        registerPlugin(KeyboardInsetPlugin.class);
        super.onCreate(savedInstanceState);

        // Android 15 draws the app edge to edge. The strips behind the status bar and the
        // gesture bar show the window background, so match it to the app shell colour.
        // The contrast scrim would lighten it again, so turn that off too.
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.parseColor("#151517")));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }

        // Target SDK 35 enforces edge-to-edge on Android 15+. Capacitor keeps the WebView
        // clear of the system bars, but it consumes those insets before the IME arrives.
        // Older Android versions already resize the WebView with adjustResize.
        contentView = findViewById(android.R.id.content);
        edgeToEdgeKeyboardResize = Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM;
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, insets) -> {
                applyKeyboardInsets(insets, true);
                return insets;
            });
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                ViewCompat.setWindowInsetsAnimationCallback(
                    contentView,
                    new WindowInsetsAnimationCompat.Callback(WindowInsetsAnimationCompat.Callback.DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
                        @Override
                        public WindowInsetsCompat onProgress(WindowInsetsCompat insets, List<WindowInsetsAnimationCompat> runningAnimations) {
                            // Resize the native view smoothly, but do not wake the web layer every frame.
                            applyKeyboardInsets(insets, false);
                            return insets;
                        }

                        @Override
                        public void onEnd(WindowInsetsAnimationCompat animation) {
                            // Tell the web layer once the keyboard has settled.
                            KeyboardInsetPlugin.updateInset(appliedKeyboardPadding);
                        }
                    }
                );
            }
        }
    }

    private void applyKeyboardInsets(WindowInsetsCompat insets, boolean notifyWeb) {
        Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
        Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
        // The WebView already clears the navigation bar. Only the keyboard overlap beyond it
        // needs to be removed from the web viewport.
        int overlap = Math.max(0, ime.bottom - bars.bottom);
        if (edgeToEdgeKeyboardResize && contentView != null && overlap != appliedKeyboardPadding) {
            appliedKeyboardPadding = overlap;
            contentView.setPadding(
                contentView.getPaddingLeft(),
                contentView.getPaddingTop(),
                contentView.getPaddingRight(),
                overlap
            );
        }
        if (notifyWeb) KeyboardInsetPlugin.updateInset(overlap);
    }
}
