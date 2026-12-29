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
