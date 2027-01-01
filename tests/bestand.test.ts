import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allesAlsBestand, aufnahmeMarkieren, bestandProjekt, blickSicht, entfernen, ergebnisProjekt, mitBestand, neuVerlegen, offenePunkte, offeneVerbinden, rueckbauListe } from '../src/modell/bestand';
import { stromkreiseBilden, wegeBerechnen } from '../src/modell/leitungswege';
import { projektLesen } from '../src/modell/pruefen';
import { aufraeumen, beispielProjekt } from '../src/modell/projekt';
import type { Projekt } from '../src/modell/typen';
import { freigabeErstellen } from '../src/rechnen/freigabe';
import { materialErmitteln } from '../src/rechnen/material';
import { projektPruefen } from '../src/rechnen/pruefung';
import { regelnPruefen } from '../src/rechnen/regeln';

const R = regelnPruefen(JSON.parse(readFileSync('public/regeln/regeln.json', 'utf8')));
/** Beispielwohnung, fertig verlegt; auf Wunsch alles Bestand */
function wohnung(bestand = true) {
  const S = beispielProjekt();
  offeneVerbinden(S);
  if (bestand) { S.art = 'aenderung'; allesAlsBestand(S); }
  return S;
}
const rechnen = (S: Projekt) => { const E = ergebnisProjekt(S), w = wegeBerechnen(S), p = projektPruefen(E, w, stromkreiseBilden(E), R); return { p, m: materialErmitteln(E, w, p, R) }; };
const texte = (m: { text: string }[]) => m.map((x) => x.text).join('\n');
const dose = (S: Projekt) => S.devs.find((d) => d.t === 'socket')!;

describe('Status', () => {
  it('lässt Projekte ohne Bestand unverändert', () => {
    const S = wohnung(false);
    expect(mitBestand(S)).toBe(false);
    expect(ergebnisProjekt(S)).toBe(S);
    expect(rechnen(S).m.positionen.length).toBeGreaterThan(5);
  });
  it('trennt vorher und nachher, ohne das Projekt zu ändern', () => {
    const S = wohnung(), d = dose(S), n = S.devs.length;
    d.status = 'rueckbau';
    S.devs.push({ ...structuredClone(d), id: ++S.n, status: undefined });
    const vorher = JSON.stringify(S), nach = ergebnisProjekt(S), vor = bestandProjekt(S);
    expect(JSON.stringify(S)).toBe(vorher);
    expect(nach.devs.some((x) => x.id === d.id)).toBe(false);
    expect(nach.cables.some((c) => c.a === d.id || c.b === d.id)).toBe(false);
    expect(vor.devs.map((x) => x.id)).toContain(d.id);
    expect(vor.devs).toHaveLength(n);
  });
  it('bestellt nur Neues und Ersetztes', () => {
    const S = wohnung();
    expect(rechnen(S).m.positionen).toEqual([]);
    dose(S).status = 'aendern';
    expect(rechnen(S).m.positionen.map((x) => x.key).filter((k) => !k.startsWith('geraetedose'))).toEqual(['steckdose', 'rahmen-1']);
    const c = S.cables[0];
    delete c.status;
    expect(rechnen(S).m.positionen.some((x) => x.key.startsWith('leitung-'))).toBe(true);
    // Neuer Verteiler: Gehäuse und alle Sicherungen neu
    S.devs.find((d) => d.t === 'board')!.status = 'aendern';
    const neu = rechnen(S), ls = neu.m.positionen.filter((x) => x.key.startsWith('ls-')).reduce((s, x) => s + x.menge, 0);
    expect(ls).toBe(neu.p.kreise.length);
    expect(neu.m.positionen.some((x) => x.key.startsWith('gehaeuse'))).toBe(true);
  });
  it('zeigt im Plan nur den gewählten Teil', () => {
    const S = wohnung(), d = dose(S);
    d.status = 'rueckbau';
    const e = S.devs.find((x) => x.t === 'lamp')!;
    delete e.status;
    expect(blickSicht(S, 'rueckbau').devs).toEqual([d]);
    expect(blickSicht(S, 'planung').devs).toEqual([e]);
    expect(blickSicht(S, 'ergebnis').devs).not.toContain(d);
    expect(blickSicht(S, 'bestand').devs).not.toContain(e);
    expect(blickSicht(S, 'alles')).toBe(S);
  });
});

describe('Bearbeiten', () => {
  it('baut Vorhandenes zurück, statt es zu löschen', () => {
    const S = wohnung(), d = dose(S);
    expect(entfernen(S, d.id)).toBe(true);
    expect(d.status).toBe('rueckbau');
    expect(entfernen(S, d.id)).toBe(false);
    expect(S.devs).not.toContain(d);
    // Beim Erfassen ist Löschen eine Korrektur
    S.aufnahme = true;
    expect(entfernen(S, dose(S).id)).toBe(false);
  });
  it('gibt beim Erfassen nur Neuem den Status Bestand', () => {
    const S = wohnung(false), n = S.n;
    S.aufnahme = true;
    S.devs.push({ ...structuredClone(dose(S)), id: ++S.n });
    aufnahmeMarkieren(S, n);
    expect(S.devs.filter((d) => d.status)).toHaveLength(1);
  });
  it('schließt neu an, ohne vorhandene Leitungen anzufassen', () => {
    const S = wohnung(), alt = structuredClone(S.cables), d = dose(S);
    S.devs.push({ ...structuredClone(d), id: ++S.n, status: undefined });
    const neu = S.n;
    d.status = 'rueckbau';
    neuVerlegen(S);
    for (const c of alt) expect(S.cables).toContainEqual(c);
    expect(S.cables.filter((c) => !c.status).some((c) => c.a === neu || c.b === neu)).toBe(true);
    expect(S.cables.filter((c) => !c.status).some((c) => c.a === d.id || c.b === d.id)).toBe(false);
    expect(new Set([...S.devs, ...S.cables].map((x) => x.id)).size).toBe(S.devs.length + S.cables.length);
    expect(() => projektLesen(structuredClone(JSON.parse(JSON.stringify(S))))).not.toThrow();
  });
});

describe('Prüfung', () => {
  it('nimmt für nicht Aufgenommenes nichts als gegeben an', () => {
    const S = wohnung(), { p } = rechnen(S), k = p.kreise[0];
    expect(texte(k.meldungen)).toContain('Im Bestand nicht aufgenommen: Sicherung');
    expect(texte(p.verteiler[0].meldungen)).toContain('nicht aufgenommen');
    S.cables.find((c) => c.id === k.kreis.wurzel)!.kreis = { In: 16, A: 1.5 };
    expect(texte(rechnen(S).p.kreise[0].meldungen)).not.toContain('nicht aufgenommen');
    S.cables.find((c) => c.id === k.kreis.wurzel)!.status = 'vermutet';
    expect(texte(rechnen(S).p.kreise[0].meldungen)).toContain('nur vermutet');
  });
  it('listet offene Punkte und Rückbau', () => {
    const S = wohnung(), d = dose(S), c = S.cables[0];
    d.status = 'vermutet';
    expect(offenePunkte(S).join()).toMatch(/Steckdose: nur vermutet.*Hausanschluss nicht erfasst/);
    d.status = 'rueckbau';
    expect(offenePunkte(S).join()).toContain('zu Teilen im Rückbau');
    c.status = 'aendern';
    expect(rueckbauListe(S, () => 2.4)).toEqual([{ name: 'Steckdose', menge: 1, einheit: 'Stück' }, { name: 'Leitung, 1 Strecke', menge: 3, einheit: 'm' }]);
  });
});

describe('Speichern und Freigeben', () => {
  it('liest Status und Befunde streng', () => {
    const S = wohnung();
    S.aufnahme = true;
    S.befunde = [{ id: ++S.n, stufe: 'gefahr', text: 'PEN', an: dose(S).id, frist: '2027-01-31', entscheidung: 'Erneuern', wer: 'Meister', erledigt: true }];
    expect(projektLesen(structuredClone(S))).toEqual(S);
    for (const b of [{ stufe: 'egal' }, { frist: '31.1.2027' }, { an: 'x' }]) expect(() => projektLesen({ ...S, befunde: [{ ...S.befunde![0], ...b }] })).toThrow('Ungültige Projektdaten');
    expect(() => projektLesen({ ...S, art: 'abriss' })).toThrow();
    expect(() => projektLesen({ ...S, cables: [{ ...S.cables[0], status: '<b>' }] })).toThrow();
  });
  it('behält den Befund, wenn das Teil verschwindet', () => {
    const S = wohnung(), d = dose(S);
    S.befunde = [{ id: ++S.n, stufe: 'mangel', text: 'Lose', an: d.id }];
    S.devs = S.devs.filter((x) => x !== d);
    aufraeumen(S);
    expect(S.befunde[0]).toEqual({ id: S.n, stufe: 'mangel', text: 'Lose' });
  });
  it('zeigt Kunden nur das Ergebnis', () => {
    const S = wohnung(), d = dose(S);
    d.status = 'rueckbau';
    S.befunde = [{ id: ++S.n, stufe: 'gefahr', text: 'Geheimer Befund' }];
    const f = freigabeErstellen(S, R), t = JSON.stringify(f.kunde);
    expect(f.kunde.projekt.devs.some((x) => x.id === d.id)).toBe(false);
    expect(t).not.toMatch(/Geheimer|status|bestand/);
    expect(f.hinweise.join()).toContain('Gefahr, sofort handeln: Geheimer Befund');
  });
});
