/** Nur Name und Hauptversion, keine vollständige Kennung des Geräts */
export function browserName(ua: string): string {
  const b = ([['Edge', /Edg(?:A|iOS)?\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+).*Safari/]] as const).flatMap(([n, m]) => { const t = m.exec(ua); return t ? [`${n} ${t[1]}`] : []; })[0] ?? 'anderer Browser';
  const s = ([['Android', /Android/], ['iPhone', /iPhone/], ['iPad', /iPad/], ['Windows', /Windows/], ['Mac', /Macintosh/], ['Linux', /Linux/]] as const).find(([, m]) => m.test(ua))?.[0] ?? 'anderes System';
  return `${b}, ${s}`;
}
