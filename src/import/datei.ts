/** Liest DXF, PDF und Bilder als Vorlage ein. */
import type { Vorlage } from '../modell/typen';
import type { VorlagenDatei } from '../ui/zustand';
import { dxfLesen, type Zeichnung } from './dxf';

/** Fehler mit einem Text, der dem Nutzer gezeigt werden darf */
export class ImportFehler extends Error {}

const MAX_KANTE = 1800;

export async function dateiLesen(f: File): Promise<{ datei: VorlagenDatei; vorlage: Omit<Vorlage, 'id'> }> {
  const art = f.name.split('.').pop()!.toLowerCase();
  if (art === 'ifc') throw new ImportFehler('IFC-Modelle kann die App noch nicht lesen. Exportieren Sie den Grundriss vorerst als DXF oder PDF.');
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
    vorlage: { k: 'dxf', w: d.w, h: d.h, s: d.s, on: true, off: waende.length ? ebenen.filter((q) => !waende.includes(q)) : [] },
  };
}
