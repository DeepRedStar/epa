/** Erzeugt kleine IFC-Dateien für die Tests. Alles ist erfunden, es liegt keine echte Datei zugrunde. */
type P2 = [number, number];
type P3 = [number, number, number];
export interface ModellWahl { schema?: 'IFC4' | 'IFC2X3'; /** Drehung des Hauses in Grad */ winkel?: number; /** Einheiten je Meter: 1000 für mm */ einheit?: 1 | 1000 | 'fuss' }

export function ifcSchreiber({ schema = 'IFC4', winkel = 0, einheit: wahl = 1000 }: ModellWahl = {}) {
  const einheit = wahl === 'fuss' ? 1 / 0.3048 : wahl;
  const zeilen: string[] = [], alt = schema === 'IFC2X3';
  let guid = 0;
  const e = (typ: string, args: string) => { zeilen.push(`#${zeilen.length + 1}=${typ}(${args});`); return '#' + zeilen.length; };
  const r = (v: number) => { const t = String(+v.toFixed(6)); return /[.e]/.test(t) ? t : t + '.'; }, m = (v: number) => r(v * einheit);
  const id = () => `'${(++guid).toString().padStart(22, '0')}'`, liste = (x: string[]) => `(${x.join(',')})`;
  const punkt = (p: number[]) => e('IFCCARTESIANPOINT', `(${p.map(m).join(',')})`), richtung = (p: number[]) => e('IFCDIRECTION', `(${p.map(r).join(',')})`);
  const achsen = (p: P3, grad = 0) => { const w = (grad * Math.PI) / 180; return e('IFCAXIS2PLACEMENT3D', `${punkt(p)},${richtung([0, 0, 1])},${richtung([Math.cos(w), Math.sin(w), 0])}`); };
  const ort = (vater: string, p: P3, grad = 0) => e('IFCLOCALPLACEMENT', `${vater},${achsen(p, grad)}`);
  const person = e('IFCPERSON', "$,'Test',$,$,$,$,$,$"), org = e('IFCORGANIZATION', "$,'Test',$,$,$"), po = e('IFCPERSONANDORGANIZATION', `${person},${org},$`);
  const app = e('IFCAPPLICATION', `${org},'1','Test','Test'`), h = e('IFCOWNERHISTORY', `${po},${app},$,.ADDED.,$,$,$,0`);
  const ctx = e('IFCGEOMETRICREPRESENTATIONCONTEXT', `$,'Model',3,1.E-05,${achsen([0, 0, 0])},$`);
  let laenge = e('IFCSIUNIT', `*,.LENGTHUNIT.,${einheit === 1000 ? '.MILLI.' : '$'},.METRE.`);
  if (wahl === 'fuss') laenge = e('IFCCONVERSIONBASEDUNIT', `${e('IFCDIMENSIONALEXPONENTS', '1,0,0,0,0,0,0')},.LENGTHUNIT.,'FOOT',${e('IFCMEASUREWITHUNIT', `IFCLENGTHMEASURE(0.3048),${laenge}`)}`);
  const u = [laenge, e('IFCSIUNIT', '*,.PLANEANGLEUNIT.,$,.RADIAN.')];
  const projekt = e('IFCPROJECT', `${id()},${h},'Test',$,$,$,$,(${ctx}),${e('IFCUNITASSIGNMENT', liste(u))}`);
  const teile = (von: string, was: string[]) => e('IFCRELAGGREGATES', `${id()},${h},$,$,${von},${liste(was)}`);
  const haus = ort('$', [100, 50, 0], winkel);
  const bau = e('IFCBUILDING', `${id()},${h},'Haus',$,$,${haus},$,$,.ELEMENT.,$,$,$`);
  teile(projekt, [bau]);

  /** Senkrecht ausgezogenes Profil, Ecken in Metern */
  const koerper = (ecken: P2[], hoehe: number) => {
    const profil = e('IFCARBITRARYCLOSEDPROFILEDEF', `.AREA.,$,${e('IFCPOLYLINE', liste([...ecken, ecken[0]].map(punkt)))}`);
    const k = e('IFCEXTRUDEDAREASOLID', `${profil},${achsen([0, 0, 0])},${richtung([0, 0, 1])},${m(hoehe)}`);
    return e('IFCPRODUCTDEFINITIONSHAPE', `$,$,(${e('IFCSHAPEREPRESENTATION', `${ctx},'Body','SweptSolid',(${k})`)})`);
  };
  const quader = (l: number, t: number, hoehe: number) => koerper([[-l / 2, -t / 2], [l / 2, -t / 2], [l / 2, t / 2], [-l / 2, t / 2]], hoehe);

  const geschosse: string[] = [];
  const geschoss = (name: string, z: number) => {
    const o = ort(haus, [0, 0, z]), g = e('IFCBUILDINGSTOREY', `${id()},${h},'${name}',$,$,${o},$,$,.ELEMENT.,${m(z)}`), inhalt: string[] = [], raeume: string[] = [];
    geschosse.push(g);
    /** Bauteil im Geschoss; `rest` sind die Angaben nach dem Tag */
    const teil = (typ: string, name: string, p: P3, grad: number, form: string, rest = '') => {
      const x = e(typ, `${id()},${h},'${name}',$,$,${ort(o, p, grad)},${form},$${rest}`);
      inhalt.push(x);
      return x;
    };
    const wandAus = (form: string) => teil(alt ? 'IFCWALLSTANDARDCASE' : 'IFCWALL', 'Wand', [0, 0, 0], 0, form, alt ? '' : ',$');
    return {
      teil, wandAus,
      wand(a: P2, b: P2, t: number, hoehe: number) {
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n: P2 = [(-(b[1] - a[1]) / L) * (t / 2), ((b[0] - a[0]) / L) * (t / 2)];
        return wandAus(koerper([[a[0] + n[0], a[1] + n[1]], [a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]]], hoehe));
      },
      /** Öffnung in der Wand, auf Wunsch mit Tür oder Fenster darin */
      oeffnung(wand: string, p: P2, grad: number, breite: number, z0: number, hoehe: number, was?: 'IFCDOOR' | 'IFCWINDOW') {
        const loch = e('IFCOPENINGELEMENT', `${id()},${h},'Loch',$,$,${ort(o, [...p, z0], grad)},${quader(breite, 1, hoehe)},$${alt ? '' : ',.OPENING.'}`);
        e('IFCRELVOIDSELEMENT', `${id()},${h},$,$,${wand},${loch}`);
        if (!was) return;
        const f = teil(was, was === 'IFCDOOR' ? 'Tür' : 'Fenster', [...p, z0], grad, quader(breite, 0.08, hoehe), `,${m(hoehe)},${m(breite)}${alt ? '' : ',$,$,$'}`);
        e('IFCRELFILLSELEMENT', `${id()},${h},$,$,${loch},${f}`);
      },
      raum(name: string, ecken: P2[], hoehe: number) {
        raeume.push(e('IFCSPACE', `${id()},${h},'0.${raeume.length + 1}',$,$,${ort(o, [0, 0, 0])},${koerper(ecken, hoehe)},'${name}',.ELEMENT.,${alt ? '.INTERNAL.' : '$'},$`));
      },
      quader,
      fertig() {
        if (raeume.length) teile(g, raeume);
        if (inhalt.length) e('IFCRELCONTAINEDINSPATIALSTRUCTURE', `${id()},${h},$,$,${liste(inhalt)},${g}`);
      },
    };
  };
  /** Gerätetyp, wie ihn IFC2X3 für Steckdosen und Schalter braucht */
  const typ = (art: string, name: string, von: string, sorte: string) => {
    const t = e(art, `${id()},${h},'${name}',$,$,$,$,$,$,.${sorte}.`);
    e('IFCRELDEFINESBYTYPE', `${id()},${h},$,$,(${von}),${t}`);
  };
  return {
    e, geschoss, koerper, typ, h, id,
    text() {
      teile(bau, geschosse);
      return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');\nFILE_NAME('test.ifc','2026-12-28T00:00:00',('Test'),('Test'),'','','');\nFILE_SCHEMA(('${schema}'));\nENDSEC;\nDATA;\n${zeilen.join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
    },
  };
}

/**
 * Haus 10 × 8 m mit zwei Geschossen. Unten: Außenwände 0,36 m, Innenwand 0,12 m, zwei Räume, davon einer L-förmig,
 * Treppe und Elektrogeräte. Oben: Außenwände und eine runde Wand.
 */
export function testhaus(wahl: ModellWahl = {}) {
  const M = ifcSchreiber(wahl), alt = wahl.schema === 'IFC2X3', T = 0.36, a = T / 2;
  const eg = M.geschoss('Erdgeschoss', 0), og = M.geschoss('Obergeschoss', 2.8);
  /** Außenwände bis zu den Außenkanten, mit stumpfen Stößen wie im CAD-Programm */
  const aussen = (g: typeof eg) => [
    g.wand([-a, 0], [10 + a, 0], T, 2.5), g.wand([10, a], [10, 8 - a], T, 2.5), g.wand([10 + a, 8], [-a, 8], T, 2.5), g.wand([0, 8 - a], [0, a], T, 2.5),
  ];
  const [sued, ost] = aussen(eg), innen = eg.wand([6, a], [6, 4 + 0.06], 0.12, 2.5);
  eg.wand([6 + 0.06, 4], [10 - a, 4], 0.12, 2.5);
  eg.oeffnung(sued, [2, 0], 0, 1.01, 0, 2.13, 'IFCDOOR');
  eg.oeffnung(sued, [8, 0], 0, 1.5, 0.8, 1.4, 'IFCWINDOW');
  eg.oeffnung(ost, [10, 6], 90, 2, 0, 2.2, 'IFCWINDOW');
  eg.oeffnung(innen, [6, 2], 90, 0.9, 0, 2.1);
  eg.raum('K\\X2\\00FC\\X0\\che', [[6.06, a], [10 - a, a], [10 - a, 3.94], [6.06, 3.94]], 2.5);
  eg.raum('Wohnen', [[a, a], [5.94, a], [5.94, 4.06], [10 - a, 4.06], [10 - a, 8 - a], [a, 8 - a]], 2.5);
  eg.teil('IFCSTAIR', 'Treppe', [2, 6, 0], 0, eg.quader(3, 1, 1), ',.NOTDEFINED.');
  eg.teil('IFCFURNISHINGELEMENT', 'Tisch', [3, 3, 0], 0, eg.quader(1.6, 0.8, 0.75));

  // Elektrogeräte: neuere Dateien haben eigene Klassen, ältere nur FlowTerminal mit Typ
  const dose = eg.quader(0.08, 0.03, 0.08), an = (typ: string, name: string, p: P3, grad: number, sorte: string) => {
    if (!alt) return eg.teil(typ, name, p, grad, dose, `,.${sorte}.`);
    const alter = typ === 'IFCELECTRICDISTRIBUTIONBOARD' ? 'IFCELECTRICDISTRIBUTIONPOINT' : typ === 'IFCSWITCHINGDEVICE' ? 'IFCFLOWCONTROLLER' : 'IFCFLOWTERMINAL';
    const x = eg.teil(alter, name, p, grad, dose, alter === 'IFCELECTRICDISTRIBUTIONPOINT' ? ',.DISTRIBUTIONBOARD.,$' : '');
    if (alter !== 'IFCELECTRICDISTRIBUTIONPOINT') M.typ(typ + 'TYPE', name, x, sorte);
    return x;
  };
  an('IFCELECTRICDISTRIBUTIONBOARD', 'HV', [a + 0.02, 5, 1.4], 90, 'DISTRIBUTIONBOARD');
  an('IFCOUTLET', 'Steckdose', [3.5, a + 0.02, 0.26], 0, 'POWEROUTLET');
  an('IFCOUTLET', 'Steckdose', [6.08, 3, 1.11], 90, 'POWEROUTLET');
  an('IFCSWITCHINGDEVICE', 'Taster', [5.92, 3, 1.01], 90, 'TOGGLESWITCH');
  an('IFCLIGHTFIXTURE', 'Deckenleuchte', [3, 4, 2.4], 0, 'POINTSOURCE');
  an('IFCOUTLET', 'Bodendose', [3, 5, 0], 0, 'POWEROUTLET');
  an('IFCOUTLET', 'Netzwerkdose', [4, a + 0.02, 0.26], 0, 'DATAOUTLET');
  eg.fertig();

  aussen(og);
  // Viertelkreis um (0, 0) mit Radius 3 m, 20 cm dick
  const bogen = (rad: number, von: number, bis: number) => Array.from({ length: 13 }, (_, i): P2 => { const w = ((von + ((bis - von) * i) / 12) * Math.PI) / 180; return [rad * Math.cos(w), rad * Math.sin(w)]; });
  og.wandAus(M.koerper([...bogen(3.1, 3, 87), ...bogen(2.9, 87, 3)], 2.5));
  og.fertig();
  M.geschoss('Dach', 5.6).fertig();
  return M.text();
}
