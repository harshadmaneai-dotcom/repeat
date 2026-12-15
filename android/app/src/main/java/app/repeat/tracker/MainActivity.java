package app.repeat.tracker;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RepeatUpdaterPlugin.class);
        registerPlugin(MeditationTimerPlugin.class);
        super.onCreate(savedInstanceState);

        // Android 15 draws the app edge to edge. The strips behind the status bar and the
        // gesture bar show the window background, so match it to the app shell colour.
        // The contrast scrim would lighten it again, so turn that off too.
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.parseColor("#151517")));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
    }
}
