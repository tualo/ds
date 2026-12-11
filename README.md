# ds

Datenstämme, Verwalten von Tabellen und Zugriffsrechten

## Sichtbarkeit der Datenstamm-Toolbar

Die Toolbar lädt die Rechte für den Datenstamm aus der aktuellen Sitzung.
Ein Recht gilt, wenn mindestens eine Sitzungsgruppe es in `ds_access` erteilt.
Ohne `delete` bleibt Entfernen verborgen; ohne `append` bleiben Hinzufügen
und Importieren verborgen. Speichern benötigt bei bestehenden Datensätzen
`write`, bei neu angefügten Datensätzen `append`. Bis zum erfolgreichen Abruf
bleiben diese Aktionen verborgen. Die serverseitigen Prüfungen bleiben unverändert.

## DSX-Abhaengigkeit

Die PHP-Lese- und Schreibwege benoetigen `tualo/dsx` ab Version 1.0.22. Bei Anwendungen
mit `composer.lock` muss die Abhaengigkeit im Lockfile aktualisiert und
anschliessend installiert werden; `composer dump-autoload` allein aktualisiert
das Paket nicht. Falls der gemeinsame Logger wegen einer veralteten
DSX-Installation fehlt, wird der urspruengliche Fehler mit einem Hinweis auf
die erforderliche Paketversion protokolliert.

## DSTable-Fehlerdiagnose

Abgefangene Fehler in `read`, `insert`, `update` und `delete` werden ueber
`TualoApplication::logger('dstable')->error(...)` protokolliert. Der bestehende
Fehlerstatus und die Rueckgabewerte bleiben unveraendert.

Der Logkontext enthaelt Operation, Tabellenname, konfiguriertes Schema,
Exception-Kette sowie bei verfuegbarer mysqli-Verbindung Fehlernummer, SQLSTATE,
Verbindungs-ID und Verbindungsziel. Der letzte Statement-Praefix zeigt nur den
SQL-Befehl beziehungsweise den CALL-Routinennamen, nicht die SQL-Parameter.
Request-Inhalte, Filterwerte und Datensaetze werden nicht zusaetzlich geloggt;
die originale Fehlermeldung kann allerdings vom Datenbankserver genannte Werte
enthalten.

Wenn die Verbindung verfuegbar ist, wird der Galera-Hostname mit
`SELECT @@hostname` ermittelt; ein Fehler dabei wird im Logkontext festgehalten.
Waehrend eines ungepufferten Reads wird diese Abfrage nicht ausgefuehrt.
Das konfigurierte Schema ist kein Nachweis fuer das aktuell ausgewaehlte Schema;
das Verbindungsziel ist bei HAProxy kein Nachweis fuer den tatsaechlichen
Backend-Knoten.
Dateiausgabe und Log-Level richten sich nach der zentralen Logger-Konfiguration.

Die DS-Routen geben bei Fehlern explizit `success: false` und `msg` zurueck,
auch wenn ein nachgelagerter Read nach einem Schreibvorgang fehlschlaegt.
Ein solcher Fehler bedeutet nicht, dass der Schreibvorgang zurueckgerollt wurde.
Direkt in den Routen abgefangene Exceptions werden ebenfalls im Kanal `dstable`
protokolliert. Der Einzelabruf prueft den DSTable-Fehlerstatus und fuehrt nur
einen Read aus; SQL-Statements werden dort nicht als Fehlerantwort ausgegeben.

Die Fehlerprotokollierung laesst sich ohne Datenbank mit
`php tests/ReadErrorLoggingTest.php` und
`php tests/MissingDsxErrorLoggingTest.php` pruefen.

Der DS-Proxy wertet Fehler aus Ajax und Ext.Direct zentral aus. Der Toast
nennt bei Fremdschluesseln, Duplikaten und fehlenden Pflichtwerten die Ursache
in Alltagssprache. Sichtbare betroffene Felder werden beim Speichern markiert.
Technische Meldungen bleiben in der Browserkonsole und erscheinen nicht im
Toast. Die Client-Regressionstests laufen mit `node --test tests/ProxyReadOrder.test.cjs`.

## Pflichtfeld-Markierung

Generierte Classic-Datenstammformulare kennzeichnen Pflichtfelder mit einem
Stern. Automatisch markiert werden beschreibbare, nicht generierte NOT-NULL-
Spalten ohne konfigurierten `ds_column.default_value`; reine Anzeige- und
`readOnly`-Felder sind ausgenommen. Ein Fremdschluessel allein macht ein
nullable Feld nicht zum Pflichtfeld.

Die Markierung kann je Feld ueber das JSON in
`ds_form_field_additional_config.config` mit `"dsRequired": true` oder
`"dsRequired": false` explizit aktiviert oder deaktiviert werden. Damit lassen
sich auch fachlich erforderliche nullable Fremdschluessel kennzeichnen. Die
Einstellung beeinflusst weder `allowBlank` noch die Speicherung. Bestehende
Formular-Konfigurationen bleiben erhalten. Nach der Installation der SQL-Views
muessen generierte Formular- und CSS-Assets neu erstellt bzw. geladen werden.

Der SQL-Integrationstest `tests/FormRequiredFieldsIntegrationTest.php`
benoetigt einen isolierten MariaDB-Testserver, konfiguriert ueber
`DS_TEST_MYSQL_HOST` und `DS_TEST_MYSQL_PORT`; optional koennen
`DS_TEST_MYSQL_USER` und `DS_TEST_MYSQL_PASSWORD` gesetzt werden. Der Test
erstellt und entfernt ein eigenes Testschema.

## MariaDB und group_concat_max_len

Die Prozedur `dsx_rest_api_get` setzt `group_concat_max_len` auf `173741820`.
`DSTable` und der Direct-Router verwenden den DSX-PHP-Reader statt der
Prozedur und setzen denselben Wert vor dem Lesen. Der Wert bleibt wie bisher
auf der Verbindung bestehen; PHP stellt keinen vorherigen Wert wieder her.
Der Export verwendet weiterhin `DSReadRoute` und die Prozedur.

Der Reader liest Datenbankzeilen bei Unterstuetzung durch die Verbindung
ungepuffert, sammelt sie fuer `DSTable` und Direct aber weiterhin als Arrays. Dadurch bleiben deren Schnittstellen
erhalten; grosse Ergebnisse belegen weiterhin entsprechend viel PHP-Speicher.
Es gilt die DSX-Feldabbildung anhand der konfigurierten `ds_column`-Spalten.

In der untersuchten MariaDB-11.8.9-Umgebung trat das Problem mit leeren
`JSON_ARRAYAGG`-View-Ergebnissen beim Erreichen bzw. Ueberschreiten des
Maximalwerts auf. Der bisherige Wert `4294967295` liegt ueber dem dort
zulaessigen Maximum von `1073741824`. Die geaenderte SQL-Prozedur muss auch in
der Datenbank installiert werden; ein Austausch der PHP-Dateien allein aendert
sie nicht.

Auch ein kleinerer Wert muss ausreichend Platz fuer die benoetigten Aggregate
bieten: MariaDB-Warnung 1260 wegen eines abgeschnittenen `GROUP_CONCAT`- oder
`JSON_ARRAYAGG`-Ergebnisses wird beim Legacy-Read als Fehler gemeldet und ueber
`DSTable` bzw. die Routen protokolliert.

Der Regressionstest fuer den PHP-Leseweg ist
`php tests/DSReadRouteGroupConcatTest.php`. Fuer den
Integrationstest `tests/DSReadRouteGroupConcatIntegrationTest.php` muessen
`DS_TEST_MYSQL_HOST` und `DS_TEST_MYSQL_PORT` auf einen isolierten Testserver
zeigen; optional koennen `DS_TEST_MYSQL_USER`, `DS_TEST_MYSQL_PASSWORD` und
`DS_TEST_BSC_SRC` sowie `DS_TEST_DSX_SRC` angegeben werden. Der Test erstellt
und entfernt ein eigenes Testschema und benoetigt dafuer entsprechende
Datenbankrechte. Ohne Pfadangaben werden die benachbarten Pakete `../bsc/src`
und `../dsx/src` verwendet.