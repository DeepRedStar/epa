/**
 * Lässt Freigaben und Protokolle in einem eigenen Thread rechnen. Große Projekte brauchen Sekunden,
 * und im Hauptprozess stünde der Server solange für alle still.
 */
import { Worker } from 'node:worker_threads';
import type { Antwort, Rechner } from './aufgaben';
import { Ausgelastet } from './geheimnis';

/** Das Projekt ist für eine Berechnung auf dem Server zu groß */
export class ZuAufwendig extends Error {}

/** Der Thread rechnet eins nach dem anderen, bricht nach `grenze` Millisekunden ab, bevor der Browser nach 20 Sekunden aufgibt, und endet, wenn eine Minute nichts zu tun war. */
export function rechnerStarten(datei: URL, grenze = 15_000): Rechner {
  let w: Worker | undefined, kette: Promise<unknown> = Promise.resolve(), ruhe: NodeJS.Timeout | undefined, wartend = 0;
  const beenden = () => { void w?.terminate(); w = undefined; };
  const holen = () => {
    if (w) return w;
    const neu = new Worker(datei, { execArgv: [], env: {}, resourceLimits: { maxOldGenerationSizeMb: 512 } });
    const weg = () => { if (w === neu) w = undefined; };
    // Ein Fehler ohne Empfänger würde den ganzen Server beenden
    neu.on('error', weg);
    neu.on('exit', weg);
    neu.unref();
    return (w = neu);
  };
  const einmal = (nachricht: unknown) => new Promise<unknown>((ok, nein) => {
    clearTimeout(ruhe);
    const t = holen();
    const fertig = (f: () => void) => {
      clearTimeout(uhr);
      t.off('message', da).off('error', fehler);
      ruhe = setTimeout(beenden, 60_000).unref();
      f();
    };
    const zuViel = () => { beenden(); fertig(() => nein(new ZuAufwendig('Dieses Projekt ist zu groß, um es auf dem Server zu berechnen. Bitte teilen Sie es auf mehrere Projekte auf.'))); };
    const da = (a: Antwort) => fertig(() => ('ergebnis' in a ? ok(a.ergebnis) : nein(Object.assign(Error(a.fehler), { stack: a.stapel }))));
    const fehler = (e: NodeJS.ErrnoException) => (e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? zuViel() : fertig(() => nein(e)));
    const uhr = setTimeout(zuViel, grenze);
    t.on('message', da).on('error', fehler).postMessage(nachricht);
  });
  return (async (art, eingabe) => {
    if (wartend >= 20) throw new Ausgelastet('Der Server rechnet gerade an mehreren Projekten. Bitte gleich noch einmal versuchen.');
    wartend++;
    const lauf = kette.then(() => einmal({ art, eingabe }));
    kette = lauf.catch(() => {});
    try { return await lauf; } finally { wartend--; }
  }) as Rechner;
}
