package app.repeat.tracker;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Sends the keyboard overlap to the web layer so modals can stay above the IME. */
@CapacitorPlugin(name = "KeyboardInset")
public class KeyboardInsetPlugin extends Plugin {
    private static KeyboardInsetPlugin instance;
    private static int currentInset = 0;

    @Override
    public void load() {
        instance = this;
    }

    @PluginMethod
    public void getInset(PluginCall call) {
        JSObject result = new JSObject();
        result.put("inset", currentInset);
        call.resolve(result);
    }

    public static void updateInset(int inset) {
        int clean = Math.max(0, inset);
        if (clean == currentInset) return;
        currentInset = clean;
        if (instance == null) return;
        JSObject data = new JSObject();
        data.put("inset", clean);
        instance.notifyListeners("change", data, true);
    }
}
