# Eine App in den Store bringen

Jedes App-Repo in Gitea bekommt zwei Dinge: einen Ordner `store/` (Name, Texte, Bilder) und einen Workflow, der die APK baut.

## 1. Der Ordner `store/`

```
store/
  store.json          Name, Kurzbeschreibung, Kategorie, Farbe
  description.md      lange Beschreibung (optional)
  icon.png            512×512, das Icon im Store (optional; png, jpg, webp oder svg)
  screenshots/
    01.png            Bilder vom Handy, in der Reihenfolge der Dateinamen (max. 12)
    02.png
```

`store.json`:
```json
{
  "name": "Juice",
  "summary": "Deine Musik vom eigenen Server, auch offline.",
  "category": "Musik & Audio",
  "color": "#F76707"
}
```
- `summary`: ein Satz, steht in der Liste unter dem Namen.
- `color`: Farbe hinter dem Anfangsbuchstaben, falls es kein Icon gibt.
- `"hidden": true` versteckt die App in der Liste (z. B. noch nicht fertig).
- Englisch (optional): Der Store zeigt sich auf Deutsch oder Englisch, je nach Handy oder Wahl in den Einstellungen.
  Für englische Texte in `store.json` ergänzen: `"en": { "summary": "…", "category": "…" }` (auch `"name"` möglich)
  und eine `description.en.md` anlegen. Fehlt etwas davon, erscheint der deutsche Text.
- `"web": "https://juice.maidev.dk"` (optional): die Adresse der Web-Version der App. iPhones bekommen dann statt der APK
  eine Anleitung, wie die App als Icon auf den Home-Bildschirm kommt. Nur `https://`. Ohne `web` steht auf dem iPhone „Nur Android“.
  Damit das Icon schön aussieht und die App ohne Safari-Leisten startet, braucht die Web-Version ein Web-App-Manifest
  (`display: standalone`), ein `apple-touch-icon` (180×180 PNG) und `<meta name="apple-mobile-web-app-title">`.

`description.md` darf **fett**, Listen mit `- ` und Überschriften mit `### ` haben.

Screenshots: Auf dem Handy aufnehmen (Hochformat) und hineinlegen. Der Store nimmt immer den Stand **beim Release-Tag**.
Neue Bilder erscheinen also mit dem nächsten Release.

Ohne `store/store.json` beachtet der Store das Repo nicht (außer es steht in `STORE_REPOS`).

## 2. Workflow

[`templates/app-release.yml`](../templates/app-release.yml) nach `.gitea/workflows/store-release.yml` ins App-Repo kopieren
und die mit ÄNDERN markierten Stellen anpassen. Secrets im App-Repo:
- `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`: **derselbe Schlüssel wie bisher.** Mit einem neuen Schlüssel
  lassen sich die installierten Apps nicht mehr aktualisieren (Android verlangt dann Deinstallieren).
- `RELEASE_TOKEN`: Gitea-Token mit Schreibrecht auf das Repo.

## 3. Veröffentlichen

```bash
git tag -a v1.2.3 -m "- Neue Liedtexte
- Fehler beim Start behoben"
```
```bash
git push origin v1.2.3
```
Der Text nach `-m` erscheint im Store unter **Was ist neu**.
Für Englisch eine Zeile `English:` und darunter den englischen Text anhängen; wer den Store auf Englisch hat, sieht nur diesen Teil:
```bash
git tag -a v1.2.3 -m "- Neue Liedtexte

English:
- New lyrics"
```

Regeln:
- Die Version muss bei jedem Release **größer** werden. Aus `1.2.3` wird die Android-Nummer `10203`,
  also die mittlere und letzte Zahl jeweils unter 100 halten.
- **Sport** zählt heute anders (1000 + Build-Nummer). Das erste Release über Gitea muss deshalb **v1.1.0 oder höher** sein.
  Dann ist die neue Nummer größer als alle bisherigen.
- Juice rechnet schon so; einfach mit der nächsten Version weitermachen.

## 4. Die alten „Update verfügbar“-Banner

Juice und Sport haben ein eigenes Update-Banner (`InstallerPlugin`). Sobald BrochStore läuft, macht das doppelte Arbeit
und führt durch die vielen Klicks, die wir loswerden wollen. Nächster Schritt: In beiden Apps das Banner entfernen
oder durch „In BrochStore öffnen“ ersetzen.
