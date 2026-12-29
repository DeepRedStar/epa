import { describe, expect, test } from 'vitest';
import regelDatei from '../public/regeln/regeln.json' with { type: 'json' };
import { bestandProjekt, entfernen, ergebnisProjekt, netzOffeneVerbinden } from '../src/modell/bestand';
import { geschossAnlegen, geschossLoeschen, geschossSicht } from '../src/modell/geschosse';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { familieVon, netzOffen, netzVerbinden, netzVerboten, nutzungVon } from '../src/modell/netz';
import { projektLesen } from '../src/modell/pruefen';
import { aufraeumen, beispielProjekt, loeschen, verteiler } from '../src/modell/projekt';
import type { Netzgeraet, NetzArt, Projekt, WandGeraet } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { datenkabel, datenVorgabe, patchfelder, portBelegung, portName, portsFestschreiben, VORGABE } from '../src/modell/datennetz';
import { nummernFreigeben } from '../src/modell/kabel';
import { kabelPlanen, typenText } from '../src/rechnen/kabel';
import { regelnPruefen } from '../src/rechnen/regeln';

const r = regelnPruefen(regelDatei);
const rechnen = (S: Projekt, regeln = r) => { const wege = wegeBerechnen(S), p = projektPruefen(S, wege, stromkreiseBilden(S), regeln); return { p, n: p.netz, m: materialErmitteln(S, wege, p, regeln) }; };
const dazu = (S: Projekt, k: NetzArt, o: Partial<Netzgeraet> = {}) => { const n: Netzgeraet = { id: ++S.n, k, ...(o.g ? {} : { w: S.walls[0].id, s: 1, d: 1 as const, h: 0.3 }), ...o }; (S.netz ??= []).push(n); return n; };
const texte = (S: Projekt) => { const n = rechnen(S).n; return [...n.meldungen, ...[...n.je.values()].flat()].map((m) => `${m.stufe}: ${m.text}`).join(' | '); };

describe('Netz verbinden', () => {
  test('Daten und Fernsehen laufen sternförmig zum Netzwerkverteiler', () => {
    const S = beispielProjekt(), p = dazu(S, 'patch', { h: 1.4 }), a = dazu(S, 'daten', { s: 2 }), t = dazu(S, 'tv', { s: 3 });
    netzVerbinden(S);
    expect(S.netzleitungen!.map((l) => [l.a, l.b])).toEqual([[p.id, a.id], [p.id, t.id]]);
    expect(S.netzleitungen!.map((l) => familieVon(S, l))).toEqual(['daten', 'tv']);
    netzVerbinden(S);
    expect(S.netzleitungen).toHaveLength(2);
  });
  test('ohne Zentrale bleibt das Teil offen und wird gemeldet', () => {
    const S = beispielProjekt();
    dazu(S, 'daten');
    netzVerbinden(S);
    expect(S.netzleitungen).toBeUndefined();
    expect(texte(S)).toContain('Es fehlt ein Netzwerkverteiler.');
  });
  test('der Bus ist eine Linie ab dem Verteiler, auch über Bustaster', () => {
    const S = beispielProjekt(), sw = S.devs.find((d) => d.t === 'switch')!, g = S.gruppen.find((x) => x.stellen.includes(sw.id))!;
    g.steuerung = 'bus';
    dazu(S, 'sensor', { s: 2, h: 1.05 }); dazu(S, 'wetter', { s: 3, h: 2.2 });
    netzVerbinden(S);
    const l = S.netzleitungen!;
    expect(l).toHaveLength(3);
    expect(l[0].a).toBe(verteiler(S)!.id);
    expect(l[1].a).toBe(l[0].b);
    expect(l[2].a).toBe(l[1].b);
    expect(texte(S)).toMatch(/ok: Buslinie/);
  });
  test('verschiedene Netze lassen sich nicht verbinden', () => {
    const S = beispielProjekt(), a = dazu(S, 'daten'), b = dazu(S, 'innenstelle'), dose = S.devs.find((d) => d.t === 'socket')!, v = verteiler(S)!;
    expect(netzVerboten(S, a.id, b.id)).toMatch(/verschiedenen/);
    expect(netzVerboten(S, a.id, dose.id)).toMatch(/eigene Leitungen/);
    expect(netzVerboten(S, a.id, v.id)).toMatch(/nur Buslinie und Hauptleitung/);
  });
});

describe('Netz prüfen', () => {
  test('Ring im Bus und zu lange Datenleitung sind unzulässig', () => {
    const S = beispielProjekt(), v = verteiler(S)!, a = dazu(S, 'sensor', { s: 2 }), b = dazu(S, 'sensor', { s: 3 });
    S.netzleitungen = [{ id: ++S.n, a: v.id, b: a.id }, { id: ++S.n, a: a.id, b: b.id }, { id: ++S.n, a: b.id, b: v.id }];
    expect(texte(S)).toContain('Ring');
    const T = beispielProjekt();
    dazu(T, 'patch'); dazu(T, 'daten', { s: 3 });
    netzVerbinden(T);
    expect(rechnen(T).n.je.get(T.netzleitungen![0].id)![0].stufe).toBe('ok');
    expect(rechnen(T, { ...r, netz: { ...r.netz!, datenLaenge: 1 } }).n.stufe).toBe('unzulaessig');
  });
  test('gemeinsamer Weg mit Stromleitungen verlangt Trennung', () => {
    const S = beispielProjekt(), v = verteiler(S) as WandGeraet, d = S.devs.find((x) => x.t === 'socket') as WandGeraet;
    dazu(S, 'patch', { w: v.w, s: v.s, d: v.d, h: v.h }); dazu(S, 'daten', { w: d.w, s: d.s, d: d.d, h: d.h });
    S.cables = [{ id: ++S.n, a: v.id, b: d.id }];
    netzVerbinden(S);
    expect(texte(S)).toMatch(/pruefen: .*demselben Weg/);
    S.netzGetrennt = true;
    expect(texte(S)).toMatch(/ok: .*demselben Weg/);
  });
  test('Rauchwarnmelder nach Nutzung, Kamera nur mit Klärung', () => {
    const S = beispielProjekt(), schlafen = S.labels.find((l) => l.name === 'Schlafen')!;
    expect(nutzungVon(schlafen)).toBe('schlafen');
    expect(rechnen(S).n.ohneMelder).toEqual([schlafen.id]);
    expect(rechnen(S).n.stufe).toBe('ok');
    dazu(S, 'rauch', { g: S.geschosse[0].id, x: schlafen.x, y: schlafen.y });
    expect(rechnen(S).n.ohneMelder).toEqual([]);
    schlafen.nutzung = 'kueche';
    expect(texte(S)).toContain('Wärmemelder');
    const k = dazu(S, 'kamera');
    expect(texte(S)).toContain('eigene Grundstück');
    k.geklaert = true;
    expect(texte(S)).not.toContain('eigene Grundstück');
  });
  test('Nutzung aus Raumnamen', () => {
    const n = (name: string) => nutzungVon({ id: 1, g: 1, x: 0, y: 0, name });
    expect(['Kinderzimmer', 'Gäste-WC', 'Badezimmer', 'Treppenhaus', 'Arbeitszimmer', 'Zimmer 3', 'Raum 1'].map(n)).toEqual(['kind', 'wc', 'bad', 'flur', 'buero', 'wohnen', undefined]);
  });
  test('ohne Abschnitt in der Regeldatei wird das gesagt', () => {
    const S = beispielProjekt();
    dazu(S, 'patch');
    const { netz, ...alt } = r;
    expect(rechnen(S, alt as typeof r).n.stufe).toBe('pruefen');
  });
});

describe('Netz im Projekt', () => {
  test('Speichern, Material, Freigabe', () => {
    const S = beispielProjekt(), p = dazu(S, 'patch'), d = dazu(S, 'daten', { s: 3, name: 'Büro Chef' });
    netzVerbinden(S);
    S.netzGetrennt = true;
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    expect(() => projektLesen({ ...S, netzleitungen: [{ id: 999, a: p.id, b: 12345 }] })).toThrow();
    expect(() => projektLesen({ ...S, netz: [{ ...d, w: 9999 }] })).toThrow();
    const x = rechnen(S);
    expect(x.m.positionen.filter((q) => q.gruppe === 'Netz').map((q) => q.name)).toEqual(expect.arrayContaining(['Datendose', 'Netzwerkverteiler', 'Datenleitung']));
    const k = JSON.stringify(freigabeErstellen(S, r).kunde);
    expect(k).toContain('"netz"');
    expect(k).not.toContain('Büro Chef');
  });
  test('Löschen und Geschosse räumen mit auf', () => {
    const S = beispielProjekt(), p = dazu(S, 'patch'), d = dazu(S, 'daten', { s: 3 }), g = geschossAnlegen(S, S.geschosse[0].id, 'oben', 'aussen');
    dazu(S, 'rauch', { g: g.id, x: 1, y: 1 });
    netzVerbinden(S);
    expect(geschossSicht(S, g.id).netz).toHaveLength(1);
    geschossLoeschen(S, g.id);
    expect(S.netz!.map((n) => n.id)).toEqual([p.id, d.id]);
    loeschen(S, d.id); aufraeumen(S);
    expect(S.netzleitungen).toBeUndefined();
  });
  test('Bestand: Löschen heißt Rückbau, neue Leitungen nur im Ergebnis', () => {
    const S = beispielProjekt(), p = dazu(S, 'patch', { status: 'bestand' }), a = dazu(S, 'daten', { s: 2, status: 'bestand' }), b = dazu(S, 'daten', { s: 3 });
    S.netzleitungen = [{ id: ++S.n, a: p.id, b: a.id, status: 'bestand' }];
    expect(bestandProjekt(S).netz!.map((n) => n.id)).toEqual([p.id, a.id]);
    expect(entfernen(S, a.id)).toBe(true);
    expect(ergebnisProjekt(S).netzleitungen ?? []).toEqual([]);
    netzOffeneVerbinden(S);
    expect(S.netzleitungen!.map((l) => l.b)).toEqual([a.id, b.id]);
    expect(netzOffen(ergebnisProjekt(S))).toEqual([]);
  });
});

describe('Datennetz: Kupfer, Glasfaser, Patchfelder', () => {
  const plan = () => { const S = beispielProjekt(); S.netzkabel = { ...VORGABE }; S.netzGetrennt = true; const p = dazu(S, 'patch', { h: 1.4, geerdet: true }), a = dazu(S, 'daten', { s: 2, ports: 2 }), b = dazu(S, 'daten', { s: 3, ports: 4 }); netzVerbinden(S); return { S, p, a, b }; };
  const l = (S: Projekt, id: number) => S.netzleitungen!.find((x) => x.a === id || x.b === id)!;
  test('jeder Anschluss braucht eine Leitung und einen Port', () => {
    const { S, p, a, b } = plan(), { n, m } = rechnen(S), menge = (k: string) => m.positionen.find((x) => x.key === k)?.menge;
    expect(portBelegung(S, p.id).kupfer.map((x) => [x.nr, x.ziel, x.teil])).toEqual([[1, a.id, 1], [2, a.id, 2], [3, b.id, 1], [4, b.id, 2], [5, b.id, 3], [6, b.id, 4]]);
    const wege = n.wege.get(l(S, a.id).id)!.l * 2 + n.wege.get(l(S, b.id).id)!.l * 4;
    expect(menge('netzleitung-datenleitung-cat-7-s-ftp')).toBe(Math.ceil(wege * (1 + S.waste / 100) - 1e-6));
    expect([menge('netz-daten-2-6a-s'), menge('netz-daten-4-6a-s'), menge('netz-patchfeld-24-6a-s')]).toEqual([1, 1, 1]);
    expect(n.stufe).toBe('ok');
    const kabel = kabelPlanen(S, wegeBerechnen(S), stromkreiseBilden(S), rechnen(S).p, r).liste.find((x) => x.id === l(S, a.id).id)!;
    expect(typenText(kabel.typen)).toBe('2 × Datenleitung Cat 7 S/FTP');
    expect(kabel.d).toBeCloseTo(r.kabel!.durchmesser.daten * Math.SQRT2);
  });
  test('zu wenige Ports geben ein weiteres Patchfeld', () => {
    const { S, p } = plan();
    p.panel = 4;
    expect(patchfelder(S, p).felder).toBe(2);
    expect([portName(4, 4, 2), portName(5, 4, 2), portName(5, 24, 1)]).toEqual(['1.4', '2.1', '5']);
    p.felder = 3;
    expect(patchfelder(S, p).felder).toBe(3);
  });
  test('festgeschriebene Ports bleiben, wenn eine Dose wegfällt', () => {
    const { S, p, a, b } = plan();
    portsFestschreiben(S);
    expect(projektLesen(JSON.parse(JSON.stringify(S)))).toEqual(S);
    loeschen(S, a.id); aufraeumen(S);
    expect(portBelegung(S, p.id).kupfer.map((x) => x.nr)).toEqual([3, 4, 5, 6]);
    const c = dazu(S, 'daten', { s: 4 });
    netzVerbinden(S);
    expect(portBelegung(S, p.id).kupfer[0]).toMatchObject({ nr: 1, ziel: c.id });
    nummernFreigeben(S);
    expect(portBelegung(S, p.id).kupfer[0]).toMatchObject({ nr: 1, ziel: b.id });
  });
  test('Glasfaser: eigene Länge, eigenes Patchfeld, keine Trennung vom Strom nötig', () => {
    const { S, p } = plan(), g = dazu(S, 'lwl', { s: 4 });
    netzVerbinden(S);
    const x = l(S, g.id);
    expect(datenkabel(S, x)).toMatchObject({ lwl: true, typ: 'Glasfaserleitung OS2, 4 Fasern' });
    expect(portBelegung(S, p.id).lwl.map((q) => q.nr)).toEqual([1, 2]);
    expect(rechnen(S).m.positionen.map((q) => q.key)).toEqual(expect.arrayContaining(['netz-lwl', 'netz-patchfeld-lwl-12', 'netzleitung-glasfaserleitung-os2-4-fasern']));
    expect(rechnen(S, { ...r, netz: { ...r.netz!, lwlLaenge: { os2: 0.1 } } }).n.je.get(x.id)![0].stufe).toBe('unzulaessig');
    const { lwlLaenge: _, ...alt } = r.netz!;
    expect(rechnen(S, { ...r, netz: alt }).n.je.get(x.id)![0]).toMatchObject({ stufe: 'pruefen' });
    x.faser = 'om4';
    dazu(S, 'lwl', { s: 5 });
    netzVerbinden(S);
    expect(texte(S)).toContain('Verschiedene Fasern');
  });
  test('schwächstes Teil, Schirm und Verbindung der Verteiler werden geprüft', () => {
    const { S, p, a } = plan();
    l(S, a.id).kat = '5e';
    expect(texte(S)).toMatch(/pruefen: Die Leitung ist nur Cat 5e/);
    delete p.geerdet;
    expect(texte(S)).toContain('Potentialausgleich');
    S.netzkabel!.schirm = 'utp';
    expect(texte(S)).not.toContain('Potentialausgleich');
    const q = dazu(S, 'patch', { s: 5 });
    expect(texte(S)).toContain('Nicht alle Netzwerkverteiler');
    expect(netzVerboten(S, p.id, q.id)).toBeNull();
    S.netzleitungen!.push({ id: ++S.n, a: p.id, b: q.id, n: 3 });
    expect(texte(S)).not.toContain('Nicht alle Netzwerkverteiler');
    expect(portBelegung(S, q.id).kupfer).toHaveLength(3);
    Object.assign(S.netzleitungen!.at(-1)!, { m: 'lwl' });
    expect(portBelegung(S, q.id)).toMatchObject({ kupfer: [], lwl: [{ nr: 1 }, { nr: 2 }] });
  });
  test('Projekte ohne Leitungsarten bleiben, wie sie waren', () => {
    const S = beispielProjekt();
    S.netzGetrennt = true;
    dazu(S, 'patch'); dazu(S, 'daten', { s: 3 });
    netzVerbinden(S);
    expect(rechnen(S).m.positionen.filter((q) => q.gruppe === 'Netz').map((q) => q.key)).toEqual(expect.arrayContaining(['netz-daten', 'netz-patch', 'netzleitung-daten']));
    expect(rechnen(S).n.stufe).toBe('ok');
    expect(datenVorgabe(S, 'daten')).toEqual({ ports: 2 });
    expect(S.netzkabel).toBeUndefined();
    const T = beispielProjekt();
    datenVorgabe(T, 'patch');
    expect(T.netzkabel).toEqual(VORGABE);
  });
  test('Unsinn wird nicht gelesen, Kunden sehen keine Portdaten', () => {
    const { S, a } = plan();
    portsFestschreiben(S);
    expect(() => projektLesen({ ...S, netzkabel: { ...S.netzkabel, kat: '9' } })).toThrow();
    expect(() => projektLesen({ ...S, netz: S.netz!.map((n) => (n.id === a.id ? { ...n, ports: 0 } : n)) })).toThrow();
    const k = freigabeErstellen(S, r).kunde.projekt;
    expect(JSON.stringify(k)).not.toMatch(/"ports?"|netzkabel/);
    expect(() => projektLesen(JSON.parse(JSON.stringify(k)))).not.toThrow();
  });
});
