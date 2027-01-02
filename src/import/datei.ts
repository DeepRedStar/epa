/** Liest DXF, PDF und Bilder als Vorlage ein. */
import type { Vorlage } from '../modell/typen';
import type { VorlagenDatei } from '../ui/zustand';
import type { Antwort } from './ifc.worker';
import type { IfcErgebnis } from './ifcprojekt';
import { dxfLesen, type Zeichnung } from './dxf';

/** Fehler mit einem Text, der dem Nutzer gezeigt werden darf */
export class ImportFehler extends Error {}

export const istIfc = (f: File) => /\.ifc$/i.test(f.name);

/** Liest ein Gebäudemodell. Der Baustein dafür wird erst hier geladen. */
export async function ifcDateiLesen(f: File): Promise<IfcErgebnis> {
  const daten = await f.arrayBuffer();
  if (!/^\s*(\/\*[\s\S]*?\*\/\s*)?ISO-10303-21/.test(new TextDecoder('latin1').decode(daten.slice(0, 2000)))) throw new ImportFehler('Das ist keine lesbare IFC-Datei. Bitte im Programm als IFC im STEP-Format speichern, nicht als ifcXML.');
  const w = new Worker(new URL('./ifc.worker.ts', import.meta.url), { type: 'module' });
  try {
    const a = await new Promise<Antwort>((gut, schlecht) => {
      w.onmessage = (e: MessageEvent<Antwort>) => gut(e.data);
      w.onerror = (e) => schlecht(Error(e.message));
      w.postMessage(daten, [daten]);
    });
    if ('fehler' in a) throw Error(a.fehler);
    if (!a.ergebnis) throw new ImportFehler('In diesem Modell stehen keine Wände, die die App lesen kann.');
    return a.ergebnis;
  } catch (e) {
    if (e instanceof ImportFehler) throw e;
    console.error(e);
    throw new ImportFehler('Dieses IFC-Modell konnte nicht gelesen werden. Es ist beschädigt oder zu groß für diesen Browser.');
  } finally { w.terminate(); }
}

const MAX_KANTE = 1800;

export async function dateiLesen(f: File): Promise<{ datei: VorlagenDatei; vorlage: Omit<Vorlage, 'id'> }> {
  const art = f.name.split('.').pop()!.toLowerCase();
  if (art === 'ifczip') throw new ImportFehler('Bitte die ifcZIP-Datei erst entpacken und dann die IFC-Datei wählen.');
  if (art === 'dwg') throw new ImportFehler('DWG-Dateien kann die App nicht lesen. Bitte den Plan als DXF speichern und diese Datei wählen.');
  if (art === 'dxf') return dxf(await f.arrayBuffer());

  const cv = document.createElement('canvas'), ctx = cv.getContext('2d')!;
  const grund = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); };
  if (art === 'pdf') {
    const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const lader = pdfjs.getDocument({ data: await f.arrayBuffer() });
    try {
      const seite = await (await lader.promise).getPage(1), v = seite.getViewport({ scale: 1 });
      const viewport = seite.getViewport({ scale: MAX_KANTE / Math.max(v.width, v.height) });
      cv.width = viewport.width;
      cv.height = viewport.height;
      grund();
      await seite.render({ canvas: cv, canvasContext: ctx, viewport }).promise;
    } finally { await lader.destroy(); }
  } else {
    const bild = new Image(), url = URL.createObjectURL(f);
    try {
      bild.src = url;
      await bild.decode().catch(() => { throw new ImportFehler('Dieses Bild lässt sich nicht öffnen. Möglich sind DXF, PDF, PNG und JPG.'); });
      const k = Math.min(1, MAX_KANTE / Math.max(bild.naturalWidth, bild.naturalHeight));
      cv.width = bild.naturalWidth * k || 1200;
      cv.height = bild.naturalHeight * k || 900;
      grund();
      ctx.drawImage(bild, 0, 0, cv.width, cv.height);
    } finally { URL.revokeObjectURL(url); }
  }
  // Startwert 12 m Breite, der Nutzer setzt danach den Maßstab
  return { datei: { src: cv.toDataURL('image/jpeg', 0.72) }, vorlage: { k: 'img', w: cv.width, h: cv.height, s: 12 / cv.width, on: true, off: [] } };
}

function dxf(b: ArrayBuffer): { datei: VorlagenDatei; vorlage: Omit<Vorlage, 'id'> } {
  let text: string, d: Zeichnung;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { text = new TextDecoder('windows-1252').decode(b); }
  try { d = dxfLesen(text); } catch {
    throw new ImportFehler('In dieser DXF-Datei wurden keine lesbaren Linien gefunden. Speichern Sie sie als Text-DXF, nicht als binäre DXF.');
  }
  const ebenen = Object.keys(d.layers), waende = ebenen.filter((q) => /wand|wänd|wall|mauer/i.test(q));
  return {
    datei: { layers: d.layers },
    vorlage: { k: 'dxf', w: d.w, h: d.h, s: d.s, o: d.o, on: true, off: waende.length ? ebenen.filter((q) => !waende.includes(q)) : [] },
  };
}
