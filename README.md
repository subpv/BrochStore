# BrochStore

Ein eigener kleiner Play Store für die Apps von Familie und Freunden: **store.maidev.dk**.
Apps installieren mit einem Tipp, Updates kommen **von allein** im Hintergrund (Android 12+), wie beim Play Store.

- `server/`: Store-Server (Node 22, keine Abhängigkeiten): Webseite, Katalog-API, APK-Downloads, Gitea-Webhook
- `android/`: die BrochStore-App (Java): zeigt die Store-Seite und installiert/aktualisiert still über Androids PackageInstaller
- `branding/`: das Logo (die Taube aus Juice/Sport, mit Einkaufstüte) und alle Icon-Größen
- `deploy/truenas-compose.yaml`: Installation auf TrueNAS per YAML
- `docs/TRUENAS.md`: Einrichtung Schritt für Schritt · `docs/APPS.md`: eine App in den Store bringen

Ablauf: Tag in einem App-Repo → Gitea Actions baut die APK und hängt sie ans Release → Webhook → der Store liest
Paketname und Version aus der APK, holt Texte und Bilder aus `store/` → die Handys installieren still.
