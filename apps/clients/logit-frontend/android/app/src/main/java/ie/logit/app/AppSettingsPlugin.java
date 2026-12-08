package ie.logit.app;

import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.provider.Settings;
import android.view.View;
import android.webkit.WebView;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Small native bits the web layer needs: Android's notification settings for LogIt (after a "no",
 * the only way to turn them back on), and the window colour behind the system bars.
 */
@CapacitorPlugin(name = "AppSettings")
public class AppSettingsPlugin extends Plugin {

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName())
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
        } catch (Exception e) {
            // Some phones lack that page: the app's own settings page has the switch too.
            getContext().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                android.net.Uri.fromParts("package", getContext().getPackageName(), null))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
        call.resolve();
    }

    /**
     * The colour behind the status and navigation bars, which the page doesn't paint (on Android 15+
     * Capacitor pads the WebView clear of them, and the padding shows the WebView's own background):
     * launcher black under the splash (MainActivity), then the app's own (lib/platform/nativeShell.ts).
     */
    @PluginMethod
    public void setWindowBackground(PluginCall call) {
        String color = call.getString("color");
        int c;
        try {
            c = Color.parseColor(color);
        } catch (Exception e) {
            call.reject("Not a colour: " + color);
            return;
        }
        getActivity().runOnUiThread(() -> paintBehindBars(getActivity(), getBridge().getWebView(), c));
        call.resolve();
    }

    static void paintBehindBars(android.app.Activity activity, WebView webView, int color) {
        activity.getWindow().setBackgroundDrawable(new ColorDrawable(color));
        webView.setBackgroundColor(color);
        if (webView.getParent() instanceof View) ((View) webView.getParent()).setBackgroundColor(color);
    }
}
