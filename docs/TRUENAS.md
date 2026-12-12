# BrochStore auf TrueNAS einrichten

Einmal ungefähr 20 Minuten. Danach läuft alles von allein: Du veröffentlichst in Gitea eine neue Version,
und die Handys deiner Familie aktualisieren die App im Hintergrund.

```
Du: git tag v1.2.3 + push ──► Gitea Actions baut die APK ──► Gitea-Release
                                                                  │ Webhook
                                                                  ▼
Handys ◄── installieren still ◄── BrochStore-App ◄── store.maidev.dk (TrueNAS)
```

## 1. Dataset anlegen

*Datasets → Add Dataset* unter deinem Apps-Pool, z. B. `tank/apps/brochstore`.
Unter *Edit Permissions*: Benutzer **apps** (568) und Gruppe **apps** als Besitzer.
Hier liegen die APKs, Bilder und `catalog.json`. Er kann jederzeit gelöscht werden, der Store holt sich alles neu aus Gitea.

## 2. Gitea-Token für den Store

In Gitea: *Einstellungen → Anwendungen → Token generieren*.
- Name: `brochstore`
- Rechte: **repository: Read** (sonst nichts)

Den Token kopieren, das ist `GITEA_TOKEN`.

## 3. Installieren per YAML

1. *Apps → Discover Apps →* **⋮** *→ Install via YAML*, Name `brochstore`.
2. [`deploy/truenas-compose.yaml`](../deploy/truenas-compose.yaml) einfügen und die mit **ÄNDERN** markierten Werte anpassen:
   - `image` und `GITEA_URL`: deine Gitea-Adresse
   - `GITEA_TOKEN`: der Token aus Schritt 2
   - `WEBHOOK_SECRET` und `ADMIN_TOKEN`: zwei lange, zufällige Texte (z. B. aus einem Passwortmanager)
   - der Pfad `/mnt/tank/apps/brochstore`: dein Dataset aus Schritt 1
3. Speichern. Prüfen: `http://<truenas-ip>:30092` zeigt den Store.

> Das Image baut Gitea Actions beim ersten Release von BrochStore (Schritt 6). Vorher kann TrueNAS es nicht laden.
> Sagt TrueNAS beim Laden „unauthorized“: In Gitea beim Paket `brochstore` die Sichtbarkeit auf öffentlich stellen,
> oder in TrueNAS unter *Apps → Configuration → Docker Registries* deine Gitea-Adresse mit Benutzer und Token eintragen.

## 4. store.maidev.dk (Cloudflare-Tunnel, wie bei Juice)

Zero Trust → Networks → Tunnels → dein Tunnel → *Public hostname*:
`store.maidev.dk` → Service `HTTP` → `<nas-ip>:30092`.

Kein Cloudflare Access davor: Die Handys müssen den Store ohne Anmeldung erreichen.

## 5. Webhook in Gitea

Damit neue Versionen **sofort** ankommen (sonst schaut der Store alle 15 Minuten nach):

Für jedes App-Repo (oder einmal für die ganze Organisation bzw. deinen Benutzer):
*Einstellungen → Webhooks → Webhook hinzufügen → Gitea*
- Ziel-URL: `https://store.maidev.dk/api/hooks/gitea`
- HTTP-Methode: POST, Content-Type: `application/json`
- Geheimnis: derselbe Text wie `WEBHOOK_SECRET`
- Auslösen bei: *Benutzerdefinierte Events* → nur **Release**

„Test Delivery“ muss mit 200 antworten.

## 6. Gitea Actions (baut die APKs)

Gitea Actions braucht einen **Runner**, also ein Programm, das die Builds ausführt. Am einfachsten auf dem TrueNAS selbst:
1. In Gitea: *Website-Administration → Actions → Runner → Neuen Runner erstellen* → Token kopieren.
2. TrueNAS: *Discover Apps* → **Gitea Act Runner** (oder per YAML mit dem Image `gitea/act_runner`)
   mit der Gitea-Adresse und diesem Token installieren.
3. Im BrochStore-Repo unter *Einstellungen → Actions → Secrets*:
   - `BROCH_KEYSTORE_BASE64`, `BROCH_KEYSTORE_PASSWORD`: der Signierschlüssel der Store-App (siehe unten)
   - `RELEASE_TOKEN`: Gitea-Token mit Schreibrecht auf das Repo und auf Pakete

**Signierschlüssel einmal erstellen** (auf deinem PC, Java muss installiert sein):
```bash
keytool -genkeypair -v -keystore brochstore.jks -alias brochstore -keyalg RSA -keysize 4096 -validity 36500
```
```bash
base64 -w0 brochstore.jks
```
Die Ausgabe ist `BROCH_KEYSTORE_BASE64`. Die Datei `brochstore.jks` und das Passwort sicher aufheben.
**Den Schlüssel nie ändern**: Sonst können die Handys die Store-App nicht mehr aktualisieren.

Erstes Release:
```bash
git tag -a v0.1.0 -m "Erste Version" && git push origin v0.1.0
```

## 7. Prüfen

```bash
curl -s -H "Authorization: Bearer DEIN_ADMIN_TOKEN" https://store.maidev.dk/api/status
```
Zeigt die gefundenen Apps, die letzte Synchronisation und Fehler pro Repo.
Sofort neu abgleichen: dasselbe mit `-X POST https://store.maidev.dk/api/sync`.

## Familie & Freunde einrichten (einmal pro Handy)

Schick ihnen den Link **https://store.maidev.dk** und dann:
1. *App herunterladen* tippen, die Datei öffnen, „Aus dieser Quelle erlauben“, *Installieren*.
2. BrochStore öffnen und **Erlauben** tippen (damit der Store installieren darf).
3. Bei jeder App einmal *Installieren* (Android fragt einmal nach).

Ab dann: **nichts mehr.** Updates kommen im Hintergrund, auch für den Store selbst.

Apps, die schon vorher drauf waren (z. B. Juice aus dem Browser), brauchen **ein** letztes Mal einen Tipp:
BrochStore zeigt sie unter *Updates*, einmal *Aktualisieren* tippen. Danach gehören sie dem Store und laufen still.

## Gut zu wissen

- **Stille Updates gibt es ab Android 12.** Auf älteren Handys schickt der Store eine Benachrichtigung, und ein Tipp genügt.
- Ist die App gerade offen, wartet das Update (ab Android 14), bis sie geschlossen ist. So wird niemand mitten in der Benutzung rausgeworfen.
- Play Protect kann bei der **ersten** Installation einer App einmal fragen. Updates fragt es nicht mehr.
- Google will ab 2027 auch für Apps außerhalb des Play Stores bestätigte Entwickler verlangen
  (kostenloses Konto für Hobby-Entwickler). Wenn das kommt, musst du deine Signierschlüssel dort einmal anmelden.

## Bewertungen und Kommentare

Jedes Gerät kann jede App einmal bewerten (1–5 Sterne, optional Name und Kommentar) und seine Bewertung
später ändern oder löschen. Gespeichert wird alles in `reviews.json` im Datenordner; von den Geräten nur ein
Fingerabdruck, nie die Geräte-Kennung selbst.

Einen unpassenden Kommentar löschen (die `id` steht in der Liste unter `/api/apps/<paket>/reviews`):

```bash
curl -X DELETE -H "Authorization: Bearer DEIN_ADMIN_TOKEN" https://store.maidev.dk/api/apps/<paket>/reviews/<id>
```
