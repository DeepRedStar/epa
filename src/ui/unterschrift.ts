/** Unterschrift mit Finger, Stift oder Maus. Gespeichert werden Linien, kein Bild. */
import { esc } from './hilfen';

export interface Gezeichnet { name: string; quali?: string; striche: number[][] }

export function unterschreiben(rolle: string, name: string, quali?: string): Promise<Gezeichnet | null> {
  const d = document.createElement('dialog');
  d.id = 'unterschriftDialog';
  d.setAttribute('aria-label', 'Unterschrift');
  d.innerHTML = `<form method="dialog"><h2>Unterschrift</h2><p>${esc(rolle)}</p><label>Name<input name="name" required maxlength="80" value="${esc(name)}" autocomplete="off"></label>${quali == null ? '' : `<label>Qualifikation<input name="quali" required maxlength="120" value="${esc(quali)}" placeholder="zum Beispiel Elektromeister"></label>`}<svg class="feld" viewBox="0 0 1000 400" role="img" aria-label="Hier unterschreiben"><path d="M60 330H940" stroke="var(--line)" stroke-width="3"/><path data-z fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg><p class="warn" role="alert"></p><div class="knoepfe"><button type="button" data-u="leer">Löschen</button><button type="button" data-u="zu">Abbrechen</button><button class="go">Übernehmen</button></div></form>`;
  document.body.append(d);
  const feld = d.querySelector<SVGSVGElement>('.feld')!, linie = d.querySelector('[data-z]')!, form = d.querySelector('form')!;
  let striche: number[][] = [], zug: number[] | null = null;
  const malen = () => linie.setAttribute('d', striche.map((s) => 'M' + (s.length < 4 ? [...s, s[0] + 3, s[1]] : s).join(' ')).join(''));
  const punkt = (e: PointerEvent) => {
    const r = feld.getBoundingClientRect(), x = Math.round(((e.clientX - r.left) / r.width) * 1000), y = Math.round(((e.clientY - r.top) / r.height) * 400);
    const a = Math.max(0, Math.min(1000, x)), b = Math.max(0, Math.min(400, y));
    // Kleine Zitterbewegungen weglassen
    if (zug!.length < 2 || Math.hypot(a - zug!.at(-2)!, b - zug!.at(-1)!) >= 4) if (zug!.length < 3990) zug!.push(a, b);
  };
  feld.addEventListener('pointerdown', (e) => { if (striche.length >= 190) return; feld.setPointerCapture(e.pointerId); striche.push((zug = [])); punkt(e); malen(); });
  feld.addEventListener('pointermove', (e) => { if (zug) { for (const p of e.getCoalescedEvents?.() ?? [e]) punkt(p); malen(); } });
  for (const art of ['pointerup', 'pointercancel']) feld.addEventListener(art, () => { zug = null; });
  return new Promise((ok) => {
    let ergebnis: Gezeichnet | null = null;
    d.addEventListener('click', (e) => { const u = (e.target as HTMLElement).dataset.u; if (u === 'leer') { striche = []; malen(); } else if (u === 'zu') d.close(); });
    form.addEventListener('submit', (e) => {
      const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
      const weg = striche.reduce((n, s) => n + s.length, 0);
      if (!f.name.trim() || (quali != null && !f.quali.trim()) || weg < 12) { e.preventDefault(); d.querySelector('.warn')!.textContent = weg < 12 ? 'Bitte im Feld unterschreiben.' : 'Bitte alle Felder ausfüllen.'; return; }
      ergebnis = { name: f.name.trim(), ...(quali == null ? {} : { quali: f.quali.trim() }), striche };
    });
    d.addEventListener('close', () => { d.remove(); ok(ergebnis); });
    d.showModal();
  });
}
