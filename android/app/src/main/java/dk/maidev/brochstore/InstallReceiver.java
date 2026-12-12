package dk.maidev.brochstore;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;

import java.io.File;

/** Android tells us here how an install went. */
public class InstallReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String pkg = intent.getStringExtra("pkg");
        String name = intent.getStringExtra("name");
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (pkg == null) return;

        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            // Android wants a "yes" (first install, or an app this store did not install yet).
            Intent confirm = Build.VERSION.SDK_INT >= 33
                    ? intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                    : intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm == null) { done(ctx, intent, pkg); Installer.emit("failed", pkg, "message", Store.t(ctx, "Android hat abgelehnt.", "Android refused.")); return; }
            confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (MainActivity.visible) {
                ctx.startActivity(confirm);
            } else {
                // in the background we may not open a window: one notification, one tap
                done(ctx, intent, pkg);
                PendingIntent tap = PendingIntent.getActivity(ctx, pkg.hashCode(), confirm, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                notify(ctx, pkg, Store.t(ctx, "Update für ", "Update for ") + name, Store.t(ctx, "Tippe hier, um es zu installieren.", "Tap here to install it."), tap);
            }
            return;
        }

        done(ctx, intent, pkg);
        if (status == PackageInstaller.STATUS_SUCCESS) {
            ctx.getSystemService(NotificationManager.class).cancel(pkg.hashCode());
            Installer.emit("done", pkg);
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            Installer.emit("failed", pkg, "aborted", true);
        } else {
            String msg;
            switch (status) {
                case PackageInstaller.STATUS_FAILURE_CONFLICT:
                case PackageInstaller.STATUS_FAILURE_INCOMPATIBLE:
                    msg = name + Store.t(ctx, " passt nicht zur installierten Version. Deinstalliere die alte einmal, dann geht es.",
                            " doesn't match the installed version. Uninstall the old one once, then it works.");
                    break;
                case PackageInstaller.STATUS_FAILURE_STORAGE: msg = Store.t(ctx, "Zu wenig Speicher auf dem Handy.", "Not enough storage on the phone."); break;
                case PackageInstaller.STATUS_FAILURE_BLOCKED: msg = Store.t(ctx, "Das Handy hat die Installation blockiert.", "The phone blocked the installation."); break;
                default:
                    String m = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                    msg = Store.t(ctx, "Installation hat nicht geklappt", "Installation failed") + (m != null ? " (" + m + ")" : "") + ".";
            }
            Installer.emit("failed", pkg, "message", msg);
            if (intent.getBooleanExtra("background", false)) notify(ctx, pkg, name + Store.t(ctx, " wurde nicht aktualisiert", " was not updated"), msg, openStore(ctx, pkg));
        }
    }

    private static void done(Context ctx, Intent intent, String pkg) {
        Installer.finished(pkg);
        String apk = intent.getStringExtra("apk");
        if (apk != null) new File(apk).delete();
    }

    static PendingIntent openStore(Context ctx, String pkg) {
        Intent i = new Intent(ctx, MainActivity.class).putExtra("path", "/app/" + pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(ctx, pkg.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void notify(Context ctx, String pkg, String title, String text, PendingIntent tap) {
        Notification n = new Notification.Builder(ctx, App.CHANNEL)
                .setSmallIcon(R.drawable.ic_notify)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(tap)
                .setAutoCancel(true)
                .setColor(0xFFF76707)
                .build();
        try { ctx.getSystemService(NotificationManager.class).notify(pkg.hashCode(), n); } catch (SecurityException ignored) { }
    }
}
