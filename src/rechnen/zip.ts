/** ZIP-Archiv ohne Verdichtung, für Browser und Server. Genügt für kleine Tabellen, Dokumente und Fotos, die ohnehin verdichtet sind. */
const TAFEL = Uint32Array.from({ length: 256 }, (_, i) => { let c = i; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
export function crc32(b: Uint8Array): number {
  let c = ~0;
  for (let i = 0; i < b.length; i++) c = TAFEL[(c ^ b[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}

export interface ZipDatei { name: string; inhalt: Uint8Array }
/** Mehr fasst das einfache ZIP-Format nicht */
export const ZIP_GRENZE = 0xffffffff;
const text = new TextEncoder(), summe = (l: Uint8Array[]) => l.reduce((s, x) => s + x.length, 0);

/** Nimmt Dateien einzeln an und liefert die Teile des Archivs der Reihe nach */
function packer() {
  const verzeichnis: Uint8Array[] = [];
  let ort = 0, anzahl = 0;
  return {
    datei({ name, inhalt }: ZipDatei): Uint8Array[] {
      const n = text.encode(name), kopf = new DataView(new ArrayBuffer(30)), eintrag = new DataView(new ArrayBuffer(46));
      kopf.setUint32(0, 0x04034b50, true); kopf.setUint16(4, 20, true); kopf.setUint16(6, 0x800, true); kopf.setUint16(12, 0x21, true);
      kopf.setUint32(14, crc32(inhalt), true); kopf.setUint32(18, inhalt.length, true); kopf.setUint32(22, inhalt.length, true); kopf.setUint16(26, n.length, true);
      eintrag.setUint32(0, 0x02014b50, true); eintrag.setUint16(4, 20, true); eintrag.setUint32(42, ort, true);
      new Uint8Array(eintrag.buffer).set(new Uint8Array(kopf.buffer, 4), 6);
      verzeichnis.push(new Uint8Array(eintrag.buffer), n);
      ort += 30 + n.length + inhalt.length;
      if (ort > ZIP_GRENZE || ++anzahl > 0xffff) throw Error('Zu viele Daten für ein ZIP-Archiv.');
      return [new Uint8Array(kopf.buffer), n, inhalt];
    },
    ende(): Uint8Array[] {
      const e = new DataView(new ArrayBuffer(22));
      e.setUint32(0, 0x06054b50, true); e.setUint16(8, anzahl, true); e.setUint16(10, anzahl, true); e.setUint32(12, summe(verzeichnis), true); e.setUint32(16, ort, true);
      return [...verzeichnis, new Uint8Array(e.buffer)];
    },
  };
}

export function zipBauen(dateien: ZipDatei[]): Uint8Array<ArrayBuffer> {
  const p = packer(), alle = [...dateien.flatMap((d) => p.datei(d)), ...p.ende()], r = new Uint8Array(summe(alle));
  let i = 0;
  for (const x of alle) { r.set(x, i); i += x.length; }
  return r;
}
/** Für große Archive: Immer nur eine Datei liegt im Speicher */
export async function* zipStrom(dateien: AsyncIterable<ZipDatei>): AsyncGenerator<Uint8Array> {
  const p = packer();
  for await (const d of dateien) yield* p.datei(d);
  yield* p.ende();
}
