declare global {
  const __VERSION__: string;
  const __QUELLCODE__: string;
}

export const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export const zahl = (v: number, n = 2) => v.toFixed(n).replace('.', ',');
/** Querschnitte und Ähnliches ohne überflüssige Nullen */
export const kurz = (v: number) => String(v).replace('.', ',');
export const meter = (v: number, n = 2) => zahl(v, n) + ' m';
export const euro = (v: number) => v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
export const FARBEN = ['#0b74c4', '#a04d1c', '#1f8f4a', '#8a3fb0', '#c22f3f', '#0d8c8c', '#b07a00', '#5a62d6'];
export const farbe = (kreis: number | undefined, sonst: string) => (kreis == null ? sonst : FARBEN[kreis % FARBEN.length]);

let uhr: ReturnType<typeof setTimeout>;
export function toast(text: string, ms = 3500) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(uhr);
  uhr = setTimeout(() => ($('toast').hidden = true), ms);
}
export const toastWeg = () => { $('toast').hidden = true; };

/** Bezeichnung einer Prüfstufe */
export const STUFEN: Record<'ok' | 'pruefen' | 'unzulaessig', string> = { ok: 'In Ordnung', pruefen: 'Prüfen', unzulaessig: 'Nicht zulässig' };
