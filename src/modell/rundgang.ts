/** Geführter Ablauf vor Ort: vom Hausanschluss über die Verteiler durch jeden Raum. */
import type { Projekt } from './typen';
import { istDa } from './bestand';

export interface Rundgangpunkt { id: string; name: string; hilfe: string; an?: number; fertig: boolean }

export function rundgang(S: Projekt): Rundgangpunkt[] {
  const fertig = new Set(S.rundgang), p = (id: string, name: string, hilfe: string, an?: number): Rundgangpunkt => ({ id, name, hilfe, fertig: fertig.has(id), ...(an == null ? {} : { an }) });
  const mehrere = S.geschosse.length > 1, geschoss = (g: number) => (mehrere ? `, ${S.geschosse.find((x) => x.id === g)?.name ?? ''}` : '');
  return [
    p('hak', 'Hausanschluss', 'Absicherung, Phasen und Netzform ablesen, Foto vom Kasten'),
    p('zaehler', 'Zählerplatz', 'Zählernummer und freie Plätze, Foto'),
    p('erdung', 'Erdung und Potentialausgleich', 'Erder, Haupterdungsschiene und angeschlossene Rohre'),
    ...S.devs.filter((d) => (d.t === 'board' || d.t === 'sub') && istDa(d)).map((d) => p('v' + d.id, d.name || 'Verteiler', 'Sicherungen, FI und Beschriftung, Foto mit offener Abdeckung', d.id)),
    ...S.labels.map((l) => p('r' + l.id, l.name + geschoss(l.g), 'Dosen, Schalter, Leuchten und Schäden', l.id)),
  ];
}
