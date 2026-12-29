/** Ansicht des Verteilers: Reiheneinbaugeräte je FI, verschiebbar mit Maus, Finger oder über die Seitenleiste. */
import { einheitenTabelle } from './einheiten';
import type { Aussenleiter, Belegung, WandGeraet } from '../modell/typen';
import { relaisWort } from '../rechnen/schaltungen';
import { finden, geraet, geraetName, neueId } from '../modell/projekt';
import { kreisVerschieben, aufschrift, leiterText, teKreis, type GruppenErgebnis, type VKreis } from '../rechnen/verteiler';
import { $, esc, farbe, kurz, toast, zahl } from './hilfen';
import { aendern, z, zeichnen } from './zustand';
import { anschlussBild, HAK } from './anschluss';
import { auswaehlen } from './werkzeuge';

const flaeche = $('vt');

/** Kurzname eines Stromkreises: erster Verbraucher und Raum */
export function kreisName(k: VKreis) {
  const geraete = (z.kreise.liste[k.nr]?.abschnitte ?? []).map((a) => geraet(z.S, a.nach)!).filter((x) => x.t !== 'dose');
  if (k.zuleitung) return 'Zuleitung ' + geraetName(geraete[0]);
  const d = geraete.find((x) => x.t !== 'switch') ?? geraete[0];
  return d ? geraetName(d) + (geraete.length > 1 ? ` +${geraete.length - 1}` : '') : '';
}

/** Wo Belegung und Größe des gezeigten Verteilers gespeichert sind: am Projekt oder am Unterverteiler */
export const halter = (): { belegung?: Belegung; reihen?: number; fiAnzahl?: number } => (z.verteiler?.zuleitung == null ? z.S : (geraet(z.S, z.verteiler.id) as WandGeraet));

/** Übernimmt die berechnete Belegung ins Projekt, bevor sie von Hand geändert wird. */
export function belegungAendern(f: (b: Belegung) => void) {
  const e = z.verteiler;
  if (!e || z.nurLesen) return zeichnen();
  if (!halter().belegung) toast('Ab jetzt ist die Belegung von Hand festgelegt.');
  aendern(() => {
    // Nur noch vorhandene Stromkreise übernehmen, die Außenleiter dabei festhalten
    const b: Belegung = {
      fis: e.gruppen.flatMap((g) => (g.fi ? [{ id: g.fi.id < 0 ? neueId(z.S) : g.fi.id, In: g.fi.In, ...(g.fi.selektiv ? { selektiv: true as const } : {}), kreise: g.kreise.map((k) => k.id) }] : [])),
      leiter: { ...e.leiter },
    };
    f(b);
    halter().belegung = b;
  });
}
/** Position der Gruppe statt ihrer ID: Automatik-IDs gelten nach der Übernahme nicht mehr. */
export const verschieben = (id: number, gruppe: number | null, vor: number | null = null) =>
  belegungAendern((b) => kreisVerschieben(b, id, gruppe == null ? null : b.fis[gruppe].id, vor));
export const leiterSetzen = (id: number, l: Aussenleiter) => belegungAendern((b) => { b.leiter[id] = l; });
export const automatik = () => aendern(() => { delete halter().belegung; });
export const fiHinzufuegen = () => belegungAendern((b) => { b.fis.push({ id: neueId(z.S), In: z.regeln!.verteiler.fiMindestNennstrom, kreise: [] }); });

function sicherung(k: VKreis) {
  const leiter = leiterText(k, z.verteiler!.leiter[k.id], ' '), stufe = z.pruefung!.kreise[k.nr].stufe;
  return `<button class="ls" data-ls="${k.id}" style="--te:${teKreis(k)};--kreis:${farbe(k.nr, '')}" aria-pressed="${z.sel === k.id}" aria-label="Stromkreis ${k.nr + 1}, ${esc(kreisName(k))}, ${aufschrift(k)}, ${leiter}"><b>${k.nr + 1}</b><span class="hebel"></span><strong>${aufschrift(k)}</strong><small>${leiter}</small>${stufe === 'ok' ? '' : `<i class="stufe ${stufe}"></i>`}</button>`;
}

function gruppe(g: GruppenErgebnis, i: number) {
  const r = z.regeln!.verteiler;
  const kopf = g.fi
    ? `<div class="fi" style="--te:4"><b>FI ${i + 1}</b><span class="hebel"></span><strong>${kurz(g.fi.In)} A${g.fiArt ? `, Typ ${g.fiArt}` : ''}${g.fi.selektiv ? ', S' : ''}</strong></div>`
    : '';
  const bedienung = g.fi
    ? `<label>Nennstrom <select data-fi-in="${i}">${[...new Set([...r.fiNennstroeme, g.fi.In])].sort((a, b) => a - b).map((n) => `<option value="${n}"${n === g.fi!.In ? ' selected' : ''}>${kurz(n)} A</option>`).join('')}</select></label><label class="chk"><input type="checkbox" data-fi-s="${i}"${g.fi.selektiv ? ' checked' : ''}>selektiv, Typ S</label><button data-fi-weg="${i}">Entfernen</button>`
    : '';
  return `<section class="gruppe" data-gruppe="${g.fi ? i : ''}"><header><h3>${g.fi ? 'FI ' + (i + 1) : 'Ohne FI'}</h3>${bedienung}</header><div class="schiene">${kopf}${g.kreise.map(sicherung).join('')}</div>${g.meldungen.map((m) => `<div class="stufe ${m.stufe}"><span>${esc(m.text)}</span></div>`).join('')}</section>`;
}

/** Knöpfe zum Umschalten zwischen Hausanschluss und Verteilern */
const reiter = () => { const l = z.pruefung?.verteiler ?? []; return `<div class="reiter" role="group" aria-label="Verteiler"><button data-v="${HAK}" aria-pressed="${z.v === HAK}">Hausanschluss</button>${l.map((v) => `<button data-v="${v.id}" aria-pressed="${z.v !== HAK && v.id === z.verteiler?.id}">${esc(v.name)}</button>`).join('')}</div>`; };
export function verteilerWaehlen(id: number) { z.v = id; z.sel = null; zeichnen(); }

export function verteilerZeichnen() {
  if (z.step !== 'verteiler') return;
  const e = z.verteiler;
  if (!e) { flaeche.innerHTML = `<p>${esc(z.regelFehler || 'Regeldatei wird geladen …')}</p>`; return; }
  if (z.v === HAK) { flaeche.innerHTML = reiter() + anschlussBild() + (z.pruefung?.einheiten ? '<h3>Wohnungen und Zähler</h3>' + einheitenTabelle() : ''); return; }
  if (!e.gruppen.length) { flaeche.innerHTML = reiter() + '<p>Noch keine Stromkreise. Schließen Sie zuerst im Schritt „Leitungen“ Geräte an diesen Verteiler an.</p>'; return; }
  const max = Math.max(...e.strom, 1);
  const fokus = flaeche.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.ls : undefined;
  flaeche.innerHTML = reiter() + `<div class="leiter" aria-label="Belastung der Außenleiter">${e.strom.map((s, i) => `<span>L${i + 1}</span><i><i style="width:${(s / max) * 100}%"></i></i><b>${zahl(s, 1)} A</b>`).join('')}</div>`
    + e.gruppen.map(gruppe).join('')
    + (e.relais.length ? `<section class="gruppe"><header><h3>Schaltgeräte</h3></header><div class="schiene">${e.relais.map((x) => `<div class="fi" style="--te:${Math.max(2, x.te)}"><b>${x.kennung}</b><strong>${relaisWort(x.key)}</strong></div>`).join('')}</div>${e.relais.map((x) => `<p class="note">${x.kennung}: ${esc(x.name)}</p>`).join('')}</section>` : '') + '<button data-fi-neu>FI hinzufügen</button>';
  if (z.nurLesen) for (const x of flaeche.querySelectorAll<HTMLButtonElement>('select,[data-fi-s],[data-fi-weg],[data-fi-neu]')) x.disabled = true;
  if (fokus) flaeche.querySelector<HTMLElement>(`[data-ls="${fokus}"]`)?.focus({ preventScroll: true });
}

/** Ausgewählter Stromkreis im Verteiler, sonst undefined */
export const gewaehlterKreis = () => {
  const t = finden(z.S, z.sel);
  return t?.k === 'cables' ? z.verteiler?.gruppen.flatMap((g) => g.kreise).find((k) => k.id === t.o.id) : undefined;
};

export function verteilerplanStarten() {
  let zug: { id: number; el: HTMLElement; x: number; y: number; an: boolean } | null = null, gezogen = false;
  const ziel = (e: PointerEvent) => {
    zug!.el.style.pointerEvents = 'none';
    const el = document.elementFromPoint(e.clientX, e.clientY);
    zug!.el.style.pointerEvents = '';
    return { gruppe: el?.closest<HTMLElement>('[data-gruppe]') ?? null, vor: el?.closest<HTMLElement>('[data-ls]') ?? null };
  };
  const markieren = (g: HTMLElement | null) => { for (const x of flaeche.querySelectorAll('.gruppe')) x.classList.toggle('ziel', x === g); };
  const beenden = () => {
    if (!zug) return;
    zug.el.style.transform = '';
    zug.el.classList.remove('zieht');
    markieren(null);
    zug = null;
  };

  flaeche.addEventListener('pointerdown', (e) => {
    gezogen = false;
    const el = (e.target as Element).closest<HTMLElement>('[data-ls]');
    if (e.button || !el || z.nurLesen) return;
    zug = { id: +el.dataset.ls!, el, x: e.clientX, y: e.clientY, an: false };
    el.setPointerCapture(e.pointerId);
  });
  flaeche.addEventListener('pointermove', (e) => {
    if (!zug) return;
    const dx = e.clientX - zug.x, dy = e.clientY - zug.y;
    if (!zug.an && Math.hypot(dx, dy) < 6) return;
    zug.an = true;
    zug.el.classList.add('zieht');
    zug.el.style.transform = `translate(${dx}px,${dy}px)`;
    markieren(ziel(e).gruppe);
  });
  flaeche.addEventListener('pointerup', (e) => {
    if (!zug) return;
    const { id, an } = zug, { gruppe: g, vor } = ziel(e);
    beenden();
    if (!an) return;
    gezogen = true;
    if (!g) return;
    z.sel = id;
    verschieben(id, g.dataset.gruppe ? +g.dataset.gruppe : null, vor ? +vor.dataset.ls! : null);
  });
  flaeche.addEventListener('pointercancel', beenden);
  flaeche.addEventListener('click', (e) => {
    // Nach dem Ziehen folgt noch ein Klick, der nichts auslösen soll
    if (gezogen) { gezogen = false; return; }
    const d = (e.target as Element).closest('button')?.dataset;
    if (!d) return;
    if (d.ls) auswaehlen(+d.ls);
    else if (d.v) verteilerWaehlen(+d.v);
    else if (d.fiWeg != null) belegungAendern((b) => { b.fis.splice(+d.fiWeg!, 1); });
    else if (d.fiNeu != null) fiHinzufuegen();
  });
  flaeche.addEventListener('change', (e) => {
    const s = e.target as HTMLSelectElement;
    if (s.dataset.fiIn != null) belegungAendern((b) => { b.fis[+s.dataset.fiIn!].In = +s.value; });
    else if (s.dataset.fiS != null) { const an = (e.target as HTMLInputElement).checked; belegungAendern((b) => { const f = b.fis[+s.dataset.fiS!]; if (an) f.selektiv = true; else delete f.selektiv; }); }
  });
}
