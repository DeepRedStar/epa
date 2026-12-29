/** Ebenen und Stromkreisfilter für Plan und 3D-Ansicht. Gilt nur für den Bildschirm, nicht für die Unterlagen. */
import type { Projekt } from '../modell/typen';
import { $, farbe } from './hilfen';
import { z, zeichnen } from './zustand';

const EBENEN = { geraete: 'Geräte', strom: 'Stromleitungen', netz: 'Daten, Bus und Melder', kanal: 'Rohre und Kanäle', namen: 'Raumnamen', zeichen: 'Prüfzeichen' };
export type Ebene = keyof typeof EBENEN;
export const zeigt = (e: Ebene) => !z.aus.has(e);

/** Nur was eingeschaltet ist. Verteiler bleiben als Bezugspunkt immer zu sehen. */
export function ebenenSicht(S: Projekt): Projekt {
  if (!z.aus.size && z.nurKreis == null) return S;
  const k = z.nurKreis, { vonGeraet, vonLeitung } = z.kreise;
  return {
    ...S,
    devs: S.devs.filter((d) => d.t === 'board' || d.t === 'sub' || (zeigt('geraete') && (k == null || vonGeraet.get(d.id) === k))),
    cables: S.cables.filter((c) => zeigt('strom') && (k == null || vonLeitung.get(c.id) === k)),
    netz: zeigt('netz') && k == null ? S.netz : undefined, netzleitungen: zeigt('netz') && k == null ? S.netzleitungen : undefined, kanaele: zeigt('kanal') ? S.kanaele : undefined,
  } as Projekt;
}

const kasten = $('ebenen');
export function ebenenZeichnen() {
  const S = z.S, da: Record<Ebene, boolean> = { geraete: true, strom: S.cables.length > 0, netz: !!S.netz?.length || !!S.netzleitungen?.length, kanal: !!S.kanaele?.length, namen: S.labels.length > 0, zeichen: S.cables.length > 0 };
  if (z.nurKreis != null && !z.kreise.liste[z.nurKreis]) z.nurKreis = null;
  const n = (Object.keys(EBENEN) as Ebene[]).filter((e) => da[e] && !zeigt(e)).length;
  $('ebenenKnopf').textContent = z.nurKreis != null ? `Nur Kreis ${z.nurKreis + 1}` : n ? `Ebenen (${n} aus)` : 'Ebenen';
  $('ebenenKnopf').setAttribute('aria-expanded', String(!kasten.hidden));
  if (kasten.hidden) return;
  const fokus = kasten.contains(document.activeElement) ? document.activeElement!.id : '';
  kasten.innerHTML = (Object.keys(EBENEN) as Ebene[]).filter((e) => da[e]).map((e) => `<label class="chk"><input type="checkbox" id="eb-${e}" data-ebene="${e}"${zeigt(e) ? ' checked' : ''}>${EBENEN[e]}</label>`).join('')
    + (z.kreise.liste.length ? `<label>Stromkreis<select id="eb-kreis"><option value="">Alle</option>${z.kreise.liste.map((k) => `<option value="${k.nr}"${z.nurKreis === k.nr ? ' selected' : ''} style="color:${farbe(k.nr, '')}">Nur ${k.nr + 1}</option>`).join('')}</select></label>` : '');
  if (fokus) document.getElementById(fokus)?.focus();
}
export function ebenenStarten() {
  $('ebenenKnopf').onclick = () => { kasten.hidden = !kasten.hidden; ebenenZeichnen(); };
  kasten.onchange = (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id === 'eb-kreis') z.nurKreis = el.value === '' ? null : +el.value;
    else if (el.checked) z.aus.delete(el.dataset.ebene!); else z.aus.add(el.dataset.ebene!);
    zeichnen();
  };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !kasten.hidden) { kasten.hidden = true; ebenenZeichnen(); } });
}
