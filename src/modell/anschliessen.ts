/** Verbindet Geräte selbsttätig, je nach Klemmstelle von Gerät zu Gerät oder über Abzweigdosen. */
import type { Geraet, Projekt, Punkt, WandGeraet } from './typen';
import { abstand, anStelle } from './geometrie';
import { geschoss, geschossVon } from './geschosse';
import { geraet, istVerteiler, naechsteWand, neueId, verbunden, verteiler, wand } from './projekt';
import { ohneNetz } from './schaltung';
import { raumVon } from './raeume';

/** Abzweigdosen sitzen in der oberen Installationszone */
const UNTER_DECKE = 0.3;
export const dosenHoehe = (H: number) => +(H - UNTER_DECKE).toFixed(3);

const geraetOrt = (S: Projekt, d: Geraet): Punkt => (d.t === 'lamp' ? [d.x, d.y] : anStelle(wand(S, d.w)!, d.s));
const leitung = (S: Projekt, a: number, b: number) => { if (!verbunden(S, a, b)) S.cables.push({ id: neueId(S), a, b }); };

/** Geräte, die über gemeinsame Schalter zusammenhängen, in der Reihenfolge der Leitung: erst Bedienstellen, dann Lasten */
function zusammen(S: Projekt): number[][] {
  const offen = new Set(S.gruppen.filter((g) => !g.steuerung)), r: number[][] = S.gruppen.filter((g) => g.steuerung && g.lasten.length).map((g) => [...g.lasten]);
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
    r.push([...ids]);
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

/** Je Raum eine Dose, die Dosen hintereinander, jedes Gerät mit eigener Leitung zur Dose seines Raums */
function ueberDosen(S: Projekt, ids: number[]) {
  const raeume = new Map<string, number[]>();
  for (const id of ids) { const d = geraet(S, id)!, k = geschossVon(S, d) + ':' + (raumVon(S, d)?.id ?? ''); raeume.set(k, [...(raeume.get(k) ?? []), id]); }
  let vor: number | null = null;
  for (const l of raeume.values()) {
    const da = S.devs.find((d) => d.t === 'dose' && S.cables.some((c) => (c.a === d.id && l.includes(c.b)) || (c.b === d.id && l.includes(c.a))));
    const dose: number = da?.id ?? doseSetzen(S, l);
    if (vor != null) leitung(S, vor, dose);
    for (const id of l) leitung(S, dose, id);
    vor = dose;
  }
}

/**
 * Schließt alles Offene an: Unterverteiler an den Hauptverteiler, jede Schaltung gemeinsam und jedes übrige Gerät mit
 * eigener Leitung an den nächsten Verteiler im selben Geschoss, sonst an den Hauptverteiler.
 */
export function offeneAnschliessen(S: Projekt) {
  const b = verteiler(S);
  if (!b) return;
  for (const d of S.devs) if (d.t === 'sub') leitung(S, b.id, d.id);
  const orte = S.devs.filter(istVerteiler), dosen = S.klemmen === 'abzweig';
  const speisen = (id: number) => {
    if (verbunden(S, b.id, id)) return;
    const d = geraet(S, id)!, g = geschossVon(S, d);
    const nah = orte.filter((o) => geschossVon(S, o) === g).sort((x, y) => entfernung(S, x, d) - entfernung(S, y, d))[0];
    leitung(S, nah?.id ?? b.id, id);
  };
  const rollladen = new Map<number, number>(), vonHand = new Set(S.gruppen.filter((g) => g.art === 'jalousie' && !g.steuerung).flatMap((g) => g.stellen));
  for (const ids of zusammen(S)) {
    if (ids.every((id) => verbunden(S, b.id, id))) continue;
    // Antriebe brauchen wenig Strom: Ihre Schalter hängen je Geschoss hintereinander an einem Stromkreis
    const g = geschossVon(S, geraet(S, ids[0])!), vor = vonHand.has(ids[0]) && !dosen ? rollladen.get(g) : undefined;
    if (vonHand.has(ids[0])) rollladen.set(g, ids[0]);
    if (vor != null) { leitung(S, vor, ids[0]); ids.forEach((id, i) => { if (i) leitung(S, ids[i - 1], id); }); continue; }
    if (dosen && ids.length > 1) {
      const erste = S.devs.length;
      ueberDosen(S, ids);
      // Die Zuleitung kommt in die Dose der ersten Bedienstelle
      speisen(S.devs[erste]?.id ?? ids[0]);
    } else { ids.forEach((id, i) => { if (i) leitung(S, ids[i - 1], id); }); speisen(ids[0]); }
  }
  for (const d of [...S.devs]) if (!istVerteiler(d) && !ohneNetz(S, d)) speisen(d.id);
}

/** Verwirft alle Leitungen und Abzweigdosen und schließt neu an, zum Beispiel nach dem Wechsel der Klemmstelle. */
export function neuVerlegen(S: Projekt) {
  S.cables = [];
  S.devs = S.devs.filter((d) => d.t !== 'dose');
  // Von Hand gewählte Belegungen gehören zu den alten Leitungen
  delete S.belegung;
  for (const d of S.devs) if (d.t === 'sub') delete d.belegung;
  offeneAnschliessen(S);
}
