# Pfännchen-Parlament

Eine Website für den gemeinsamen Raclette-Abend: Alle wählen ihre Pfännchen, und aus den Antworten entstehen Rezepte, Einkaufsliste und Speisekarte für die ganze Runde.

Die Seite ist statisch und braucht weder Server noch Datenbank. Jede Auswahl steckt im verschickten Link oder in der Datei. Gespeichert wird nur im Browser der jeweiligen Person.

## Veröffentlichen

1. Den Branch nach `main` übernehmen.
2. Auf GitHub unter **Settings → Pages** als Quelle **Deploy from a branch**, dann `main` und `/ (root)` wählen.
3. Nach kurzer Zeit ist die Seite unter `https://yourdarwinevo.github.io/Raclette-O-Mat/` erreichbar.

Wenn sich die Adresse ändert, muss in `index.html` nur `og:image` angepasst werden (Vorschaubild im Messenger).

## Rezept ergänzen

Rezepte stehen in `data/rezepte.json`, Zutaten in `data/zutaten.json`. Beide lassen sich direkt auf GitHub bearbeiten. Einträge werden mit Komma getrennt, nach dem letzten steht keins.

```json
{ "id": "kaese-konklave", "name": "Käse-Konklave", "kategorie": "klassisch", "minuten": 8,
  "zutaten": { "raclettekaese": 30, "kartoffeln": 60 },
  "anleitung": "Kartoffeln ins Pfännchen legen und mit Käse überbacken." }
```

| Feld | Bedeutung |
|---|---|
| `id` | eindeutig, nur `a–z`, `0–9` und Bindestriche. **Später nicht mehr ändern**, sonst verlieren verschickte Links dieses Rezept. |
| `kategorie` | eine `id` aus der Liste `kategorien` am Anfang der Datei. Neue Kategorien trägst du dort ein. |
| `zutaten` | Kürzel aus `zutaten.json` mit der Menge **pro Pfännchen** |

Bild, Ernährungsart (vegan, vegetarisch), Allergene und Einkaufsmengen ergeben sich automatisch aus den Zutaten.

## Zutat ergänzen

```json
"gruyere": { "name": "Gruyère", "auch": ["Greyerzer"], "bereich": "Käse & Kühlregal",
  "einheit": "g", "standard": 30, "packung": { "menge": 200, "name": "Stück", "plural": "Stück" },
  "art": "vegetarisch", "enthaelt": ["Milch"], "kaese": true,
  "form": "schmelz", "farbe": "#FBEBBB", "vorbereitung": "Fein reiben." }
```

| Feld | Bedeutung |
|---|---|
| `auch` | andere Schreibweisen, damit eigene Pfännchen der Gäste erkannt werden |
| `bereich` | ein Eintrag aus der Liste `bereiche` am Anfang der Datei |
| `einheit` | `g`, `ml` oder `Stück` |
| `standard` | übliche Menge pro Pfännchen, wird für eigene Pfännchen verwendet |
| `packung` | Einkaufsgröße. Alternativ `"runden": 100` für lose Ware oder `"vorrat": true` für Gewürze |
| `art` | `vegan`, `vegetarisch`, `fisch` oder `fleisch` |
| `enthaelt` | Allergene (freiwillig) |
| `kaese` | `true`, wenn die Menge zum Käse pro Kopf zählt (freiwillig) |
| `form`, `farbe` | Aussehen im Pfännchen: `scheibe`, `wuerfel`, `streifen`, `ring`, `punkte`, `klecks` oder `schmelz` |
| `vorbereitung` | Hinweis für die Vorbereitungsliste (freiwillig) |

Fehlerhafte Einträge überspringt die Seite und nennt sie in der Browser-Konsole. `npm test` prüft beide Dateien vorab.

## Mengenberechnung

- Jede Person hat das gleiche Budget, voreingestellt sind 7 Pfännchen. Es verteilt sich auf ihre Auswahl, Favoriten zählen doppelt.
- Höchstens ein Pfännchen pro Person ist süß.
- Wer keine Rückmeldung gegeben hat, zählt mit dem Durchschnitt der Gruppe.
- Wird die ganze Auswahl einer Person gestrichen, bekommt sie Passendes aus dem Rest, abhängig von ihrer Ernährungsart.
- Jedes behaltene Rezept wird mindestens einmal eingeplant. Eingekauft wird in ganzen Packungen.

## Entwicklung

```sh
npm start   # http://localhost:8000
npm test    # Rechenlogik und Rezeptdatenbank, braucht Node 22
```

| Datei | Inhalt |
|---|---|
| `js/core.js` | Codes, Zusammenführen, Mengen, Einkaufsliste |
| `js/app.js` | Oberfläche |
| `js/bilder.js` | Pfännchen und Grill als SVG |
| `js/glas.js` | Lichtbrechung in Chrome und Edge |

Die Schriften Alfa Slab One und Barlow Semi Condensed liegen in `fonts/` und stehen unter der SIL Open Font License.
