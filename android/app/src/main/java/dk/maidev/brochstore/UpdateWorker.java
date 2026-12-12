package dk.maidev.brochstore;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;

/** Every few hours: ask the store what is new and install it, quietly where Android allows it. */
public class UpdateWorker extends Worker {

    public UpdateWorker(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    static void schedule(Context c) {
        Constraints net = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresBatteryNotLow(true).build();
        PeriodicWorkRequest r = new PeriodicWorkRequest.Builder(UpdateWorker.class, 4, TimeUnit.HOURS)
                .setConstraints(net).setInitialDelay(15, TimeUnit.MINUTES).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("updates", ExistingPeriodicWorkPolicy.UPDATE, r);
    }

    static void runNow(Context c) {
        Constraints net = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        WorkManager.getInstance(c).enqueueUniqueWork("updates-now", ExistingWorkPolicy.REPLACE,
                new OneTimeWorkRequest.Builder(UpdateWorker.class).setConstraints(net).build());
    }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        if (!Store.autoUpdate(c) || !Store.canInstall(c)) return Result.success();
        JSONObject cat;
        try { cat = Store.fetchCatalog(); } catch (Exception e) { return Result.retry(); }

        List<JSONObject> todo = new ArrayList<>();
        JSONArray apps = cat.optJSONArray("apps");
        for (int i = 0; apps != null && i < apps.length(); i++) todo.add(apps.optJSONObject(i));
        JSONObject self = cat.optJSONObject("store");
        if (self != null) todo.add(self);                       // the store updates itself last

        boolean failed = false;
        for (JSONObject a : todo) {
            String pkg = a.optString("pkg");
            long have = Store.installedCode(c, pkg);
            long want = a.optLong("versionCode");
            if (have < 0 || have >= want || Installer.isRunning(pkg)) continue;
            String name = pkg.equals(c.getPackageName()) ? "BrochStore" : a.optString("name", pkg);
            if (Store.canUpdateQuietly(c, pkg)) {
                try {
                    Installer.installInBackground(c, pkg, Store.URL + a.optString("apk"), a.optString("sha256"), name);
                } catch (Exception e) { failed = true; }
            } else {
                // Not installed by this store yet (or Android < 12): one notification per version, one tap.
                String key = "told:" + pkg;
                if (Store.prefs(c).getLong(key, 0) < want) {
                    Store.prefs(c).edit().putLong(key, want).apply();
                    InstallReceiver.notify(c, pkg, Store.t(c, "Update für ", "Update for ") + name,
                            Store.t(c, "Tippe hier und dann auf „Aktualisieren“. Danach geht es von allein.", "Tap here, then on “Update”. After that it happens by itself."),
                            InstallReceiver.openStore(c, pkg));
                }
            }
        }
        return failed ? Result.retry() : Result.success();
    }
}
