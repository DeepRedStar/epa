/** Fotos: aufnehmen, verkleinern, anzeigen. Beim Verkleinern fallen Angaben der Kamera wie der Standort weg. */
import { ServerFehler } from './ablage';
import { esc, toast, toastWeg } from './hilfen';
import { aendern, vorlagen, z, zeichnen } from './zustand';

const KANTE = 1600;

async function verkleinern(f: File): Promise<string> {
  const url = URL.createObjectURL(f), bild = new Image();
  try {
    bild.src = url;
    await bild.decode();
    const k = Math.min(1, KANTE / Math.max(bild.naturalWidth, bild.naturalHeight)), cv = document.createElement('canvas');
    cv.width = Math.round(bild.naturalWidth * k);
    cv.height = Math.round(bild.naturalHeight * k);
    cv.getContext('2d')!.drawImage(bild, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', 0.75);
  } finally { URL.revokeObjectURL(url); }
}

/** Am Handy bietet der Browser hier auch die Kamera an */
export function fotoAufnehmen(eintragen: (id: string) => void) {
  const el = document.createElement('input'), projekt = z.P?.id;
  el.type = 'file';
  el.accept = 'image/*';
  el.id = 'fotoDatei';
  el.hidden = true;
  document.getElementById('fotoDatei')?.remove();
  document.body.append(el);
  el.onchange = async () => {
    const f = el.files?.[0];
    el.remove();
    if (!f || !projekt) return;
    toast('Foto wird gespeichert …', 60_000);
    try {
      const src = await verkleinern(f).catch(() => { throw Error('Dieses Bild lässt sich nicht öffnen.'); });
      // Kennung mit Zeit: So lässt sich der Aufnahmetag später zeigen
      const id = `b${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await z.ablage.vorlageSpeichern(projekt, id, { src });
      vorlagen[id] = { src };
      if (z.P?.id !== projekt || z.nurLesen) throw Error('Das Projekt ist nicht mehr zum Bearbeiten offen. Das Foto wurde nicht eingetragen.');
      aendern(() => eintragen(id));
      toastWeg();
    } catch (e) { toast((e as Error).message, 7000); }
  };
  el.click();
}

const laedt = new Set<string>(), fehlt = new Set<string>();
async function laden(id: string) {
  const projekt = z.P?.id;
  if (!projekt || laedt.has(id)) return;
  laedt.add(id);
  try {
    const d = await z.ablage.vorlageLaden(projekt, id);
    if (d) vorlagen[id] = d; else fehlt.add(id);
  } catch (e) { if (e instanceof ServerFehler) fehlt.add(id); } finally { laedt.delete(id); }
  // Erst neu zeichnen, wenn alle da sind
  if (!laedt.size && z.P?.id === projekt) zeichnen();
}
export function fotoBild(id: string, text: string): string {
  const d = vorlagen[id];
  if (d && 'src' in d) return `<img src="${d.src}" alt="${esc(text)}">`;
  if (fehlt.has(id)) return '<span class="ohnebild">Foto ist auf diesem Gerät nicht verfügbar</span>';
  void laden(id);
  return '<span class="ohnebild">Foto wird geladen …</span>';
}
addEventListener('online', () => fehlt.clear());
/** Aufnahmetag aus der Kennung */
export const fotoSatz = (id: string) => { const t = +(/^b(\d{13})-/.exec(id)?.[1] ?? 0); return t ? `, ${new Date(t).toLocaleDateString('de-DE')}` : ''; };
