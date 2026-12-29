/** Prüfungen für Energietechnik: Hinweise je Gerät, Lastmanagement, Einspeisung und Anmeldungen. */
import { notbetrieb, pvRechnen } from './pv';
import type { AnmeldeStand, EnergieArt, Geraet, Projekt } from '../modell/typen';
import { ENERGIE, energieVon, istGesteuert, istQuelle, klaerpunkte } from '../modell/energie';
import { geraetName } from '../modell/projekt';
import type { Leiterstroeme } from './anschluss';
import { aufnahme } from './motor';
import type { Regeln } from './regeln';
import { passt, strom, zahlText as z, type Meldung } from './stromkreis';

export function energieHinweise(d: Geraet, name: string, r: Regeln): Meldung[] {
  const e = energieVon(d), l: Meldung[] = [], dazu = (stufe: Meldung['stufe'], text: string) => void l.push({ stufe, text: `„${name}“: ${text}` });
  if (!e || d.t !== 'big') return l;
  if (d.p == null && d.motor?.I == null) dazu('pruefen', 'Leistung fehlt, gerechnet mit der Annahme der Regeldatei.');
  if (e.art === 'wallbox' && !e.dc && d.fi !== 'B') dazu('pruefen', 'Ohne eingebaute Erkennung von Gleichfehlerströmen ist ein FI Typ B vorzusehen. Bitte beim Hersteller nachsehen und eintragen.');
  if (e.art === 'pv' && e.kwp == null) dazu('pruefen', 'Leistung der Module fehlt.');
  if (e.art === 'pv' && !d.fi) dazu('pruefen', 'Welchen FI-Typ der Wechselrichter braucht, sagt der Hersteller. Bitte eintragen.');
  if (e.art === 'speicher' && e.kwh == null) dazu('pruefen', 'Speicherkapazität fehlt.');
  for (const m of [...(pvRechnen(e, r)?.meldungen ?? []), notbetrieb(e, d.p)?.meldung]) if (m) dazu(m.stufe, m.text);
  if (e.ersatz && !e.notlast) dazu('pruefen', 'Last bei Netzausfall fehlt, der Ersatzbetrieb ist nicht gerechnet.');
  if (istQuelle(d) && d.steck) dazu('pruefen', 'Einspeisung über eine Steckdose: Zulässigkeit und Steckvorrichtung klären.');
  for (const p of klaerpunkte(e)) dazu(e.geklaert?.includes(p.k) ? 'ok' : 'pruefen', e.geklaert?.includes(p.k) ? p.text : `Noch nicht bestätigt: ${p.text}.`);
  return l;
}

/** Strom eines Geräts je belastetem Außenleiter */
export const geraetStrom = (d: Geraet, r: Regeln) => strom({ name: '', art: 'big', p: aufnahme(d, r), ph: d.ph, cos: d.cos }, r);

export interface Zuteilung { id: number; name: string; rang: number; I: number; bekommt: number }
/** Wer bekommt bei voller Last wie viel: der Rangfolge nach, bis die Obergrenze erreicht ist. Vereinfacht, als lägen alle auf demselben Außenleiter. */
export function zuteilen(S: Projekt, r: Regeln): Zuteilung[] {
  let frei = S.lastmanagement ?? Infinity;
  return S.devs.filter(istGesteuert).map((d) => ({ id: d.id, name: geraetName(d), rang: energieVon(d)!.rang!, I: geraetStrom(d, r) }))
    .sort((a, b) => a.rang - b.rang || a.id - b.id).map((x) => { const bekommt = Math.min(x.I, frei); frei -= bekommt; return { ...x, bekommt }; });
}

/** Rückspeisung am Hausanschluss. Sie verringert den Bedarf nie: Nachts und im Winter fehlt sie. */
export function einspeisungPruefen(quelle: Leiterstroeme, einphasig: boolean, grenze: number | undefined, r: Regeln): Meldung[] {
  const s = einphasig ? [quelle[0] + quelle[1] + quelle[2]] : quelle, max = Math.max(...s), l: Meldung[] = [];
  if (!max) return l;
  if (grenze != null) l.push({ stufe: passt(max, grenze) ? 'ok' : 'unzulaessig', text: `Einspeisung bis ${z(max)} A je Außenleiter von ${z(grenze, 0)} A am Hausanschluss. Der Bedarf wird dadurch nicht kleiner gerechnet.` });
  if (!r.energie) l.push({ stufe: 'pruefen', text: 'Die Regeldatei enthält keine Werte für die Einspeisung. Schieflast und Spannungsanhebung sind nicht geprüft.' });
  else if (!einphasig) {
    const schief = (max - Math.min(...s)) * r.spannung.einphasig;
    l.push({ stufe: passt(schief, r.energie.schieflastVA) ? 'ok' : 'unzulaessig', text: `Schieflast der Einspeisung ${z(schief, 0)} VA von höchstens ${z(r.energie.schieflastVA, 0)} VA` });
  }
  return l;
}

export interface AnmeldePunkt { k: string; text: string; grund: string; quelle: string; stand: AnmeldeStand }
/** Was beim Netzbetreiber und im Marktstammdatenregister anzumelden ist. Vorhandenes löst nichts aus, zählt aber in Summen mit. */
export function anmeldungen(S: Projekt, r: Regeln): AnmeldePunkt[] {
  const a = r.anmeldung, l: AnmeldePunkt[] = [], von = (...arten: EnergieArt[]) => S.devs.filter((d) => arten.includes(energieVon(d)?.art as EnergieArt));
  const neu = (ds: Geraet[]) => ds.some((d) => d.status !== 'bestand' && d.status !== 'vermutet');
  const kW = (d: Geraet) => (aufnahme(d, r) ?? r.annahmeLeistung.big) / 1000, summe = (ds: Geraet[], f = kW) => ds.reduce((s, d) => s + f(d), 0);
  const dazu = (k: string, text: string, grund: string, quelle: string) => void l.push({ k, text, grund, quelle, stand: S.anmeldungen?.[k]?.stand ?? 'offen' });
  const lade = von('wallbox'), pv = von('pv'), sp = von('speicher');
  if (neu(lade)) {
    const kva = summe(lade, (d) => kW(d) / (d.cos ?? 1));
    dazu('laden', 'Ladeeinrichtung dem Netzbetreiber mitteilen', 'vor der Inbetriebnahme', a?.quellen.laden ?? '');
    if (!a) dazu('ladenOk', 'Zustimmung des Netzbetreibers zur Ladeeinrichtung klären', 'Die Regeldatei nennt keine Schwelle', '');
    else if (kva > a.ladenZustimmungKva + 1e-9) dazu('ladenOk', 'Zustimmung des Netzbetreibers einholen', `zusammen ${z(kva)} kVA, nötig über ${z(a.ladenZustimmungKva)} kVA`, a.quellen.laden);
  }
  // Wärmepumpen und Klimaanlagen zählen je Art zusammen, Wallboxen und Speicher einzeln
  const steuerbar = a ? [...[...lade, ...sp].map((d) => [d]), von('waermepumpe'), von('klima')].filter((g) => neu(g) && summe(g) > a.steuerbarKw + 1e-9).flat() : [];
  if (!a && neu([...lade, ...sp, ...von('waermepumpe', 'klima')])) dazu('steuerbar', 'Steuerbarkeit durch den Netzbetreiber klären', 'Die Regeldatei nennt keine Schwelle', '');
  if (steuerbar.length) {
    const ohne = steuerbar.filter((d) => !energieVon(d)!.steuer);
    dazu('steuerbar', 'Als steuerbare Verbrauchseinrichtung anmelden', `${steuerbar.map(geraetName).join(', ')}: über ${z(a!.steuerbarKw)} kW${ohne.length ? `. Steuerleitung fehlt noch bei: ${ohne.map(geraetName).join(', ')}` : ''}`, a!.quellen.steuerbar);
  }
  if (neu([...pv, ...sp])) dazu('netz', 'Anschluss der Erzeugungsanlage beim Netzbetreiber anmelden', [...pv, ...sp].map((d) => ENERGIE[energieVon(d)!.art]).filter((x, i, y) => y.indexOf(x) === i).join(' und '), '');
  const frist = a ? `innerhalb von ${a.registerMonate === 1 ? 'einem Monat' : `${a.registerMonate} Monaten`} nach der Inbetriebnahme` : 'Frist beachten';
  if (neu(pv)) dazu('registerPv', 'Photovoltaik im Marktstammdatenregister eintragen', `${frist}, durch den Betreiber`, a?.quellen.register ?? '');
  if (neu(sp)) dazu('registerSp', 'Speicher im Marktstammdatenregister eintragen', `${frist}, durch den Betreiber, auch zusätzlich zur Photovoltaik`, a?.quellen.register ?? '');
  return l;
}
