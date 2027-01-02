/** Seiten für Einrichtung, Anmeldung, Einladungen, Konto und Firma. */
import { grenzwerteOeffnen } from './grenzwerte';
import { kontoSetzen, nachholen, netz, ruf } from './ablage';
import { $, esc, toast } from './hilfen';
import { PROTOKOLLE } from '../modell/protokoll';
import type { SicherungsStand } from '../../server/sicherung';
import type { TelemetrieStand } from '../../server/telemetrie';
import { startseite } from './startseite';
import { allesVergessen, kontoHolen, kontoMerken } from './unterwegs';
import { z, type Konto } from './zustand';

export interface Status { server: boolean; einrichten?: boolean; post?: boolean; telemetrie?: boolean | null; lokal?: boolean; rechtliches?: { impressum?: string; datenschutz?: string }; nutzer?: Konto | null }
interface Person { id: string; name: string; email: string; rolle: Rolle; aktiv: boolean; pruefer: boolean; qualifikation: string; zweitfaktor: boolean }
interface Offen { id: string; rolle: Rolle; laeuft_ab: string }
type Rolle = NonNullable<Konto['rolle']>;

const ROLLEN: Record<Rolle, string> = { admin: 'Admin', meister: 'Meister', mitarbeiter: 'Mitarbeiter' };
let status: Status = { server: false }, einladung = '';
/** Nur zwischen Passwort und Code, nie gespeichert */
let anmeldung: Record<string, string> = {};
const mb = (n: number) => n < 1e5 ? `${Math.ceil(n / 1000)} kB` : `${(n / 1e6).toLocaleString('de-DE', { maximumFractionDigits: n < 1e7 ? 1 : 0 })} MB`;

/** Einmalige Frage an Admins. Beide Antworten sind gleich leicht zu geben, ohne Antwort wird nichts gesendet. */
export const telemetrieFrage = () => (z.konto?.betreiber && status.telemetrie === null ? `<div class="platz"><p><b>Möchten Sie bei der Weiterentwicklung helfen?</b> Der Elektroplaner kann einmal am Tag melden, welche Version läuft, ungefähr wie viele Nutzer und Projekte es gibt und an welcher Stelle im Programm Fehler auftraten. Namen, Projekte, Kundendaten und Messwerte werden nie gesendet. Sie können das jederzeit ändern.</p>
  <p><button data-k="telemetrieJa">Ja, melden</button> <button data-k="telemetrieNein">Nein, nichts senden</button> <button data-k="betrieb">Genau ansehen</button></p></div>` : '');

/** Unerwartete Fehler an den eigenen Server melden. Er behält nur Art und Stelle im Programm, und nur mit Zustimmung. */
let gemeldet = 0;
const fehlerMelden = (e: unknown) => {
  if (status.telemetrie !== true || !(e instanceof Error) || gemeldet++ >= 20) return;
  void ruf('POST', 'fehler', { art: e.name, stapel: e.stack?.slice(0, 20_000) }).catch(() => {});
};
export function fehlerHoerer() {
  addEventListener('error', (e) => fehlerMelden(e.error));
  addEventListener('unhandledrejection', (e) => fehlerMelden(e.reason));
}

/** Schlüssel stehen hinter dem #, damit sie nicht in Protokollen landen */
const link = (token: string) => `${location.origin}${location.pathname}#einladung=${token}`;

/** Pflichtangaben des Betreibers, falls eingetragen */
export const rechtliches = () => {
  const r = status.rechtliches ?? {}, l = [[r.impressum, 'Impressum'], [r.datenschutz, 'Datenschutz']].filter((x) => x[0]);
  return l.length ? `<p class="note">${l.map(([u, t]) => `<a href="${esc(u)}">${t}</a>`).join(' · ')}</p>` : '';
};

/** Zählt geöffnete Seiten: Was erst nach dem Laden zeichnet, erkennt daran, ob inzwischen eine andere offen ist */
export const gezeigt = { nr: 0 };
export type Seite = (titel: string, text: string, inhalt: string, knoepfe?: string) => void;
export const seite: Seite = (titel: string, text: string, inhalt: string, knoepfe = '') => {
  const h = $('home');
  gezeigt.nr++;
  h.hidden = false;
  h.scrollTop = 0;
  $('app').inert = true;
  h.innerHTML = `<div class="top b"><div class="in"><h1>${esc(titel)}</h1><p>${esc(text)}</p>${knoepfe}</div></div><div class="b"><div class="in konto">${inhalt}${rechtliches()}</div></div>`;
  h.querySelector<HTMLInputElement>('form input')?.focus();
};
const feld = (name: string, titel: string, art = 'text', auto = '', mehr = '') =>
  `<label>${titel}<input name="${name}" type="${art}" autocomplete="${auto}" required maxlength="200" ${mehr}></label>`;
const codeFeld = () => feld('code', 'Code aus der Authenticator-App oder ein Ersatzcode', 'text', 'one-time-code', 'autocapitalize="characters" spellcheck="false"');
const neuesPasswort = () => feld('passwort', 'Passwort, mindestens 10 Zeichen', 'password', 'new-password', 'minlength="10"');
const person = () => feld('name', 'Ihr Name', 'text', 'name') + feld('email', 'E-Mail-Adresse', 'email', 'username') + neuesPasswort();
const form = (art: string, inhalt: string, knopf: string) => `<form data-form="${art}">${inhalt}<p class="warn" role="alert"></p><button class="go">${knopf}</button></form>`;

/** Fragt den Server und zeigt die passende erste Seite. false: kein Server, Projekte bleiben im Browser. */
export async function kontoStarten(): Promise<boolean> {
  try {
    const r = await fetch('api/status', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if ([502, 503, 504].includes(r.status)) throw Error('nicht erreichbar');
    status = r.ok && r.headers.get('content-type')?.includes('json') ? await r.json() : { server: false };
  } catch {
    // Ohne Netz: mit dem zuletzt angemeldeten Konto weiterarbeiten
    const k = await kontoHolen();
    status = { server: !!k, nutzer: k ?? null };
    netz.ohne = !!k;
  }
  if (!status.server) return false;
  einladung = new URLSearchParams(location.hash.slice(1)).get('einladung') ?? '';
  z.konto = status.nutzer ?? null;
  kontoSetzen(z.konto?.email ?? '');
  if (z.konto) void kontoMerken(z.konto);
  if (status.einrichten) einrichtenSeite();
  else if (einladung) await einladungSeite();
  else if (z.konto) startseite();
  else anmeldeSeite();
  return true;
}
/** Eigene Rolle und Frist neu holen, ohne die Seite zu wechseln */
async function kontoAuffrischen() {
  z.konto = (await ruf<Status>('GET', 'status')).nutzer ?? null;
  if (z.konto) void kontoMerken(z.konto);
}
export const hatServer = () => status.server;

const zurAnmeldung = '<button data-k="anmelden">Zur Anmeldung</button>';
/** Das Windows-Programm gibt den Code selbst mit */
const mitCode = () => new URLSearchParams(location.hash.slice(1)).get('code') ?? '';
const einrichtenSeite = () => seite('Elektroplaner einrichten', mitCode() ? 'Legen Sie Ihr Konto an. Es gilt nur auf diesem Computer.' : 'Sie legen das erste Konto an und verwalten damit den Server.',
  (mitCode() ? '' : '<p>Den Einrichtungscode zeigt der Server beim Start in seinem Protokoll:</p><p><code>docker compose logs elektroplaner</code></p>')
  + form('einrichten', (mitCode() ? '' : feld('code', 'Einrichtungscode', 'text', 'off')) + feld('firma', 'Name Ihrer Firma', 'text', 'organization') + person() + (mitCode() ? `<input type="hidden" name="code" value="${esc(mitCode())}">` : ''), mitCode() ? 'Konto anlegen' : 'Server einrichten'));

export const anmeldeSeite = () => seite('Elektroplaner', 'Vom Grundriss zur fertigen Leitungsplanung, Schritt für Schritt.',
  form('anmelden', feld('email', 'E-Mail-Adresse', 'email', 'username') + feld('passwort', 'Passwort', 'password', 'current-password'), 'Anmelden')
  + (status.post ? '<p><button data-k="vergessen">Passwort vergessen</button></p>' : '')
  + `<p class="note">Noch kein Konto${status.post ? '' : ' oder das Passwort vergessen'}? Der Admin Ihrer Firma schickt Ihnen einen Link.</p>`
  + '<p><button data-k="lokal">Ohne Anmeldung ausprobieren</button></p><p class="note">Ohne Anmeldung bleiben Projekte nur in diesem Browser.</p>');

async function einladungSeite() {
  try {
    const e = await ruf<{ art: string; firma?: string; rolle?: Rolle; email?: string; zweitfaktor?: boolean }>('POST', 'einladung/pruefen', { token: einladung });
    if (e.art === 'passwort') seite('Neues Passwort', `Für das Konto ${e.email}`, form('annehmen', neuesPasswort() + (e.zweitfaktor ? codeFeld() : ''), 'Passwort speichern'));
    else seite(`Willkommen bei ${e.firma}`, `Sie wurden als ${ROLLEN[e.rolle!]} eingeladen.`, form('annehmen', person(), 'Konto anlegen'));
  } catch (e) {
    seite('Einladung', (e as Error).message, '<p>Bitten Sie den Absender um einen neuen Link.</p><p><button data-k="anmelden">Zur Anmeldung</button></p>');
  }
}

const vergessenSeite = () => seite('Passwort vergessen', 'Wir schicken Ihnen einen Link, mit dem Sie ein neues festlegen.', form('vergessen', feld('email', 'E-Mail-Adresse', 'email', 'username'), 'Link anfordern'), zurAnmeldung);
const postSeite = (text: string) => seite('Bitte sehen Sie in Ihr Postfach', text, '<p>Nichts angekommen? Prüfen Sie den Spam-Ordner und die Schreibweise der Adresse.</p>', zurAnmeldung);

const zurueck = '<button data-k="zurueck">Zurück zu den Projekten</button>';
const kontoSeite = () => seite('Ihr Konto', `${z.konto!.name}, ${ROLLEN[z.konto!.rolle!]} bei ${z.konto!.firma}`,
  `<h2>Passwort ändern</h2>${form('passwort', feld('alt', 'Bisheriges Passwort', 'password', 'current-password') + feld('neu', 'Neues Passwort, mindestens 10 Zeichen', 'password', 'new-password', 'minlength="10"'), 'Passwort ändern')}
  <h2>Zweiter Faktor</h2>${z.konto!.zweitfaktor
    ? `<p>Eingeschaltet. Beim Anmelden wird zusätzlich ein Code aus Ihrer Authenticator-App verlangt.</p>${form('zfAus', feld('passwort', 'Passwort', 'password', 'current-password') + codeFeld(), 'Zweiten Faktor ausschalten')}`
    : `<p class="note">Schützt Ihr Konto, auch wenn jemand Ihr Passwort kennt. Sie brauchen eine Authenticator-App auf dem Handy, zum Beispiel die Ihres Passwortmanagers.</p>${form('zfStart', feld('passwort', 'Passwort', 'password', 'current-password'), 'Zweiten Faktor einrichten')}`}`, zurueck);
async function zweitfaktorSeite(d: { geheimnis: string; adresse: string }) {
  const { default: qrcode } = await import('qrcode-generator'), q = qrcode(0, 'M');
  q.addData(d.adresse);
  q.make();
  seite('Zweiten Faktor einrichten', 'Dauert etwa eine Minute.', `<p>1. Scannen Sie dieses Bild mit Ihrer Authenticator-App.</p><div class="qr" role="img" aria-label="QR-Code für die Authenticator-App">${q.createSvgTag({ cellSize: 5, margin: 20, scalable: true })}</div>
    <details><summary>Scannen geht nicht?</summary><p>Diesen Schlüssel in der App eintippen:</p><p><code>${d.geheimnis.replace(/(.{4})(?=.)/g, '$1 ')}</code></p></details>
    <p>2. Geben Sie den Code ein, den die App jetzt zeigt.</p>${form('zfEin', feld('code', 'Code, 6 Ziffern', 'text', 'one-time-code', 'inputmode="numeric"'), 'Einschalten')}`, '<button data-k="konto">Abbrechen</button>');
}
let ersatzcodes: string[] = [];
const ersatzcodeSeite = () => seite('Zweiter Faktor ist eingeschaltet', 'Bitte bewahren Sie diese Ersatzcodes auf.', `<p>Mit einem Ersatzcode melden Sie sich an, wenn Ihr Handy verloren oder kaputt ist. Jeder gilt einmal. Sie werden nur jetzt angezeigt.</p><ul class="ersatz">${ersatzcodes.map((x) => `<li><code>${x}</code></li>`).join('')}</ul><p><button data-k="ersatzSpeichern">Als Datei speichern</button></p>`, zurueck);
const codeSeite = () => seite('Code eingeben', 'Ihr Konto ist mit einem zweiten Faktor geschützt.', form('code', codeFeld(), 'Anmelden') + '<p class="note">Handy verloren und keinen Ersatzcode mehr? Ein Admin Ihrer Firma kann den zweiten Faktor ausschalten.</p>', zurAnmeldung);

const rollenWahl = (attr: string, wert: Rolle) => `<select ${attr}>${(Object.keys(ROLLEN) as Rolle[]).map((r) => `<option value="${r}"${r === wert ? ' selected' : ''}>${ROLLEN[r]}</option>`).join('')}</select>`;

async function firmaSeite(neuerLink = '') {
  const f = await ruf<{ kontakt: { telefon: string; email: string; fristen: Record<string, number> }; nutzer: Person[]; einladungen: Offen[]; stand: { belegt: number; grenzeMb: number | null } }>('GET', 'firma'), s = f.stand;
  seite(z.konto!.firma!, 'Nutzer und Einladungen verwalten',
    (neuerLink ? `<div class="platz"><p><b>Diesen Link weitergeben.</b> Er gilt einmal und 7 Tage lang. Er wird nur jetzt angezeigt.</p><label>Link<input id="link" readonly value="${esc(neuerLink)}"></label><button data-k="kopieren">Link kopieren</button></div>` : '')
    + `<h2>Nutzer</h2>${f.nutzer.map((n) => `<div class="person${n.aktiv ? '' : ' aus'}"><span><b>${esc(n.name)}</b><small>${esc(n.email)}${n.aktiv ? '' : ', gesperrt'}${n.zweitfaktor ? ', mit zweitem Faktor' : ''}</small></span>${rollenWahl(`data-rolle="${n.id}" aria-label="Rolle von ${esc(n.name)}"`, n.rolle)}${n.aktiv ? `<button data-k="pwlink" data-id="${n.id}">Passwort-Link</button>` : ''}${n.zweitfaktor && n.id !== z.konto!.id ? `<button data-k="zfFremdAus" data-id="${n.id}">Zweiten Faktor ausschalten</button>` : ''}<button data-k="${n.aktiv ? 'sperren' : 'entsperren'}" data-id="${n.id}">${n.aktiv ? 'Sperren' : 'Entsperren'}</button>${n.aktiv ? `<form data-form="pruefer"><input type="hidden" name="id" value="${n.id}">${n.rolle === 'meister' ? '<small>Prüfer als Meister</small>' : `<label class="chk"><input type="checkbox" name="pruefer"${n.pruefer ? ' checked' : ''}>Prüfer</label>`}<input name="qualifikation" maxlength="120" value="${esc(n.qualifikation)}" placeholder="Qualifikation, zum Beispiel Elektromeister" aria-label="Qualifikation von ${esc(n.name)}"><button>Speichern</button><p class="warn" role="alert"></p></form>` : ''}</div>`).join('')}`
    + `<h2>Einladen</h2><p class="note">Admins verwalten Nutzer und sehen alle Projekte der Firma. Meister geben Versionen für Kunden frei. Mitarbeiter planen. Grenzwerte freigeben und Prüfprotokolle abschließen können Meister und alle, die hier als Prüfer eingetragen sind. Die Qualifikation steht in den Dokumenten.</p><form data-form="einladen"><label>Rolle ${rollenWahl('name="rolle"', 'mitarbeiter')}</label><p class="warn" role="alert"></p><button class="go">Einladungslink erstellen</button></form>`
    + (z.konto!.betreiber ? '<p><button data-k="betrieb">Betrieb: Sicherung, Überwachung, Telemetrie</button></p>' : '')
    + `<h2>Kontakt für Kunden</h2><p class="note">Steht auf der Seite, die Kunden über den Kundenlink sehen. Beide Angaben sind freiwillig.</p><form data-form="kontakt"><label>Telefon<input name="telefon" type="tel" maxlength="40" value="${esc(f.kontakt.telefon)}"></label><label>E-Mail-Adresse<input name="email" type="email" maxlength="200" value="${esc(f.kontakt.email)}"></label><p class="warn" role="alert"></p><button class="go">Kontakt speichern</button></form>`
    + `<h2>Aufbewahrung</h2><p class="note">Jahre, in denen abgeschlossene Dokumente nicht gelöscht werden können. Ohne Angabe bleiben sie dauerhaft. Gilt für alles, was danach abgeschlossen wird. Welche Fristen gelten, klären Sie bitte mit Steuer- oder Rechtsberatung.</p><form data-form="fristen">${Object.entries(PROTOKOLLE).map(([k, v]) => `<label>${v.name}<input name="${k}" type="number" min="1" max="100" step="1" value="${f.kontakt.fristen[k] ?? ''}" placeholder="dauerhaft"></label>`).join('')}<p class="warn" role="alert"></p><button class="go">Fristen speichern</button></form>`
    + '<h2>Abgeschlossene Dokumente</h2><p class="note">Rechnet die Prüfsummen aller Dokumente nach und meldet jede Veränderung.</p><p><button data-k="kette">Jetzt nachrechnen</button></p><div id="kette" role="status"></div>'
    + (f.einladungen.length ? `<h2>Offene Einladungen</h2>${f.einladungen.map((e) => `<div class="person"><span><b>${ROLLEN[e.rolle]}</b><small>gültig bis ${new Date(e.laeuft_ab).toLocaleDateString('de-DE')}</small></span><button data-k="widerrufen" data-id="${e.id}">Widerrufen</button></div>`).join('')}` : '')
    + `<h2>Daten der Firma</h2><p>Pläne, Fotos und abgeschlossene Dokumente belegen ${mb(s.belegt)}${s.grenzeMb ? ` von ${s.grenzeMb.toLocaleString('de-DE')} MB` : ''}.</p><p class="note">Die Datei enthält alle Projekte zum Wiederöffnen, freigegebene Versionen, abgeschlossene Dokumente und die Einstellungen der Firma.</p><p><a class="knopf" href="api/firma/daten.zip" download="Elektroplaner Firma.zip">Alle Daten herunterladen</a></p>`,
    zurueck);
}

interface Betrieb { version: string; groesse: number; nutzer: number; angemeldet: number; sicherung: SicherungsStand | null; telemetrie: TelemetrieStand | null }
async function betriebSeite() {
  const b = await ruf<Betrieb>('GET', 'betrieb'), s = b.sicherung, t = b.telemetrie, zeit = (t: string) => new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  seite('Betrieb', status.lokal ? 'Zustand dieses Programms' : 'Zustand dieses Servers', `<h2>Sicherung</h2>${status.lokal ? '<p>Sicherungen legen Sie im Menü „Datei“ an.</p>' : !s ? '<p class="warn"><b>Die automatische Sicherung ist nicht eingerichtet.</b></p><p class="note">Wie es geht, steht in der Anleitung zum Selbsthosten unter „Daten sichern“.</p>'
    : `${s.fehler ? `<p class="warn"><b>Fehlgeschlagen am ${zeit(s.fehler.zeit)}:</b> ${esc(s.fehler.text)}</p>` : ''}<p>${s.letzte ? `Letzte Sicherung: ${zeit(s.letzte.zeit)}, ${mb(s.letzte.groesse)}, ${s.letzte.zeilen.toLocaleString('de-DE')} Einträge, verschlüsselt und geprüft.` : 'Es gibt noch keine Sicherung.'}${s.laeuft ? ' <b>Gerade läuft eine.</b>' : ''}</p>
      <p>${s.zweiterOrt ? (s.drueben ? `Am zweiten Ort angekommen: ${zeit(s.drueben)}.` : 'Am zweiten Ort ist noch nichts angekommen.') : '<span class="warn">Kein zweiter Ort eingerichtet. Die Sicherungen liegen auf demselben Server.</span>'} Aufgehoben werden die letzten ${s.behalten}.</p><p><button data-k="sichern">Jetzt sichern</button></p>`}
    <h2>Server</h2><p>Version ${esc(b.version)}, Datenbank ${mb(b.groesse)}, ${b.nutzer} ${b.nutzer === 1 ? 'aktiver Nutzer' : 'aktive Nutzer'}, davon ${b.angemeldet} angemeldet.</p>${status.lokal || isSecureContext ? '' : '<p class="warn"><b>Ohne HTTPS:</b> Wer im selben Netz ist, kann Passwörter und Projekte mitlesen. Wie Sie die Verbindung verschlüsseln, steht in der Anleitung zum Selbsthosten.</p>'}
    ${status.lokal ? '' : `<h2>Überwachung</h2><p>Diese Adresse antwortet mit 200, solange Datenbank und Sicherung in Ordnung sind, sonst mit 503. Ein Überwachungsdienst kann sie regelmäßig abfragen.</p><p><code>${esc(location.origin)}/api/gesund</code></p>`}
    <h2>Telemetrie</h2>${!t ? '<p>Ausgeschaltet, es wird nichts gesendet.</p>' : `<p>${t.ja ? `<b>Eingeschaltet.</b> ${t.letzte ? `Zuletzt gesendet: ${zeit(t.letzte)}.` : 'Es wurde noch nichts gesendet.'}` : `<b>Ausgeschaltet.</b> ${t.ja === null ? 'Ohne Ihre Zustimmung wird' : 'Es wird'} nichts gesendet.`}</p>
      <p>Mit Ihrer Zustimmung geht einmal am Tag genau diese Nachricht an ${esc(t.empfaenger)}:</p><pre>${esc(JSON.stringify(t.naechste, null, 2))}</pre>
      <p class="note">Fehler enthalten nur Art und Stelle im Programm, nie den Text der Meldung. Der Empfänger sieht beim Verbinden technisch bedingt die Internetadresse des Anschlusses.${t.ja ? ' Mit der Kennung können Sie beim Empfänger löschen lassen, was schon gesendet wurde. Beim Ausschalten wird sie hier verworfen, notieren Sie sie also vorher.' : ''}</p>
      <p>${t.ja ? '<button data-k="telemetrieNein">Telemetrie ausschalten</button>' : '<button data-k="telemetrieJa">Telemetrie einschalten</button>'}${t.ja === null ? ' <button data-k="telemetrieNein">Nein, nichts senden</button>' : ''}</p>`}`, '<button data-k="firma">Zurück</button>');
}

/** Bleibt auf der Seite, von der aus entschieden wurde */
async function telemetrieSetzen(ja: boolean) {
  const aufStart = !!$('home').querySelector('[data-h=lager]');
  await ruf('POST', 'betrieb/telemetrie', { ja });
  status.telemetrie = ja;
  if (aufStart) await startseite(); else await betriebSeite();
  toast(ja ? 'Danke. Die Telemetrie ist eingeschaltet.' : 'Es wird nichts gesendet.');
}
const nachAnmeldung = async () => {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  await kontoStarten();
};
const FORMULARE: Record<string, (d: Record<string, string>) => Promise<unknown>> = {
  einrichten: async (d) => { await ruf('POST', 'einrichten', d); await nachAnmeldung(); },
  async anmelden(d) {
    if ((await ruf<{ zweitfaktor?: boolean }>('POST', 'anmelden', d)).zweitfaktor) { anmeldung = d; return codeSeite(); }
    await nachAnmeldung();
  },
  async code(d) { await ruf('POST', 'anmelden', { ...anmeldung, code: d.code }); anmeldung = {}; await nachAnmeldung(); },
  zfStart: async (d) => zweitfaktorSeite(await ruf('POST', 'ich/zweitfaktor', d)),
  async zfEin(d) { ersatzcodes = (await ruf<{ ersatzcodes: string[] }>('POST', 'ich/zweitfaktor/ein', d)).ersatzcodes; z.konto!.zweitfaktor = true; ersatzcodeSeite(); },
  async zfAus(d) { await ruf('POST', 'ich/zweitfaktor/aus', d); z.konto!.zweitfaktor = false; kontoSeite(); toast('Der zweite Faktor ist ausgeschaltet.'); },
  vergessen: async (d) => { await ruf('POST', 'passwort-vergessen', d); postSeite(`Wenn es zu ${d.email} ein Konto gibt, ist eine E-Mail unterwegs. Der Link darin gilt eine Stunde.`); },
  annehmen: async (d) => { await ruf('POST', 'einladung/annehmen', { ...d, token: einladung }); await nachAnmeldung(); },
  passwort: async (d) => { await ruf('POST', 'ich/passwort', d); startseite(); toast('Passwort geändert. Andere Geräte wurden abgemeldet.'); },
  kontakt: async (d) => { await ruf('PUT', 'firma', d); toast('Kontakt gespeichert.'); },
  fristen: async (d) => { await ruf('PUT', 'firma/fristen', d); toast('Fristen gespeichert.'); },
  pruefer: async (d) => {
    await ruf('PATCH', 'nutzer/' + d.id, { pruefer: d.pruefer === 'on', qualifikation: d.qualifikation });
    toast('Gespeichert.');
    if (d.id === z.konto!.id) Object.assign(z.konto!, { pruefer: d.pruefer === 'on' || z.konto!.rolle === 'meister', qualifikation: d.qualifikation });
  },
  einladen: async (d) => firmaSeite(link((await ruf<{ token: string }>('POST', 'einladungen', d)).token)),
};
const AKTIONEN: Record<string, (id: string) => unknown> = {
  anmelden: () => { history.replaceState(null, '', location.pathname); if (z.konto) startseite(); else anmeldeSeite(); },
  lokal: () => startseite({ lokal: true }),
  zurueck: () => startseite(),
  konto: () => kontoSeite(),
  async kette() {
    const k = await ruf<{ eintraege: number; dokumente: number; fehler: string[]; stand: string }>('GET', 'kette');
    $('kette').innerHTML = k.fehler.length ? `<p class="warn"><b>Es wurden Veränderungen gefunden:</b></p><ul>${k.fehler.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`
      : `<p><b>Alles unverändert.</b> ${k.dokumente} ${k.dokumente === 1 ? 'Dokument' : 'Dokumente'}, ${k.eintraege} Einträge.</p>${k.eintraege ? `<p class="note">Letzte Prüfsumme zum Aufschreiben oder Verschicken: <code>${k.stand}</code></p>` : ''}`;
  },
  firma: () => firmaSeite(),
  grenzwerte: () => grenzwerteOeffnen(seite, zurueck),
  async abmelden() {
    const { offen } = await nachholen();
    await ruf('POST', 'abmelden', {});
    await allesVergessen();
    await kontoStarten();
    if (offen) toast('Noch nicht übertragene Änderungen bleiben auf diesem Gerät, bis Sie sich wieder anmelden.', 7000);
  },
  async pwlink(id) { await firmaSeite(link((await ruf<{ token: string }>('POST', `nutzer/${id}/passwortlink`, {})).token)); },
  async sperren(id) { await ruf('PATCH', 'nutzer/' + id, { aktiv: false }); await firmaSeite(); },
  async entsperren(id) { await ruf('PATCH', 'nutzer/' + id, { aktiv: true }); await firmaSeite(); },
  vergessen: () => vergessenSeite(),
  betrieb: () => betriebSeite(),
  async sichern() { await ruf('POST', 'betrieb/sicherung', {}); await new Promise((ok) => setTimeout(ok, 1500)); await betriebSeite(); },
  ersatzSpeichern() {
    const a = document.createElement('a');
    a.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(`Ersatzcodes für den Elektroplaner, Konto ${z.konto!.email}\r\nJeder Code gilt einmal.\r\n\r\n${ersatzcodes.join('\r\n')}\r\n`);
    a.download = 'Ersatzcodes Elektroplaner.txt';
    a.click();
  },
  async zfFremdAus(id) { await ruf('PATCH', 'nutzer/' + id, { zweitfaktorAus: true }); await firmaSeite(); toast('Der zweite Faktor ist ausgeschaltet.'); },
  telemetrieJa: () => telemetrieSetzen(true),
  telemetrieNein: () => telemetrieSetzen(false),
  async widerrufen(id) { await ruf('DELETE', 'einladungen/' + id); await firmaSeite(); },
  async kopieren() {
    const l = $<HTMLInputElement>('link');
    l.select();
    // Ohne HTTPS sperren Browser die Zwischenablage, dann bleibt der markierte Text
    try { await navigator.clipboard.writeText(l.value); toast('Link kopiert.'); } catch { toast('Bitte den markierten Link von Hand kopieren.'); }
  },
};

export function kontoHoerer() {
  const h = $('home');
  h.addEventListener('submit', async (e) => {
    const f = e.target as HTMLFormElement, art = f.dataset.form;
    if (!art) return;
    e.preventDefault();
    const knopf = f.querySelector<HTMLButtonElement>('button')!, meldung = f.querySelector('.warn')!;
    knopf.disabled = true;
    meldung.textContent = '';
    try { await FORMULARE[art](Object.fromEntries(new FormData(f)) as Record<string, string>); } catch (x) { meldung.textContent = (x as Error).message; } finally { knopf.disabled = false; }
  });
  h.addEventListener('click', async (e) => {
    const d = (e.target as Element).closest('button')?.dataset;
    if (!d?.k) return;
    try { await AKTIONEN[d.k](d.id ?? ''); } catch (x) { toast((x as Error).message); }
  });
  h.addEventListener('change', async (e) => {
    const s = e.target as HTMLSelectElement;
    if (!s.dataset.rolle) return;
    try { await ruf('PATCH', 'nutzer/' + s.dataset.rolle, { rolle: s.value }); toast('Rolle geändert.'); } catch (x) { toast((x as Error).message); }
    await kontoAuffrischen();
    if (z.konto?.rolle === 'admin') await firmaSeite(); else startseite();
  });
}
