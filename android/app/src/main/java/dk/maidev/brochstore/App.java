package dk.maidev.brochstore;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;

public class App extends Application {
    static final String CHANNEL = "updates";

    @Override
    public void onCreate() {
        super.onCreate();
        channel(this);
        UpdateWorker.schedule(this);
    }

    /** Creating it again only updates name and description, e.g. after the language changed. */
    static void channel(android.content.Context c) {
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Updates", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription(Store.t(c, "Wenn ein Update einen Tipp von dir braucht", "When an update needs a tap from you"));
        c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }
}
