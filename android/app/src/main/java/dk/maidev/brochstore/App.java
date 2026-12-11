package dk.maidev.brochstore;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;

public class App extends Application {
    static final String CHANNEL = "updates";

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Updates", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Wenn ein Update einen Tipp von dir braucht");
        getSystemService(NotificationManager.class).createNotificationChannel(ch);
        UpdateWorker.schedule(this);
    }
}
