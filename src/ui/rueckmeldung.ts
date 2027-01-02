/** Rückmeldung geben: baut einen Text zum Kopieren oder eine vorausgefüllte Meldung. Abgesendet wird sie nur von Hand. */
import { browserName } from './browsername';
import { $, esc, toast } from './hilfen';
import { SCHRITTE } from './werkzeuge';
import { z } from './zustand';

const ARTEN: Record<string, { name: string; frage: string; vorlage: string }> = {
  fehler: { name: 'Etwas funktioniert nicht', frage: 'Was haben Sie getan, und was ist passiert?', vorlage: 'fehler.yml' },
  fachlich: { name: 'Fachlich falsch oder unvollständig', frage: 'Was stimmt nicht, und wie wäre es richtig?', vorlage: 'fachlich.yml' },
  vorschlag: { name: 'Vorschlag', frage: 'Was fehlt Ihnen, und wobei würde es helfen?', vorlage: 'vorschlag.yml' },
};

/** Bewusst ohne Projektname, Konto und Adresse der Installation */
const umgebung = () => `Version ${__VERSION__}, ${z.ablage.art === 'server' ? 'eigener Server' : 'nur Browser'}, ${browserName(navigator.userAgent)}, ${z.P ? `Schritt „${SCHRITTE[z.step].name}“` : 'Startseite'}`;

function oeffnen() {
  const d = $<HTMLDialogElement>('rueckmeldungDialog'), wo = umgebung(), github = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(__QUELLCODE__);
  d.innerHTML = `<h2>Rückmeldung geben</h2><label>Worum geht es?<select id="rm-art">${Object.entries(ARTEN).map(([k, a]) => `<option value="${k}">${esc(a.name)}</option>`).join('')}</select></label>
    <label><span id="rm-frage"></span><textarea id="rm-text" rows="6" maxlength="1500"></textarea></label>
    <p class="note">Bitte keine Namen, Adressen oder andere Kundendaten eintragen. Mitgegeben wird nur: ${esc(wo)}. Diese Meldung geht erst hinaus, wenn Sie sie selbst absenden.</p>
    <div class="knoepfe"><button id="rm-zu">Schließen</button>${github ? '<a class="knopf" id="rm-github" target="_blank" rel="noopener">Bei GitHub melden</a>' : ''}<button class="go" id="rm-kopie">Text kopieren</button></div>
    ${github ? '<p class="note">GitHub verlangt ein Konto, die Meldung ist öffentlich. Ohne Konto: Text kopieren und dort einfügen, wo Sie von der App gelesen haben.</p>' : ''}`;
  const art = $<HTMLSelectElement>('rm-art'), text = $<HTMLTextAreaElement>('rm-text');
  const auffrischen = () => {
    const a = ARTEN[art.value], link = $<HTMLAnchorElement>('rm-github');
    $('rm-frage').textContent = a.frage;
    if (link) link.href = `${__QUELLCODE__}/issues/new?${new URLSearchParams({ template: a.vorlage, beschreibung: text.value, umgebung: wo })}`;
  };
  art.onchange = text.oninput = auffrischen;
  auffrischen();
  $('rm-zu').onclick = () => d.close();
  $('rm-kopie').onclick = async () => {
    if (!text.value.trim()) return text.focus();
    const inhalt = `${ARTEN[art.value].name}\n\n${text.value.trim()}\n\n(Elektroplaner, ${wo})`;
    try { await navigator.clipboard.writeText(inhalt); d.close(); toast('Text kopiert. Fügen Sie ihn dort ein, wo Sie antworten möchten.', 6000); } catch {
      // Ohne HTTPS gibt der Browser die Zwischenablage nicht frei
      text.value = inhalt;
      text.select();
      toast('Bitte den markierten Text selbst kopieren.', 6000);
    }
  };
  d.showModal();
}
export const rueckmeldungStarten = () => document.addEventListener('click', (e) => { if ((e.target as Element).closest('[data-rueckmeldung]')) oeffnen(); });
