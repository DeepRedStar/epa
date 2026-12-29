/** ZIP-Archiv ohne Verdichtung; genügt für ein paar Dokumente und Fotos, die ohnehin verdichtet sind. */
import { crc32 } from 'node:zlib';

export function zipBauen(dateien: { name: string; inhalt: Buffer }[]): Buffer {
  const teile: Buffer[] = [], verzeichnis: Buffer[] = [];
  let ort = 0;
  for (const { name, inhalt } of dateien) {
    const n = Buffer.from(name, 'utf8'), kopf = Buffer.alloc(30), eintrag = Buffer.alloc(46), crc = crc32(inhalt);
    kopf.writeUInt32LE(0x04034b50, 0); kopf.writeUInt16LE(20, 4); kopf.writeUInt16LE(0x800, 6); kopf.writeUInt16LE(0x21, 12);
    kopf.writeUInt32LE(crc, 14); kopf.writeUInt32LE(inhalt.length, 18); kopf.writeUInt32LE(inhalt.length, 22); kopf.writeUInt16LE(n.length, 26);
    eintrag.writeUInt32LE(0x02014b50, 0); eintrag.writeUInt16LE(20, 4); kopf.copy(eintrag, 6, 4, 30); eintrag.writeUInt32LE(ort, 42);
    teile.push(kopf, n, inhalt);
    verzeichnis.push(eintrag, n);
    ort += 30 + n.length + inhalt.length;
  }
  const v = Buffer.concat(verzeichnis), ende = Buffer.alloc(22);
  ende.writeUInt32LE(0x06054b50, 0); ende.writeUInt16LE(dateien.length, 8); ende.writeUInt16LE(dateien.length, 10); ende.writeUInt32LE(v.length, 12); ende.writeUInt32LE(ort, 16);
  return Buffer.concat([...teile, v, ende]);
}
