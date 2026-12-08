package app.repeat.tracker;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "RepeatUpdater")
public class RepeatUpdaterPlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private int pendingVersionCode = -1;
    private String pendingVersionName = null;

    private static String hex(byte[] bytes) {
        StringBuilder builder = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) {
            builder.append(String.format("%02x", value));
        }
        return builder.toString();
    }

    private static String safeName(String name) {
        String cleaned = name == null ? "repeat-update.apk" : name.replaceAll("[^A-Za-z0-9._-]", "_");
        if (!cleaned.toLowerCase().endsWith(".apk")) cleaned = cleaned + ".apk";
        return cleaned;
    }

    @PluginMethod
    public void getInstalledInfo(PluginCall call) {
        try {
            Context context = getContext();
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            JSObject result = new JSObject();
            result.put("versionName", info.versionName);
            result.put("versionCode", PackageInfoCompat.getLongVersionCode(info));
            result.put("packageName", context.getPackageName());
            call.resolve(result);
        } catch (Exception error) {
            call.reject("The installed app version could not be read.");
        }
    }

    /** First signing certificate of a package, read straight from its PackageInfo. */
    private static byte[] firstCertificate(PackageInfo info) {
        if (info == null) return null;
        Signature[] signatures;
        if (Build.VERSION.SDK_INT >= 28) {
            if (info.signingInfo == null) return null;
            signatures = info.signingInfo.hasMultipleSigners()
                ? info.signingInfo.getApkContentsSigners()
                : info.signingInfo.getSigningCertificateHistory();
        } else {
            signatures = info.signatures;
        }
        if (signatures == null || signatures.length == 0) return null;
        return signatures[0].toByteArray();
    }

    private boolean signaturesMatch(PackageManager manager, File apk) {
        try {
            int flags = Build.VERSION.SDK_INT >= 28
                ? PackageManager.GET_SIGNING_CERTIFICATES
                : PackageManager.GET_SIGNATURES;
            PackageInfo archive = manager.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
            PackageInfo installed = manager.getPackageInfo(getContext().getPackageName(), flags);
            byte[] archiveCertificate = firstCertificate(archive);
            byte[] installedCertificate = firstCertificate(installed);
            if (archiveCertificate == null || installedCertificate == null) return false;
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return hex(digest.digest(archiveCertificate)).equals(hex(digest.digest(installedCertificate)));
        } catch (Exception error) {
            return false;
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String url = call.getString("url");
        final String sha256 = call.getString("sha256");
        final String fileName = call.getString("fileName");
        if (url == null || sha256 == null || sha256.isEmpty() || fileName == null) {
            call.reject("The update is missing a URL, checksum or file name.");
            return;
        }
        final Context context = getContext();
        if (Build.VERSION.SDK_INT >= 26 && !context.getPackageManager().canRequestPackageInstalls()) {
            Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + context.getPackageName()));
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(settings);
            call.reject("Allow Repeat to install unknown apps, then try again.");
            return;
        }
        executor.execute(() -> {
            HttpURLConnection connection = null;
            File target = new File(context.getCacheDir(), safeName(fileName));
            try {
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setInstanceFollowRedirects(true);
                connection.setConnectTimeout(20000);
                connection.setReadTimeout(60000);
                connection.setRequestProperty("User-Agent", "Repeat-Updater");
                int status = connection.getResponseCode();
                if (status != 200) {
                    call.reject("The update download failed with HTTP " + status + ".");
                    return;
                }
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(target)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        digest.update(buffer, 0, read);
                        output.write(buffer, 0, read);
                    }
                }
                if (!hex(digest.digest()).equalsIgnoreCase(sha256)) {
                    target.delete();
                    call.reject("The download did not match its checksum. Nothing was installed.");
                    return;
                }
                PackageManager manager = context.getPackageManager();
                PackageInfo archive = manager.getPackageArchiveInfo(target.getAbsolutePath(), 0);
                if (archive == null || !context.getPackageName().equals(archive.packageName)) {
                    target.delete();
                    call.reject("That file is not a Repeat APK.");
                    return;
                }
                if (!signaturesMatch(manager, target)) {
                    target.delete();
                    call.reject("The update is signed with a different key and cannot be installed over Repeat.");
                    return;
                }
                pendingVersionCode = archive.versionCode;
                pendingVersionName = archive.versionName;
                Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", target);
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(uri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().runOnUiThread(() -> startActivityForResult(call, intent, "handleInstallResult"));
            } catch (Exception error) {
                target.delete();
                call.reject(error.getMessage() == null ? "The update could not be downloaded." : error.getMessage());
            } finally {
                if (connection != null) connection.disconnect();
            }
        });
    }

    @ActivityCallback
    private void handleInstallResult(PluginCall call, ActivityResult result) {
        JSObject response = new JSObject();
        try {
            PackageInfo installed = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            boolean changed = installed.versionCode != pendingVersionCode || !String.valueOf(installed.versionName).equals(pendingVersionName);
            if (changed) {
                response.put("status", "started");
                response.put("message", "Installed version " + installed.versionName + ". Repeat will restart with your data intact.");
            } else {
                response.put("status", "failed");
                response.put("message", "The update was not applied. You are still on version " + installed.versionName + ".");
            }
        } catch (Exception error) {
            response.put("status", "failed");
            response.put("message", "The installed version could not be verified.");
        }
        if (call != null) call.resolve(response);
    }
}
