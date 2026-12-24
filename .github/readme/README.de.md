[CNB-Spiegel](https://cnb.cool/hecoococ/open-deepseek-harness-desktop)

<p align="center"><img src="../../apps/desktop/src/icon.png" width="112" alt="Open DeepSeek Harness Desktop Symbol"></p>

# Open DeepSeek Harness Desktop

<p align="center"><strong>🎉 Herzlichen Glückwunsch! Die Benutzeroberfläche dieses Projekts ist jetzt auf Deutsch verfügbar.</strong></p>

<p align="center"><strong>Die sofort einsetzbare Community-Desktopausgabe von DeepSeek Harness mit verstärkter Abhängigkeitssicherheit</strong></p>

Sprachen: [简体中文](../../README.md) · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · Deutsch · [Português](README.pt-BR.md)

> [!IMPORTANT]
>
> **[v0.4.0-alpha.1 ist verfügbar](https://github.com/flaqai/open-deepseek-harness-desktop/releases/tag/odsh-v0.4.0-alpha.1)** · [CNB](https://cnb.cool/hecoococ/open-deepseek-harness-desktop/-/releases/tag/odsh-v0.4.0-alpha.1) · [SHA256SUMS](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/SHA256SUMS)
>
> [DeepSeek Harness `dsh-v0.4.0-alpha.1`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-alpha.1) · Unterstützt DeepSeek 4.1-1017 (DeepSeek-V4.1-Flash, Update 1017).

Open DeepSeek Harness Desktop ist eine unabhängige, von der Community gepflegte Distribution von [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). Die Installer enthalten Node.js, pnpm und die Harness-Laufzeit. Modelle, Coding-Sitzungen, Ausführungsspuren, Plugins, Skills, externe Coding-Werkzeuge und IM-Bots funktionieren daher ohne vorbereitete Entwicklungsumgebung.

> [!NOTE]
>
> Dieses Repository ist kein offizielles DeepSeek-Produkt. Es befindet sich weiterhin in der Vorschau; Datenformate, Kompatibilitätsregeln und Installation können sich noch ändern.

## Neu in 0.4.0-alpha.1

- Übernimmt Upstream 0.4.0-alpha.1 mit Arbeitsbereichen für mehrere Ordner. Vor der ersten Migration werden wichtige Daten gesichert. Unterhaltungen und Anhänge können in die Sicherung aufgenommen werden.
- Die Diagnose kann bereinigte Daten exportieren oder den Reparaturassistenten im abgesicherten Modus öffnen. Die Nutzungsstatistik ist im Desktop- und Web-Client standardmäßig deaktiviert.
- Windows ARM64 ist als nativer Installer und portables ZIP verfügbar. Updates in der App behalten die aktuelle Architektur bei.

## Aktuelle Hauptfunktionen

- **Community-Einstellungen nach Maß**: per langem Drücken sortieren, zwischen Gruppen verschieben, eigene Gruppen ein- und ausklappen; den zentrierten Dialog und die Seitenleiste getrennt vergrößern oder auf Standardmaße zurücksetzen.
- **Lokale Rechtschreibprüfung und Kontextaktionen**: bearbeitbare Eingabefelder bieten Rückgängig, Wiederholen, Ausschneiden, Kopieren, Einfügen, Alles auswählen und Korrekturvorschläge. Nachrichtentext lässt sich kopieren, als offizielles Zitat hinzufügen oder in einer neuen bzw. seitlichen Unterhaltung verwenden, ohne automatisch zu senden.
- **Bildvorschauen unter Antworten**: auflösbare lokale Bildpfade in einer Antwort erscheinen darunter als Vorschaubilder; Vorschau und Anzeige im Dateimanager sind direkt erreichbar, ohne den Ausführungsverlauf zu durchsuchen.
- Playwright MCP und Chrome DevTools MCP sind enthalten und nutzen das lokal installierte Chrome oder Chromium. Computer Use verwendet die Berechtigungen des Betriebssystems.
- **9 integrierte Oberflächensprachen**: vereinfachtes Chinesisch, Englisch, Japanisch, Koreanisch, Deutsch, Französisch, Spanisch, Portugiesisch (Brasilien) und Russisch. In den Einstellungen umschaltbar, ohne zusätzliches Sprachplugin.
- KI-Unterhaltungsbereich mit einstellbarer Breite, Rundennavigation, exaktem Token-Verbrauch und Sendewarteschlange.
- Import in eine unabhängige Umgebung, direkte Freigabe eines Verzeichnisses oder sauberer Neustart.
- Plugin-Suche mit echtem Marktkatalog, Kategorien, lokalem Status und direkter Installation.
- Diagnose vor dem Start, Übungen, Quarantäne und Wiederherstellung für pnpm, Cordis und Loader.
- Scrollbare, sortierbare und dauerhaft gespeicherte Einstellungsnavigation.
- Native Distributionen und Desktop-Integration für Windows, macOS und Linux.

## KI-Unterhaltungsbereich

Abgeschlossene Antworten können Prozessinhalt und System Prompt einklappen. Breite und Schriftgröße sind einstellbar; Markdown-Tabellen skalieren mit dem Text, während kompakte Rundennavigation, exakter Token-Verbrauch pro Antwort und fortlaufende Codehervorhebung lange Unterhaltungen übersichtlich machen.

Der Verlauf zeigt Karten für abgeschlossene, abgebrochene und unterbrochene Antworten. Nicht gesendete Fragen bleiben beim Sitzungswechsel erhalten, und während einer laufenden Sitzung kann die nächste Nachricht in die Sendewarteschlange gelangen. Bilder erscheinen sofort, während Komprimierung und Upload im Hintergrund laufen; Trace-Bilder, hochgeladene lokale Dateien sowie Datei- und Sitzungsreferenzen bleiben auch nach Bearbeitung benachbarten Textes verfügbar.

## Erster Start und unabhängige Datenumgebungen

Beim ersten Start prüft der Client das offizielle Standardverzeichnis ~/.dsh. Ist es nicht vorhanden oder nicht unterstützt, kann ein anderes kompatibles Verzeichnis gewählt oder eine leere Desktop-eigene Umgebung erstellt werden.

### In eine unabhängige Umgebung importieren

Einstellungen, Zugangsdaten, Sitzungen, Workspace-Informationen, Agent-Presets, Skills und Verbindungsstatus werden kopiert, ohne die Quelle zu verändern. Profiles, node_modules, Lockfiles, Plugin-Laufzeiten, Quarantäne- und Gesundheitsdaten sowie anonyme Kennungen werden nicht übernommen. Plugins werden im Desktop-Profile neu installiert; spätere Änderungen bleiben vom offiziellen CLI/Web getrennt. Beim Import aus der offiziellen oder der Community-Version in eine neue unabhängige Umgebung werden auch Sitzungsanhänge aus `attachments/v1` kopiert. In bestehenden Verzeichnissen werden fehlende Anhänge nicht automatisch ergänzt.

### Eine Community-Desktop-Konfiguration wiederverwenden

Das offizielle ~/.dsh kann nur in eine unabhängige Umgebung importiert werden. Verzeichnisse mit der Produktidentität dieser App oder einem gültigen Datensatz einer älteren Desktop-Version können direkt wiederverwendet werden. Enthält ein alter Ordner erkennbare DSH-Daten, aber keinen dieser Nachweise, fragt die App ausdrücklich, ob er aus einer älteren Open-DeepSeek-Harness-Desktop-Version stammt. Beschädigte oder eindeutig fremde Identitätsdaten werden weiterhin abgelehnt, damit keine inkompatiblen Profiles oder Plugins unbemerkt geladen werden.

### Neu beginnen

Erstellt eine leere, unabhängige Umgebung, ohne bestehende Einstellungen, Sitzungen oder Plugins zu lesen oder zu importieren.

### Unabhängiges Datenverzeichnis frei wählen

Sowohl **In eine unabhängige Umgebung importieren** als auch **Neu beginnen** bieten vor dem Fortfahren die Wahl zwischen dem verwalteten Standard und einem leeren eigenen Ordner. Dieser Ordner wird zum unabhängigen Datenstamm des Clients; die Quelle wird weder verändert noch synchronisiert. Unter Windows können Sitzungen, Plugin-Profile und andere wachsende Daten auf D: oder einem anderen Nicht-Systemlaufwerk liegen und so C: entlasten.

Unter **Einstellungen → Allgemeine Einstellungen** können Sie die Verzeichnisauswahl erneut öffnen, um ein geprüftes Community-Desktop-Verzeichnis weiterzuverwenden, Daten zu importieren oder neu zu beginnen. Das offizielle Verzeichnis `~/.dsh` dient hier nur als Importquelle. Nach dem Neustart gilt die Auswahl. Ist `DSH_HOME` beim Start vorgegeben, ist die Schaltfläche zum Wechseln ausgeblendet.

Anschließend führt der Assistent durch Modell-API-Key, mobilen Zugriff, WeChat-/Feishu- und andere IM-Bots sowie eine optionale Codex-Verbindung. Jeder Schritt kann übersprungen und später in den Einstellungen abgeschlossen werden.

## Plugin-Suche, Installation und Aktualisierung

„Plugins erkunden“ liest den echten Plugin-Marketplace-Katalog statt einer festen Liste. Beliebte und kategorisierte Ansichten zeigen Stars, Downloads der letzten 30 Tage und den lokalen Installationsstatus. Plugins können den geschützten Direktinstallationsablauf verwenden oder im vollständigen Markt angezeigt und verwaltet werden.

Ein erfolgreicher Katalog wird 24 Stunden zwischengespeichert; Kategorien wechseln ohne erneuten vollständigen Abruf, und eine manuelle Aktualisierung bleibt möglich. Der Installationsstatus wird bei jedem Öffnen separat gelesen. Netzwerkfehler zeigen den tatsächlichen Grund und lassen mit einem klaren Hinweis weiterhin alte Cache-Daten zu. Lokal installierte Plugins behalten verifizierbare Paket- oder Repository-Identitäten, sodass der Markt die Online-Quelle erkennen und **Wiederherstellen** anbieten kann. Die lokale Quelle selbst wird nicht aktualisiert und muss für normale Update-Prüfungen in die Online-Version umgewandelt werden.

## Auswahl und Wiederherstellung importierter Plugins

Der unabhängige Import kopiert Plugin-Konfiguration und Wiederherstellungsliste, übernimmt aber nie das alte node_modules. Einträge erhalten die Zustände **vom Client bereitgestellt**, **wird geprüft**, **online verfügbar**, **Online-Quelle nicht verfügbar** oder **vorübergehend nicht prüfbar** bei Netzwerk-, Timeout-, Authentifizierungs- oder Rate-Limit-Problemen.

Fehlt eine Online-Quelle, kann der Benutzer ein Quellverzeichnis oder .tgz wählen. Der Client prüft Paketname, Archivpfade, Manifest und Größe; Quellverzeichnisse werden mit deaktivierten Lifecycle-Skripten neu gepackt. Jede Wiederherstellung durchläuft Build-Freigaben, Diagnose geteilter Abhängigkeiten und nötige Quarantäne. Alte node_modules sowie unbekannte oder Zugangsdaten enthaltende Adressen werden nie direkt ausgeführt.

<p align="center"><img src="../../assets/readme/imported-plugin-restore-zh.png" width="900" alt="Quellenprüfung und lokale Wiederherstellung importierter Plugins"><br><sub>Quellenstatus, Online-Wiederherstellung und geschützte lokale Wiederherstellung</sub></p>

## Superverstärkte Diagnose

Drittanbieter-Plugins teilen den Node.js-Prozess und den Cordis-Servicegraphen des Hosts. Eine transitive Abhängigkeit, pnpm-Verlinkung oder ein alter Loader-Eintrag kann leere Tool-Aufrufe, .prepare-Fehler oder eine fehlende Plugin-Liste verursachen, bevor die Einstellungen geöffnet werden können.

Darum läuft die Diagnose in der Profile-Komposition und Boot-Schicht statt in einem gewöhnlichen Plugin. Vor Drittanbieter-Code liest sie Manifest, pnpm-lock.yaml, Workspace-Einstellungen, Bundle-Reihenfolge, den tatsächlich installierten Graphen und die gemeinsam genutzte Laufzeit der aktuellen Installation.

### Von der Startquarantäne zur ausführbaren Reparatur

Der Schutz reicht vom Start bis in die Hauptoberfläche: Zuerst erkennt und entfernt die Boot-Schicht das inkompatible Plugin, danach meldet der Client die Quarantäne eindeutig, und Diagnostics zeigt Ursache, ursprüngliche Version sowie konkrete Aktualisierungs- oder Deinstallationsaktionen.

<p align="center"><img src="../../assets/readme/diagnostics-startup-quarantine-zh.png" width="900" alt="Inkompatibles dsh-font wird beim Start isoliert"><br><sub>Ein inkompatibles Plugin während des Starts erkennen und isolieren</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-quarantine-notice-zh.png" width="900" alt="Hinweis auf isolierte Plugins nach dem Start"><br><sub>Sicher in die Hauptoberfläche gelangen und das Quarantäneergebnis anzeigen</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-repair-guidance-zh.png" width="900" alt="Diagnose zeigt Ursache und Reparaturaktionen"><br><sub>Ursache, Version, ursprüngliche Quelle und ausführbare Wiederherstellung anzeigen</sub></p>

Cordis Context, Service und Symbol hängen von der physischen Modulidentität ab, nicht nur von der Version. Zwei gleich versionierte Kopien von @deepseek-ai/cordis oder dsh-tools an verschiedenen real paths bleiben getrennte JavaScript-Instanzen. Die Prüfung verfolgt jedes Root-Plugin, direkte und transitive Ketten, deklarierte Bereiche und endgültige Pfade; gültige peerDependencies werden nicht beanstandet.

Geprüft werden Host-Singletons, Profile-/Lockfile-Konsistenz, verwaiste oder doppelte Bundles, Geister-Plugins, pnpm Store, unvollständige Installationen, allowBuilds, prepare-Freigaben und Peer-Deduplizierung.

Die Reihenfolge lautet **nur lesend prüfen → verlustfrei zusammenführen → nur nötige Abhängigkeiten installieren → real paths erneut prüfen → falls nötig isolieren**. Ein gesundes Profile führt pnpm nicht aus. Verwaltete link:-Overrides gelten nur für kompatible Bereiche und senken niemals minimumReleaseAge oder überschreiben allowBuilds: false. Ein erfolgreicher pnpm-Befehl reicht nicht; erst konsistente physische Pfade und Loader-Zustände erlauben den Start.

Ist sichere Konvergenz nicht beweisbar, wird nur das verursachende Root-Plugin aus aktiven Abhängigkeiten und Bundle-Reihenfolge entfernt. Spezifikation, Version, Kette, Grund und Zeitpunkt bleiben erhalten. Quarantäne ist erst abgeschlossen, wenn das Paket physisch aus dem Profile entfernt ist, gemeinsame Host-Pakete auf kanonische Kopien zeigen und die Nachprüfung besteht. So wird aus einem unlesbaren Stack eine Erklärung: wer scheiterte, warum, welcher Schutz griff und was als Nächstes zu tun ist.

Diagnostics zeigt das verantwortliche Plugin, seine Version, den Quarantänegrund und eine Zusammenfassung der Abhängigkeitskette. Benutzer können neu verlinken und die Wiederherstellung erneut versuchen, das exakt erkannte Build-Element freigeben, im Markt nach einer kompatiblen Aktualisierung suchen oder vollständig deinstallieren. Erst eine erfolgreiche erneute Prüfung bringt das Plugin in die Laufzeit zurück.

### Diagnose-Übungszentrum

Entwicklungs- und Installationsversionen enthalten Offline-Beispiele für Host-Schattenkopien, verwaiste Bundles, fehlende Module, ungültige Patches, doppelte Loader, Lifecycle-Fehler, blockierte Build-Freigaben und unterbrochene Reparaturen. Ausgewählte Szenarien laufen nacheinander und zeigen aktuelles Szenario, Phase, verbleibende Szenarien, Ergebnis und Dauer. Das isolierte Ziel ändert das Benutzer-Profile nicht; der erweiterte Modus für das aktive Profile stellt am Ende wieder her und prüft erneut. Kann eine saubere Wiederherstellung nicht bewiesen werden, starten Profile-Plugins nicht neu; anonymisierte JSON- und Textzusammenfassungen werden gespeichert und der JSON-Bericht kann exportiert werden.

<p align="center"><img src="../../assets/readme/diagnostics-lab-sandbox-zh.png" width="900" alt="Isolierte Szenarien im Diagnose-Übungszentrum"><br><sub>Isoliertes Ziel: mehrere Fehler ohne Änderung des Benutzer-Profile erproben</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-lab-live-profile-zh.png" width="900" alt="Erweiterter Modus für das aktive Profile"><br><sub>Aktives Profile: Quarantäne, Wiederherstellung und Nachprüfung verifizieren</sub></p>

> [!CAUTION]
>
> In dieser Version ist nicht garantiert, dass die Übung mit dem echten Profile erfolgreich abgeschlossen wird. Sichern Sie vorher die Konfiguration oder verwenden Sie ein isoliertes Datenverzeichnis, da ein erhebliches Absturzrisiko besteht. Verwenden Sie diesen Modus nicht in einer Produktivumgebung. Falls ein echter Test nötig ist, aktivieren Sie jeweils nur ein Szenario.

## Textauswahl und Kontextmenü

Markierter Nur-Lese-Text in Unterhaltung, Tool-Ausgabe, Details oder Dateivorschau zeigt eine horizontale Aktionsleiste. Ein Rechtsklick auf die Auswahl öffnet ein vertikales, abgerundetes Menü.

- **Kopieren** in die Systemzwischenablage.
- **In neuer Unterhaltung fragen**: neue Unterhaltung mit der Auswahl im offiziellen Zitatbereich erstellen, ohne automatisch zu senden.
- **Zur Unterhaltung hinzufügen**: die Auswahl im Zitatbereich der aktuellen Unterhaltung ergänzen und den Entwurf erhalten.
- **In seitlicher Unterhaltung fragen**: eine separate Unterhaltung in der rechten Seitenleiste mit dem ausgewählten Zitat öffnen; die Hauptunterhaltung bleibt erhalten.

Bearbeitbare Eingabefelder haben ein eigenes Menü mit Rückgängig, Wiederholen, Ausschneiden, Kopieren, Einfügen, Alles auswählen sowie lokaler Rechtschreibprüfung und verfügbaren Vorschlägen. Windows/Linux enthalten Wörterbücher; macOS nutzt die Systemprüfung. Eingaben werden weder an KI noch an einen externen Korrekturdienst gesendet. Schreibgeschützte Antworten bieten keine Korrektur, die den Originaltext verändert.

<p align="center">
  <strong>Auswahlleiste</strong><br>
  <img src="../../assets/readme/selection-toolbar-zh.png" width="900" alt="Horizontale Leiste nach Textauswahl">
</p>

<p align="center">
  <strong>Kontextmenü</strong><br>
  <img src="../../assets/readme/selection-context-menu-zh.png" width="900" alt="Vertikales Kontextmenü bei Rechtsklick">
</p>

## Experimentelle Fähigkeiten

**Einstellungen → Werkzeuge und Fähigkeiten** bietet Browser Use, Computer Use und Auto review. Playwright MCP, Chrome DevTools MCP sind mit ihren Schnittstellen und Abhängigkeiten für eine Offline-Konfiguration enthalten; Stagehand und Cua Driver MCP werden bei Bedarf installiert. Bei vorhandenem lokalem Browser und ohne bestehende Auswahl wählt die Ersteinrichtung einmalig Playwright. Vorhandene Auswahl und ausdrücklich deaktivierte Zustände bleiben erhalten; Dienste starten nur für relevante Sitzungen. Fehlt lokales Chrome/Chromium, erscheint ein Installationshinweis. Diese Funktionen bleiben experimentell. Das integrierte Computer Use ist unter macOS und Windows standardmäßig aktiv. Es lässt sich in den Einstellungen der integrierten Plugins deaktivieren. Vorhandene Treiber werden weiterverwendet, wenn sie aktiviert und verfügbar sind.

## Desktop-Erlebnis

- Tray-Betrieb, vollständiges Beenden und Schnellneustart über macOS-Menüleiste oder Windows-/Linux-Tray.
- Benachrichtigungen bei Startfehler und Erholung, fester Harness-Logzugang, Hilfe nach 15 Sekunden Wartezeit.
- Release-Prüfung, Downloadfortschritt, SHA256SUMS-Prüfung und Öffnen des Installers in den allgemeinen Einstellungen.
- Sichere Registrierung und Entfernung des integrierten dsh-Befehls im System-PATH.
- Eigene Titelleiste unter Windows/Linux, natives macOS-Verhalten und begrenztes Schreiben in die Zwischenablage.
- Codex und Claude Code werden bei Bedarf über **Einstellungen → Externe Werkzeuge** installiert, nicht in den Installer eingebettet.

### Voreingestellte Plugins

Der Installer enthält zehn mitgelieferte Presets als integritätsgeprüfte lokale Archive: Plugin Marketplace, dsh-im, `dsh-pocket`, `@agents-anywhere/dsh-bridge-next`, `@ychris12138/dsh-usage-stats`, `dsh-mermaid`, `dsh-whale-widget`, `@weibaohui/skills-management`, `@dsh-plugins/mcp-panel` und `dsh-context`. Agents Anywhere bleibt bis zur ausdrücklichen Aktivierung deaktiviert. Smooth Stream gehört nicht zu den Start-Presets. `dsh-font` wird ausschließlich als Beispiel für Diagnoseübungen bereitgestellt. Deinstalliert ein Benutzer ein Preset, installiert der Client es nicht automatisch erneut.

#### Dank an die Preset-Plugins

Vielen Dank an die Autoren und Maintainer der zehn mitgelieferten Presets: [`dshmarket`](https://github.com/dsh-market/dsh-market), [`@xmanrui/dsh-im`](https://github.com/xmanrui/dsh-im), [`dsh-pocket`](https://github.com/shaobeichen/dsh-pocket), [`@agents-anywhere/dsh-bridge-next`](https://github.com/anywhere-labs/Agents-Anywhere/tree/main/dsh-bridge-next), [`@ychris12138/dsh-usage-stats`](https://github.com/Ychris12138/dsh-usage-stats), [`dsh-mermaid`](https://github.com/MrmoLabs/dsh-mermaid), [`dsh-whale-widget`](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget), [`@weibaohui/skills-management`](https://github.com/weibaohui/skills-management), [`@dsh-plugins/mcp-panel`](https://github.com/seanchen88/dsh-pluginHive/tree/0998f5ac4e730d6c709e0638441892dab172c57e/packages/mcp-panel), [`dsh-context`](https://github.com/bowenliang123/dsh-context). Das MCP-Panel stammt aus dem MCP-Unterpaket von dsh-pluginHive; Bridge verweist auf das entsprechende Unterverzeichnis von Agents Anywhere. Dieses Projekt übernimmt Desktop-Integration und integritätsgeprüfte Verteilung; Code, Assets, Lizenzen und Pflege verbleiben bei den Originalprojekten. Wir danken auch den Maintainern von Playwright MCP, Chrome DevTools MCP und Cua Driver für die mitgelieferten Abhängigkeiten.

Vorhandene Pocket-Installationen und Einstellungen bleiben beim Upgrade erhalten; Pocket kann über die Plugin-Verwaltung manuell deinstalliert werden.

<p align="center"><img src="../../assets/readme/preset-im-robot-zh.png" width="900" alt="WeChat und weitere IM-Bots über dsh-im verbinden"><br><sub>IM-Bots: WeChat, Feishu, DingTalk, WeCom, QQ, Slack, Telegram, Discord und WhatsApp</sub></p>

Bei einem direkten Upgrade gleicht der Client Eintrag, Abhängigkeit, Bundle-Registrierung und tatsächliche Paketversion ab. Nur ältere, von Desktop verwaltete Versionen werden transaktional aktualisiert; neuere Benutzerversionen, benutzerdefinierte Quellen, ausdrückliche Deinstallationen und Snapshot-Fixierungen bleiben erhalten. **Wiederherstellen** wird nur benötigt, um ausdrücklich zur Online-Registry-Quelle zu wechseln.

<p align="center"><img src="../../assets/readme/preset-plugin-restore-online-zh.png" width="900" alt="Lokale Presets als Online-Versionen wiederherstellen"><br><sub>Empfohlen: online wiederherstellen und danach normale Update-Prüfungen erhalten</sub></p>

### Anpassbare Einstellungsnavigation

Ein Einstellungsbereich lässt sich nach 200ms langem Drücken sortieren, zwischen Gruppen verschieben oder einzeln ablegen. Eigene Gruppen klappen ein und aus, lange Namen umbrechen, und unterschiedliche Einfügemarkierungen zeigen das Ziel. Die Zeilen machen während des Ziehens Platz; das endgültige Layout wird gespeichert. Der Dialog lässt sich an seinen Rändern innerhalb fester Grenzen vergrößern und bleibt zentriert. Eine getrennte Trennlinie neben dem Scrollbalken regelt die Seitenleistenbreite; das Einstellungsmenü stellt Standardmaße wieder her. Nur beim Zeigen auf seine Spalte wird der Scrollbalken breiter; er dient nicht als Größenregler. Die Kopfzeile öffnet Logs und Konfigurationsdateien. Windows/Linux verwenden getrennte native Ansichten für Titelleiste und Harness-Inhalt.

<p align="center"><img src="../../assets/readme/settings-navigation-reorder-zh.png" width="900" alt="Sortierbeispiel einer älteren Einstellungsoberfläche"><br><sub>Ältere Darstellung; die aktuelle Oberfläche unterstützt langes Drücken, Gruppen und Größenänderung</sub></p>

## Themes und Hintergründe

Unterstützt System, Hell, Dunkel und acht Produkt-Themes, acht integrierte Illustrationen und lokale PNG-/JPEG-/WebP-Hintergründe. Eigene Bilder bleiben im lokalen Browserspeicher und werden nicht an das Modell gesendet.

<table><tr><th width="50%">Themes</th><th width="50%">Hintergründe</th></tr><tr><td align="center"><img src="../../assets/readme/theme-settings-en.png" alt="Theme-Einstellungen"></td><td align="center"><img src="../../assets/readme/background-settings-en.png" alt="Hintergrund-Einstellungen"></td></tr></table>

## Download und Installation

Laden Sie das passende Paket von [GitHub Releases](https://github.com/flaqai/open-deepseek-harness-desktop/releases/tag/odsh-v0.4.0-alpha.1) herunter.

| System | Architektur | Paket |
| --- | --- | --- |
| macOS | Apple Silicon arm64 | DeepSeek-Harness-macos-arm64.dmg |
| macOS | Intel x64 | DeepSeek-Harness-macos-x64.dmg |
| Windows | x64 | [`DeepSeek-Harness-windows-x64.exe`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-x64.exe) / [`.zip`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-x64.zip) |
| Windows | arm64 | [`DeepSeek-Harness-windows-arm64.exe`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-arm64.exe) / [`.zip`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-arm64.zip) |
| Linux | Debian / Ubuntu x64 | DeepSeek-Harness-linux-x64.deb |
| Linux | Fedora / RHEL x64 | DeepSeek-Harness-linux-x64.rpm |

Prüfen Sie Dateien mit SHA256SUMS. macOS-Builds sind ad-hoc signiert und nicht notarisiert; bei einer Gatekeeper-Sperre wählen Sie **Systemeinstellungen → Datenschutz & Sicherheit → Dennoch öffnen**. Windows kann für neue oder unsignierte Builds eine Reputationswarnung anzeigen.

Falls das gewählte Release `DeepSeek-Harness-windows-x64.zip` oder `DeepSeek-Harness-windows-arm64.zip` anbietet, entpacken Sie das gesamte Archiv in einen eigenen Ordner und starten Sie `Open DeepSeek Harness Desktop.exe`. Die ZIP-Ausgabe benötigt keine Installation und registriert weder Installationseinträge noch automatisch PATH. Einstellungen und Verlauf bleiben im normalen Benutzerdatenverzeichnis und ziehen nicht mit dem ZIP-Ordner um. Entpacken Sie nicht über eine bestehende Installation. Das veröffentlichte `0.2.2-rc.5` enthält auch die Windows-ZIP-Ausgabe.

Nach dem manuellen Löschen des alten Programmordners können verwaiste Installationseinträge eine Neuinstallation blockieren. Das allgemeine Reparaturwerkzeug liegt unter [`tools/windows-install-repair/`](../../tools/windows-install-repair/README.md); Windows-Builds mit diesem Werkzeug enthalten es auch unter `resources/support/windows-install-repair/` im Programmordner. Es prüft die Einträge dieser Anwendung und sichert sie nach Ihrer Bestätigung vor der Reparatur; Einstellungen, Verlauf und Programmdateien werden nicht gelöscht.

## Aus dem Quellcode starten

Installieren Sie Node.js ^22.19.0 oder 24+ und pnpm 11.7.0:

    git clone https://github.com/flaqai/open-deepseek-harness-desktop.git
    cd open-deepseek-harness-desktop
    pnpm install
    pnpm run build
    pnpm run dev:desktop

Starten Sie die Webversion aus dem Quellcode mit `pnpm dsh web`. Sie verwendet `DSH_HOME`, standardmäßig meist `~/.dsh`. Die installierte Desktop-App verwendet das aktuell gewählte Verzeichnis. Importierte Daten werden nicht mit der Quelle synchronisiert.

## Sicherheit, Community und Lizenz

Der Renderer deaktiviert Node-Integration und aktiviert context isolation und Chromium-Sandbox. Navigation ist auf den exakten Harness-loopback-origin beschränkt; es gibt keine allgemeine Bridge für beliebige Befehle, Dateien oder URLs. API-Keys gehören in den Harness-Zugangsdienst.

- [Benutzerhandbuch](../../docs/user/guide/index.md), [Plugin-Handbuch](../../docs/user/develop/framework/index.md), [Skill-Handbuch](../../docs/subsystems/skills.md)
- Fehler und Vorschläge: [GitHub Issues](https://github.com/flaqai/open-deepseek-harness-desktop/issues)
- Upstream: [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)

Open DeepSeek Harness Desktop steht unter der [MIT-Lizenz](../../LICENSE). Drittanbieter-Lizenzen finden Sie in [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md).

## Danksagung

Die zehn mitgelieferten Presets und ihre Projektlinks stehen unter „Dank an die Preset-Plugins“. DSH Smooth Stream ist kein aktuelles Start-Preset mehr; wir danken seinem Autor auch für den früheren Beitrag. Ebenso danken wir den [DeepSeek-Harness-Maintainern](https://github.com/deepseek-ai/deepseek-harness) und den Projekten [OpenAI Codex](https://github.com/openai/codex) und [Claude Code](https://github.com/anthropics/claude-code).

## Friends

- [DSHFind](https://dshfind.com/zh) — chinesische Lern- und Austausch-Community für DeepSeek Harness.
