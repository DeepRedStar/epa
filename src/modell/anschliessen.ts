/** Verbindet Geräte selbsttätig, je nach Klemmstelle von Gerät zu Gerät oder über Abzweigdosen. */
import { MODUL } from './rahmen';
import type { Geraet, Projekt, Punkt, Schaltgruppe, WandGeraet } from './typen';
import { abstand, anStelle } from './geometrie';
import { geschoss, geschossVon } from './geschosse';
import { einsaetze, geraet, istVerteiler, naechsteWand, neueId, verbunden, verteiler, wand } from './projekt';
import { imVerteiler, ohneNetz } from './schaltung';
import { raumVon } from './raeume';

/** Abzweigdosen sitzen in der oberen Installationszone */
const UNTER_DECKE = 0.3;
export const dosenHoehe = (H: number) => +(H - UNTER_DECKE).toFixed(3);

const geraetOrt = (S: Projekt, d: Geraet): Punkt => (d.t === 'lamp' ? [d.x, d.y] : anStelle(wand(S, d.w)!, d.s));
const leitung = (S: Projekt, a: number, b: number) => { if (!verbunden(S, a, b)) S.cables.push({ id: neueId(S), a, b }); };

/** Geräte, die über gemeinsame Schalter zusammenhängen, in der Reihenfolge der Leitung: erst Bedienstellen, dann Lasten */
function zusammen(S: Projekt): { ids: number[]; gruppen: Schaltgruppe[] }[] {
  const offen = new Set(S.gruppen.filter((g) => !g.steuerung)), r: { ids: number[]; gruppen: Schaltgruppe[] }[] = S.gruppen.filter((g) => g.steuerung && g.lasten.length).map((g) => ({ ids: [...g.lasten], gruppen: [g] }));
  for (const start of S.gruppen) {
    if (!offen.delete(start)) continue;
    const teil = [start];
    for (const g of teil) for (const h of offen) if (h.stellen.some((id) => g.stellen.includes(id))) { offen.delete(h); teil.push(h); }
    const ids = new Set<number>(teil.flatMap((g) => g.stellen));
    // Lasten jeweils zur nächstgelegenen weiter
    const lasten = new Set(teil.flatMap((g) => g.lasten));
    let ort = geraet(S, [...ids].at(-1) ?? -1);
    while (lasten.size) {
      const von = ort, nah = [...lasten].map((id) => geraet(S, id)!).sort((a, b) => (von ? entfernung(S, von, a) - entfernung(S, von, b) : 0))[0];
      lasten.delete(nah.id);
      ids.add(nah.id);
      ort = nah;
    }
    r.push({ ids: [...ids], gruppen: teil });
  }
  return r;
}
const entfernung = (S: Projekt, a: Geraet, b: Geraet) => abstand(geraetOrt(S, a), geraetOrt(S, b)) + (geschossVon(S, a) === geschossVon(S, b) ? 0 : 1000);

function doseSetzen(S: Projekt, ids: number[]): number {
  const geraete = ids.map((id) => geraet(S, id)!), an = geraete.find((d): d is WandGeraet => d.t !== 'lamp'), g = geschossVon(S, geraete[0]), id = neueId(S), h = dosenHoehe(geschoss(S, g)!.H);
  if (an) S.devs.push({ id, t: 'dose', w: an.w, s: an.s, d: an.d, h });
  else {
    const n = naechsteWand(S, g, geraetOrt(S, geraete[0]));
    S.devs.push({ id, t: 'dose', w: n.w.id, s: n.s, d: n.d, h });
  }
  return id;
}

/**
 * Je Raum eine Dose, die Dosen hintereinander. Schalter und Steckdosen haben eine eigene Leitung zur Dose ihres Raums, gemeinsam
 * geschaltete Leuchten hängen aneinander: ein Kabel zur ersten, von dort weiter zur nächsten.
 */
function ueberDosen(S: Projekt, ids: number[]) {
  const raeume = new Map<string, number[]>();
  for (const id of ids) { const d = geraet(S, id)!, k = geschossVon(S, d) + ':' + (raumVon(S, d)?.id ?? ''); raeume.set(k, [...(raeume.get(k) ?? []), id]); }
  let vor: number | null = null;
  for (const l of raeume.values()) {
    const da = S.devs.find((d) => d.t === 'dose' && S.cables.some((c) => (c.a === d.id && l.includes(c.b)) || (c.b === d.id && l.includes(c.a))));
    const dose: number = da?.id ?? doseSetzen(S, l);
    if (vor != null) leitung(S, vor, dose);
    const letzte = new Map<number | undefined, number>();
    for (const id of l) {
      const leuchte = geraet(S, id)!.t === 'lamp', g = leuchte ? S.gruppen.find((x) => x.lasten.includes(id))?.id : undefined;
      leitung(S, (leuchte && letzte.get(g)) || dose, id);
      if (leuchte) letzte.set(g, id);
    }
    vor = dose;
  }
}

/** Was höchstens an einen Stromkreis kommt; steht in der Regeldatei. Ohne Angaben fasst die App unbegrenzt zusammen. */
export interface Kreisgrenzen { steckdosen: number; leuchten: number; leistung: number; annahme: { socket: number; lamp: number } }

/** Fertig verdrahtetes Stück, das an seinem `kopf` in einen Stromkreis eingeschleift wird */
interface Teil { ids: number[]; kopf: number }

/** Teilt so auf, dass keine Grenze überschritten wird, und möglichst gleichmäßig: aus neun werden fünf und vier, nicht acht und eins. */
function aufteilen(S: Projekt, teile: Teil[], g?: Kreisgrenzen): Teil[][] {
  if (!g) return [teile];
  const zaehlen = (l: Teil[]) => {
    const d = l.flatMap((x) => x.ids).map((id) => geraet(S, id)!);
    return [d.filter((x) => x.t === 'socket').length / g.steckdosen, d.filter((x) => x.t === 'lamp').length / g.leuchten, d.reduce((s, x) => s + (x.t === 'socket' || x.t === 'lamp' ? x.p ?? g.annahme[x.t] : 0), 0) / g.leistung];
  };
  const n = Math.max(1, ...zaehlen(teile).map((x) => Math.ceil(x - 1e-9))), r: Teil[][] = [[]], ziel = Math.max(...zaehlen(teile)) / n;
  for (const x of teile) {
    const jetzt = r[r.length - 1], mit = Math.max(...zaehlen([...jetzt, x])), bisher = Math.max(...zaehlen(jetzt));
    if (jetzt.length && (mit > 1 + 1e-9 || (bisher >= ziel - 1e-9 && r.length < n))) r.push([x]);
    else jetzt.push(x);
  }
  return r;
}

/**
 * Schließt alles Offene an, immer an den nächsten Verteiler im selben Geschoss, sonst an den Hauptverteiler:
 * Unterverteiler direkt, Großgeräte und Schaltungen über Verteiler, Bus oder Funk mit eigener Leitung. Steckdosen kommen je Raum an
 * einen Stromkreis, Licht je Geschoss, oder beides je Raum zusammen (`kreisart`).
 */
export function offeneAnschliessen(S: Projekt, grenzen?: Kreisgrenzen) {
  const b = verteiler(S);
  if (!b) return;
  for (const d of S.devs) if (d.t === 'sub') leitung(S, b.id, d.id);
  const orte = S.devs.filter(istVerteiler), dosen = S.klemmen === 'abzweig';
  const quelle = (id: number) => naechsterVerteiler(S, id, orte) ?? b;
  const speisen = (id: number) => { if (!verbunden(S, b.id, id)) leitung(S, quelle(id).id, id); };
  const sammlung = new Map<string, Teil[]>();
  const sammeln = (teil: Teil) => {
    const d = geraet(S, teil.ids[0])!, raum = raumVon(S, d), licht = S.kreisart !== 'raum' && d.t !== 'socket';
    // Licht draußen bleibt für sich: Dort ist Feuchtigkeit der häufigste Grund, dass ein FI auslöst
    const ort = licht ? (raum?.art === 'aussen' ? 'aussen' : 'licht') : raum?.id ?? 'g' + d.id, k = [quelle(d.id).id, geschossVon(S, d), ort].join(':');
    sammlung.set(k, [...(sammlung.get(k) ?? []), teil]);
  };
  const rollladen = new Map<number, number>(), vonHand = new Set(S.gruppen.filter((g) => g.art === 'jalousie' && !g.steuerung).flatMap((g) => g.stellen));
  for (const { ids, gruppen } of zusammen(S)) {
    if (ids.every((id) => verbunden(S, b.id, id))) continue;
    // Antriebe brauchen wenig Strom: Ihre Schalter hängen je Geschoss hintereinander an einem Stromkreis
    const g = geschossVon(S, geraet(S, ids[0])!), vor = vonHand.has(ids[0]) && !dosen ? rollladen.get(g) : undefined;
    if (vonHand.has(ids[0])) rollladen.set(g, ids[0]);
    if (vor != null) { leitung(S, vor, ids[0]); ids.forEach((id, i) => { if (i) leitung(S, ids[i - 1], id); }); continue; }
    // Schaltgeräte im Verteiler brauchen eigene Adern bis dorthin, was schon teilweise angeschlossen ist, behält seinen Stromkreis
    const allein = vonHand.has(ids[0]) || gruppen.some(imVerteiler) || ids.some((id) => verbunden(S, b.id, id));
    let kopf = ids[0];
    if (dosen && ids.length > 1) {
      const erste = S.devs.length;
      ueberDosen(S, ids);
      // Die Zuleitung kommt in die Dose der ersten Bedienstelle
      kopf = S.devs[erste]?.id ?? kopf;
    } else ids.forEach((id, i) => { if (i) leitung(S, ids[i - 1], id); });
    if (allein) speisen(kopf);
    else sammeln({ ids, kopf });
  }
  const versorgt = new Set([...sammlung.values()].flatMap((l) => l.flatMap((x) => x.ids)));
  for (const d of [...S.devs]) {
    if (istVerteiler(d) || versorgt.has(d.id) || ohneNetz(S, d) || verbunden(S, b.id, d.id)) continue;
    if (d.t === 'socket' && d.eigen) speisen(d.id);
    else if (d.t === 'socket' || d.t === 'lamp' || d.t === 'switch') sammeln({ ids: [d.id], kopf: d.id });
    else if (d.t !== 'dose') speisen(d.id);
  }
  for (const [k, teile] of sammlung) {
    // Vom Verteiler aus jeweils zum nächstgelegenen Stück weiter
    const offen = [...teile], reihe: Teil[] = [];
    for (let ort = geraet(S, +k.split(':')[0])!; offen.length;) {
      const nah = offen.reduce((a, x) => (entfernung(S, ort, geraet(S, x.kopf)!) < entfernung(S, ort, geraet(S, a.kopf)!) - 1e-9 ? x : a));
      offen.splice(offen.indexOf(nah), 1);
      reihe.push(nah);
      ort = geraet(S, nah.kopf)!;
    }
    for (const kreis of aufteilen(S, reihe, grenzen)) einschleifen(S, kreis, dosen, speisen);
  }
  for (const d of [...S.devs]) if (d.t === 'dose') speisen(d.id);
}

/** Verbindet die Stücke eines Stromkreises hintereinander, mit Abzweigdosen über eine Dose je Raum */
function einschleifen(S: Projekt, teile: Teil[], dosen: boolean, speisen: (id: number) => void) {
  const raum = (id: number) => { const d = geraet(S, id)!; return geschossVon(S, d) + ':' + (raumVon(S, d)?.id ?? ''); }, jeRaum = new Map<string, number>(), leuchte = new Map<string, number>();
  if (dosen) for (const x of teile) if (geraet(S, x.kopf)!.t === 'dose') jeRaum.set(raum(x.kopf), x.kopf);
  let vor: number | null = null;
  for (const x of teile) {
    let kopf = x.kopf;
    const d = geraet(S, kopf)!;
    if (dosen && teile.length > 1 && d.t !== 'dose') {
      const r = raum(kopf), dose = jeRaum.get(r) ?? doseSetzen(S, [kopf]);
      jeRaum.set(r, dose);
      leitung(S, (d.t === 'lamp' && leuchte.get(r)) || dose, kopf);
      if (d.t === 'lamp') leuchte.set(r, kopf);
      kopf = dose;
    }
    if (vor == null) speisen(kopf);
    else if (vor !== kopf) leitung(S, vor, kopf);
    vor = kopf;
  }
}

const naechsterVerteiler = (S: Projekt, id: number, orte = S.devs.filter(istVerteiler)) => {
  const d = geraet(S, id)!, g = geschossVon(S, d);
  return orte.filter((o) => geschossVon(S, o) === g).sort((x, y) => entfernung(S, x, d) - entfernung(S, y, d))[0];
};

/**
 * Gibt einer Steckdose ihren eigenen Stromkreis: Sie kommt aus der bisherigen Reihe heraus, die Nachbarn bleiben verbunden, und
 * bekommt eine Leitung zum Verteiler. Vorhandene Leitungen rührt die App nicht an, dann ist das Ergebnis `false`.
 */
export function eigenerKreis(S: Projekt, id: number): boolean {
  const d = geraet(S, id), haupt = verteiler(S);
  if (d?.t !== 'socket') return false;
  const eigene = S.cables.filter((c) => c.a === id || c.b === id);
  if (eigene.some((c) => c.status)) return false;
  d.eigen = true;
  if (!haupt) return true;
  const nachbarn = eigene.map((c) => (c.a === id ? c.b : c.a));
  S.cables = S.cables.filter((c) => !eigene.includes(c));
  // Zuerst der Nachbar, der noch am Verteiler hängt
  nachbarn.sort((x, y) => +verbunden(S, haupt.id, y) - +verbunden(S, haupt.id, x));
  const quelle = (naechsterVerteiler(S, id) ?? haupt).id;
  for (const n of nachbarn.slice(1)) leitung(S, nachbarn[0], n);
  // Die Vorgaben des alten Stromkreises gelten weiter für den Rest
  const wurzel = eigene.find((c) => c.kreis), neu = wurzel && nachbarn.length > 1 && istVerteiler(geraet(S, nachbarn[0])!) ? S.cables.find((c) => c.a === nachbarn[0] && c.b === nachbarn[1]) : undefined;
  if (neu) neu.kreis = wurzel!.kreis;
  if (!S.cables.some((c) => [c.a, c.b].includes(id) && [c.a, c.b].includes(quelle))) S.cables.push({ id: neueId(S), a: quelle, b: id });
  return true;
}
/** Nimmt aus einer Mehrfachsteckdose die linke oder rechte heraus. Sie bleibt im selben Rahmen und bekommt einen eigenen Stromkreis. */
export function einsatzAbtrennen(S: Projekt, id: number, seite: 'links' | 'rechts'): number | null {
  const d = geraet(S, id);
  if (d?.t !== 'socket' || d.status || einsaetze(d) < 2) return null;
  // Von der Seite d = 1 aus gesehen läuft die Wand von links nach rechts
  const n = einsaetze(d), v = (seite === 'rechts' ? 1 : -1) * d.d, neu: WandGeraet = { id: neueId(S), t: 'socket', w: d.w, s: d.s + (v * (n - 1) * MODUL) / 2, d: d.d, h: d.h, ...(d.ip ? { ip: d.ip } : {}) };
  S.devs.push(neu);
  d.s -= (v * MODUL) / 2;
  if (n > 2) d.fach = n - 1; else delete d.fach;
  eigenerKreis(S, neu.id);
  return neu.id;
}

/** Verwirft alle Leitungen und Abzweigdosen und schließt neu an, zum Beispiel nach dem Wechsel der Klemmstelle. */
export function neuVerlegen(S: Projekt, grenzen?: Kreisgrenzen) {
  S.cables = [];
  S.devs = S.devs.filter((d) => d.t !== 'dose');
  // Von Hand gewählte Belegungen gehören zu den alten Leitungen
  delete S.belegung;
  for (const d of S.devs) if (d.t === 'sub') delete d.belegung;
  offeneAnschliessen(S, grenzen);
}
