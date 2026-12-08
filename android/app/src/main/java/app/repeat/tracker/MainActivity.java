package app.repeat.tracker;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(RepeatUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
