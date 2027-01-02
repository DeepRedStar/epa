/** Windows-Programm: startet den Server auf diesem Gerät und zeigt ihn in einem eigenen Fenster. */
import { app, BrowserWindow, dialog, Menu, session, shell } from 'electron';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { desktopStarten } from './server/desktop.js';

// Fest, weil der Browserspeicher an der Adresse samt Port hängt
const PORT = 47811, QUELLCODE = 'https://github.com/DeepRedStar/epa';
// Zum Ausprobieren mit eigenem Datenordner
if (process.env.ELEKTROPLANER_ORDNER) { mkdirSync(process.env.ELEKTROPLANER_ORDNER, { recursive: true }); app.setPath('userData', process.env.ELEKTROPLANER_ORDNER); }
const ordner = join(app.getPath('userData'), 'daten'), oberflaeche = app.isPackaged ? join(process.resourcesPath, 'dist') : join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

let server = null, fenster = null, beendet = false;
const melden = (titel, text, type = 'info') => dialog.showMessageBox(fenster ?? undefined, { type, title: 'Elektroplaner', message: titel, detail: text });
const versuchen = (f) => () => void f().catch((e) => melden('Das hat nicht geklappt.', e.message, 'error'));
/** Nur echte Webadressen an den Browser geben, nie Dateien oder Programme */
const draussen = (url) => { if (/^https:\/\//.test(url)) void shell.openExternal(url); };

// Ohne Rechtschreibprüfung, sonst lädt Electron dafür Wörterbücher von Google
function fensterOeffnen(url) {
  fenster = new BrowserWindow({ width: 1400, height: 900, minWidth: 380, minHeight: 500, title: 'Elektroplaner', backgroundColor: '#e4e8e7', webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  const inhalt = fenster.webContents, eigene = (u) => u.startsWith(new URL(url).origin + '/');
  inhalt.setWindowOpenHandler(({ url: u }) => { draussen(u); return { action: 'deny' }; });
  inhalt.on('will-navigate', (e) => { if (!eigene(e.url)) { e.preventDefault(); draussen(e.url); } });
  // Die Seite meldet ungespeicherte Änderungen; ohne Rückfrage ließe sich das Fenster dann einfach nicht schließen
  inhalt.on('will-prevent-unload', (e) => {
    const n = dialog.showMessageBoxSync(fenster, { type: 'warning', title: 'Elektroplaner', message: 'Die letzten Änderungen sind noch nicht gespeichert.', buttons: ['Zurück', 'Trotzdem schließen'], defaultId: 0, cancelId: 0 });
    if (n === 1) e.preventDefault();
  });
  fenster.on('closed', () => { fenster = null; });
  void fenster.loadURL(url);
}

async function sichern() {
  const { filePath } = await dialog.showSaveDialog(fenster, { title: 'Sicherung speichern', defaultPath: join(app.getPath('documents'), `Elektroplaner-Sicherung-${new Date().toISOString().slice(0, 10)}.tar.gz`), filters: [{ name: 'Sicherung', extensions: ['tar.gz'] }] });
  if (!filePath) return;
  await server.sichern(filePath);
  await melden('Sicherung gespeichert.', 'Sie enthält alle Projekte, Konten und Protokolle und ist nicht verschlüsselt. Bewahren Sie sie außerhalb dieses Computers auf.');
}
async function zurueckspielen() {
  const { filePaths: [quelle] } = await dialog.showOpenDialog(fenster, { title: 'Sicherung zurückspielen', properties: ['openFile'], filters: [{ name: 'Sicherung', extensions: ['gz'] }] });
  if (!quelle) return;
  const { response } = await dialog.showMessageBox(fenster, { type: 'warning', title: 'Elektroplaner', message: 'Den heutigen Stand durch die Sicherung ersetzen?', detail: 'Alles, was seit der Sicherung entstanden ist, fehlt danach. Der heutige Stand bleibt im Datenordner liegen. Das Programm startet neu.', buttons: ['Abbrechen', 'Ersetzen'], defaultId: 0, cancelId: 0 });
  if (response !== 1) return;
  await server.zurueckspielen(quelle);
  app.relaunch();
  app.quit();
}
async function passwort() {
  const url = await server.passwortLink();
  if (!url) return void melden('Es gibt noch kein Konto.', 'Legen Sie zuerst im Fenster Ihr Konto an.');
  // Nur ein anderer Teil hinter dem # lädt die Seite nicht neu
  await fenster?.loadURL(url);
  fenster?.webContents.reload();
}
const menue = () => Menu.setApplicationMenu(Menu.buildFromTemplate([
  { label: 'Datei', submenu: [
    { label: 'Sicherung speichern …', click: versuchen(sichern) }, { label: 'Sicherung zurückspielen …', click: versuchen(zurueckspielen) }, { type: 'separator' },
    { label: 'Passwort vergessen …', click: versuchen(passwort) }, { label: 'Datenordner öffnen', click: () => void shell.openPath(ordner) }, { type: 'separator' }, { label: 'Beenden', role: 'quit' }] },
  { label: 'Bearbeiten', submenu: [{ label: 'Ausschneiden', role: 'cut' }, { label: 'Kopieren', role: 'copy' }, { label: 'Einfügen', role: 'paste' }, { label: 'Alles auswählen', role: 'selectAll' }] },
  { label: 'Ansicht', submenu: [{ label: 'Neu laden', role: 'reload' }, { type: 'separator' }, { label: 'Größer', role: 'zoomIn', accelerator: 'CmdOrCtrl+Plus' }, { label: 'Kleiner', role: 'zoomOut' }, { label: 'Normale Größe', role: 'resetZoom' }, { label: 'Vollbild', role: 'togglefullscreen' }] },
  { label: 'Hilfe', submenu: [
    { label: 'Anleitung', click: () => draussen(QUELLCODE + '/blob/main/docs/windows.md') }, { label: 'Neue Version suchen', click: () => draussen(QUELLCODE + '/releases') },
    { label: 'Über Elektroplaner', click: () => void melden(`Elektroplaner ${app.getVersion()}`, 'Freie Software unter AGPL-3.0, ohne Gewähr.\nNicht für echte Anlagen verwenden, solange Platzhalterwerte gelten.') }] },
]));

// Zwei Programme auf derselben Datenbank würden sie beschädigen
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    // Gleich nach dem Schließen wieder geöffnet: Dieses Programm räumt noch auf und startet danach neu, sonst geschähe nichts
    if (beendet) return app.relaunch();
    if (fenster?.isMinimized()) fenster.restore();
    fenster?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', (e) => {
    if (!server || beendet) return;
    e.preventDefault();
    beendet = true;
    // Beim Schließen gibt die Seite noch ihre Sperre frei
    setTimeout(() => void server.beenden().catch((f) => console.error(f)).finally(() => app.quit()), 300);
  });
  void app.whenReady().then(async () => {
    // Die App braucht weder Kamera noch Standort; Fotos kommen über die Dateiauswahl
    const darf = (recht) => ['clipboard-sanitized-write', 'persistent-storage', 'fullscreen'].includes(recht);
    session.defaultSession.setPermissionRequestHandler((_, recht, antwort) => antwort(darf(recht)));
    session.defaultSession.setPermissionCheckHandler((_, recht) => darf(recht));
    session.defaultSession.setDevicePermissionHandler(() => false);
    // Ohne die leere Liste lädt Chromium beim Start trotzdem ein Wörterbuch von Google
    session.defaultSession.setSpellCheckerLanguages([]);
    session.defaultSession.setSpellCheckerEnabled(false);
    menue();
    try { server = await desktopStarten({ ordner, oberflaeche, port: PORT }); } catch (e) {
      dialog.showErrorBox('Elektroplaner startet nicht', e.code === 'EADDRINUSE' ? `Ein anderes Programm benutzt den Anschluss ${PORT}. Bitte den Computer neu starten.` : e.message);
      return app.exit(1);
    }
    fensterOeffnen(server.url);
  });
}
