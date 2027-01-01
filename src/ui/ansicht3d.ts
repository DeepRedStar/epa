/** 3D-Ansicht mit Three.js; fällt ohne WebGL still weg. */
import { einsaetze } from '../modell/projekt';
import { ebenenSicht } from './ebenen';
import { FAMILIEN, familieVon, knoten, NETZ } from '../modell/netz';
import { deckeSetzen } from './netz';
import { blickSicht } from '../modell/bestand';
import { statusStrich } from './grundriss';
import {
  BoxGeometry, Color, ColorManagement, CylinderGeometry, DirectionalLight, Group, HemisphereLight, LinearSRGBColorSpace,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Raycaster, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer,
  type ColorRepresentation, type Intersection, type Material, type Object3D,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { bereichFlaeche, EINBAUTEN } from '../modell/raumarten';
import type { Punkt, Rechteck, Wand } from '../modell/typen';
import { geschossSicht, hoehenlagen, steigAnschluss, steigpunkte } from '../modell/geschosse';
import { anStelle, auf, dicke, laenge, oeffnungHoehe, richtung } from '../modell/geometrie';
import { geraet, imRaum, istGeraetTyp, wand } from '../modell/projekt';
import { $, farbe, toast } from './hilfen';
import { offeneGruppe, schalten } from './schaltleiste';
import { auswaehlen, leuchteSetzen, setzen, verbinden } from './werkzeuge';
import { aktuell, sicht, z } from './zustand';

interface Buehne { r: WebGLRenderer; szene: Scene; kamera: PerspectiveCamera; steuerung: OrbitControls; gruppe: Group }
let b3: Buehne | null = null;
const box = $('d3');
const malen = () => b3?.r.render(b3.szene, b3.kamera);

export function ansichtStarten() {
  // Farben unverändert ausgeben, passend zu den CSS-Farben des Plans
  ColorManagement.enabled = false;
  const r = new WebGLRenderer({ antialias: true, alpha: true });
  r.outputColorSpace = LinearSRGBColorSpace;
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  box.prepend(r.domElement);
  const szene = new Scene(), kamera = new PerspectiveCamera(42, 1, 0.1, 300), steuerung = new OrbitControls(kamera, r.domElement);
  steuerung.maxPolarAngle = 1.5;
  const sonne = new DirectionalLight(0xffffff, 0.55 * Math.PI);
  sonne.position.set(-6, 14, 9);
  const gruppe = new Group();
  szene.add(new HemisphereLight(0xffffff, 0x98a0a0, 0.75 * Math.PI), sonne, gruppe);
  b3 = { r, szene, kamera, steuerung, gruppe };
  steuerung.addEventListener('change', malen);

  let start: Punkt | null = null;
  const el = r.domElement;
  el.addEventListener('pointerdown', (e) => { start = [e.clientX, e.clientY]; });
  el.addEventListener('pointerup', (e) => {
    if (!start || e.button || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6) return;
    const q = el.getBoundingClientRect(), strahl = new Raycaster();
    strahl.setFromCamera(new Vector2(((e.clientX - q.left) / q.width) * 2 - 1, 1 - ((e.clientY - q.top) / q.height) * 2), kamera);
    antippen(strahl.intersectObjects(gruppe.children));
  });
  $('i3').onclick = () => zoomen(0.8);
  $('o3').onclick = () => zoomen(1.25);
  $('top3').onclick = () => ansichtAusrichten(true);
  $('iso3').onclick = () => ansichtAusrichten();
  $('haus').onclick = () => { z.ganz = !z.ganz; ansichtBauen(); ansichtAusrichten(); };
  $('xray').onclick = () => {
    z.xray = !z.xray;
    $('xray').setAttribute('aria-pressed', String(z.xray));
    ansichtBauen();
  };
}

function zoomen(f: number) {
  if (!b3) return;
  const t = b3.steuerung.target;
  b3.kamera.position.sub(t).multiplyScalar(f).add(t);
  b3.steuerung.update();
  malen();
}

const inRaum = (p: Punkt, geschoss: number) => z.S.labels.some((l) => l.g === geschoss && imRaum(l, p));

function antippen(hits: Intersection<Object3D>[]) {
  const id = hits.find((h) => h.object.userData.d)?.object.userData.d as number | undefined, { tool } = z;
  if (tool === 'schalt') return schalten(id == null ? undefined : geraet(z.S, id));
  if (tool === 'cable') return verbinden(id == null ? undefined : knoten(z.S, id));
  if (id != null && (tool === 'select' || tool === 'netz' || istGeraetTyp(tool))) return auswaehlen(id);
  const decke = tool === 'netz' && NETZ[z.netzArt].decke;
  if (tool === 'lamp' || decke) {
    const f = hits.find((h) => h.object.userData.f);
    if (f) (decke ? deckeSetzen : leuchteSetzen)([f.point.x, f.point.z], f.object.userData.f);
    return;
  }
  // Durchsichtige Wände: bevorzugt die Wandfläche, die zu einem Raum zeigt
  const flaechen = hits.flatMap((h) => {
    const w = wand(z.S, h.object.userData.w);
    if (!w || !h.face) return [];
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld), u = richtung(w), q = auf(w, [h.point.x, h.point.z]);
    q.d = -n.x * u[1] + n.z * u[0] >= 0 ? 1 : -1;
    return [{ q, innen: inRaum([h.point.x + n.x * 0.15, h.point.z + n.z * 0.15], w.g) }];
  });
  const n = (flaechen.find((f) => f.innen) ?? flaechen[0])?.q;
  if (tool === 'door' || tool === 'window' || tool === 'steig' || tool === 'netz' || istGeraetTyp(tool)) return n ? setzen(n) : toast('Bitte eine Wand antippen.');
  if (tool === 'select') auswaehlen(n ? n.w.id : null);
}

export function ansichtAusrichten(vonOben = false) {
  if (!b3) return;
  const lagen = hoehenlagen(z.S), oben = z.S.geschosse.at(-1)!, hoehe = z.ganz ? lagen.get(oben.id)! + oben.H : aktuell().H;
  const p = (z.ganz || !sicht().walls.length ? z.S : sicht()).walls.flatMap((w) => [w.a, w.b]);
  if (!p.length) p.push([0, 0], [8, 6]);
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const x = (x0 + x1) / 2, y = (y0 + y1) / 2, d = Math.max(4, Math.hypot(x1 - x0, y1 - y0, hoehe - 2.5)) * Math.max(1, 1.45 / b3.kamera.aspect);
  b3.steuerung.target.set(x, hoehe / 3, y);
  if (vonOben) b3.kamera.position.set(x, hoehe / 3 + d * 1.25, y + 0.01);
  else b3.kamera.position.set(x - d * 0.36, hoehe / 3 + d * 0.82, y + d * 0.8);
  b3.steuerung.update();
  malen();
}

export function ansichtGroesse() {
  if (!b3 || !box.clientWidth) return;
  b3.r.setSize(box.clientWidth, box.clientHeight, false);
  b3.kamera.aspect = box.clientWidth / box.clientHeight;
  b3.kamera.updateProjectionMatrix();
  malen();
}

const probe = document.createElement('i');
probe.hidden = true;
document.body.append(probe);
const cssFarbe = (v: string) => { probe.style.color = `var(${v})`; return new Color(getComputedStyle(probe).color); };

export function ansichtBauen() {
  if (!b3) return;
  const g = b3.gruppe, mehrere = z.S.geschosse.length > 1;
  $('haus').hidden = !mehrere;
  $('haus').setAttribute('aria-pressed', String(z.ganz));
  g.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as Material).dispose(); } });
  g.clear();
  const mat = (c: ColorRepresentation, o = 1) => new MeshLambertMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o === 1 });
  /** Fußboden des Geschosses, das gerade gebaut wird */
  let fuss = 0;
  /** Quader entlang einer Wand von s0 bis s1 und z0 bis z1 über dem Fußboden */
  const quader = (w: Wand, s0: number, s1: number, z0: number, z1: number, t: number, m: Material, versatz = 0) => {
    if (s1 - s0 < 0.01 || z1 - z0 < 0.01) return;
    const u = richtung(w), p = anStelle(w, (s0 + s1) / 2), q = new Mesh(new BoxGeometry(s1 - s0, z1 - z0, t), m);
    q.position.set(p[0] - u[1] * versatz, fuss + (z0 + z1) / 2, p[1] + u[0] * versatz);
    q.rotation.y = -Math.atan2(u[1], u[0]);
    q.userData.w = w.id;
    g.add(q);
    return q;
  };

  const akzent = cssFarbe('--acc'), unsichtbar = new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const bodenFarbe = cssFarbe('--floor');
  const AUSSEHEN = { socket: [0.13, 0.13, 0xf26a1b], switch: [0.13, 0.13, 0x2d86c9], big: [0.22, 0.22, 0xc22f3f], board: [0.4, 0.55, 0x39474c], sub: [0.34, 0.38, 0x5b6f77], dose: [0.09, 0.09, 0x8a969a] } as const;
  const wandfarbe = { bleibt: mat(0xf4f6f5, z.xray ? 0.34 : 1), neu: mat(0xd9776f, z.xray ? 0.45 : 1), abbruch: mat(0xe8c13a, 0.4) }, glas = mat(0x7fc4de, 0.4), rahmen = mat(0x8a5a35);

  const lagen = hoehenlagen(z.S), gezeigt = z.ganz ? z.S.geschosse : [aktuell()];
  /** Höhe, die in der Ansicht auf 0 liegt */
  const null0 = z.ganz ? 0 : lagen.get(aktuell().id)!;
  for (const f of gezeigt) {
    const S = blickSicht(geschossSicht(z.S, f.id), z.blick);
    fuss = lagen.get(f.id)! - null0;
    const ps = S.walls.flatMap((w) => [w.a, w.b]);
    if (ps.length) {
      const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
      const x0 = Math.min(...xs) - 0.3, x1 = Math.max(...xs) + 0.3, y0 = Math.min(...ys) - 0.3, y1 = Math.max(...ys) + 0.3;
      // Decken zwischen den Geschossen so stark wie geplant, durchsichtig wie die Wände
      const stark = fuss > 0 ? Math.max(0.02, z.S.geschosse[z.S.geschosse.indexOf(f) - 1].decke) : 0.1;
      const boden = new Mesh(new BoxGeometry(x1 - x0, stark, y1 - y0), mat(bodenFarbe, fuss > 0 && z.xray ? 0.3 : 1));
      boden.position.set((x0 + x1) / 2, fuss - 0.005 - stark / 2, (y0 + y1) / 2);
      boden.userData.f = f.id;
      g.add(boden);
    }

    for (const w of S.walls) {
      const L = laenge(w), t = dicke(w), mauer = wandfarbe[w.bau ?? 'bleibt'];
      let s = -t / 2;
      for (const o of S.opens.filter((x) => x.w === w.id).sort((a, b) => a.s - b.s)) {
        const a = o.s - o.l / 2, b = o.s + o.l / 2, [z0, z1] = oeffnungHoehe(o, f.H);
        quader(w, s, a, 0, f.H, t, mauer);
        quader(w, a, b, z1, f.H, t, mauer);
        quader(w, a, b, 0, z0, t, mauer);
        if (o.t === 'window') quader(w, a, b, z0, z1, 0.03, glas);
        else {
          quader(w, a, a + 0.05, 0, z1, t + 0.03, rahmen);
          quader(w, b - 0.05, b, 0, z1, t + 0.03, rahmen);
          quader(w, a, b, z1 - 0.05, z1, t + 0.03, rahmen);
        }
        s = b;
      }
      quader(w, s, L + t / 2, 0, f.H, t, mauer);
    }

    const bad = z.regeln?.umgebung?.bad, klotz = (r: Rechteck, hoehe: number, m: Material) => {
      const q = new Mesh(new BoxGeometry(Math.max(0.01, r[2] - r[0]), hoehe, Math.max(0.01, r[3] - r[1])), m);
      q.position.set((r[0] + r[2]) / 2, fuss + hoehe / 2, (r[1] + r[3]) / 2);
      g.add(q);
      return q;
    };
    for (const l of S.labels) if (l.art === 'aussen' && l.r) klotz(l.r, 0.01, mat(0x7fae7a, 0.55)).userData.f = f.id;
    for (const e of S.einbauten ?? []) {
      klotz(e.r, e.offen ? 0.02 : EINBAUTEN[e.t].hoehe, mat(z.sel === e.id ? akzent : e.t === 'becken' ? 0x7fc4de : e.t === 'ofen' ? 0x8a8f91 : 0xffffff));
      if (e.t === 'becken' || e.t === 'ofen') continue;
      if (!bad || !['rooms', 'devices', 'check'].includes(z.step)) continue;
      if (e.offen) {
        const q = new Mesh(new CylinderGeometry(bad.brause, bad.brause, bad.hoehe, 24), mat(0x2d86c9, 0.16));
        q.position.set((e.r[0] + e.r[2]) / 2, fuss + bad.hoehe / 2, (e.r[1] + e.r[3]) / 2);
        g.add(q);
      } else { klotz(e.r, bad.hoehe, mat(0x2d86c9, 0.2)); klotz(bereichFlaeche(S, e, bad), bad.hoehe, mat(0x2d86c9, 0.12)); }
    }

    for (const n of ebenenSicht(blickSicht(S, z.blick)).netz ?? []) {
      const c = z.sel === n.id || z.from === n.id ? akzent : parseInt(FAMILIEN[NETZ[n.k].familie].farbe.slice(1), 16), w = n.w == null ? undefined : wand(S, n.w);
      const q = n.w == null ? new Mesh(new CylinderGeometry(0.09, 0.09, 0.05, 20), mat(c)) : quader(w!, n.s! - 0.06, n.s! + 0.06, n.h! - 0.06, n.h! + 0.06, 0.05, mat(c), n.d! * (dicke(w!) / 2 + 0.02));
      if (q) q.userData.d = n.id;
      const p = n.w == null ? [n.x!, n.y!] : anStelle(w!, n.s!), k = new Mesh(new SphereGeometry(0.2, 8, 6), unsichtbar);
      if (n.w == null) { q!.position.set(p[0], fuss + f.H - 0.03, p[1]); g.add(q!); }
      k.position.set(p[0], fuss + (n.h ?? f.H - 0.05), p[1]);
      k.userData.d = n.id;
      g.add(k);
    }
    const offen = offeneGruppe(), inGruppe = offen && [...offen.stellen, ...offen.lasten];
    for (const d of ebenenSicht(blickSicht(S, z.blick)).devs) {
      const an = z.sel === d.id || z.from === d.id || !!inGruppe?.includes(d.id);
      if (d.t === 'lamp') {
        const k = new Mesh(new SphereGeometry(0.15, 20, 14), new MeshBasicMaterial({ color: an ? akzent : 0xffd77a }));
        k.position.set(d.x, fuss + (d.h ?? f.H - 0.12), d.y);
        k.userData.d = d.id;
        g.add(k);
        continue;
      }
      const [a1, h, c] = AUSSEHEN[d.t], a = a1 + (einsaetze(d) - 1) * 0.071, w = wand(S, d.w)!;
      const q = quader(w, d.s - a / 2, d.s + a / 2, d.h - h / 2, d.h + h / 2, 0.05, mat(an ? akzent : d.status === 'rueckbau' ? 0xb3202c : c), d.d * (dicke(w) / 2 + 0.02));
      if (q) q.userData.d = d.id;
      // Größere unsichtbare Fläche, damit kleine Geräte gut zu treffen sind
      const p = anStelle(w, d.s), k = new Mesh(new SphereGeometry(0.22, 8, 6), unsichtbar);
      k.position.set(p[0], fuss + d.h, p[1]);
      k.userData.d = d.id;
      g.add(k);
    }
  }

  // Steigpunkte: dünner Schacht durch jedes erreichte Geschoss
  const schacht = mat(0x7b878b, 0.45);
  for (const s of steigpunkte(z.S)) for (const f of gezeigt) {
    if (!steigAnschluss(z.S, s, f.id)) continue;
    const r = new Mesh(new CylinderGeometry(0.08, 0.08, f.H, 12), z.sel === s.id && s.id ? mat(akzent, 0.6) : schacht);
    r.position.set(s.x, lagen.get(f.id)! - null0 + f.H / 2, s.y);
    if (s.id) r.userData.d = s.id;
    g.add(r);
  }

  const B = ebenenSicht(blickSicht(z.S, z.blick)), netzfarbe = new Map((B.netzleitungen ?? []).map((l) => [l.id, FAMILIEN[familieVon(z.S, l)].farbe]));
  for (const c of [...B.cables, ...(B.netzleitungen ?? [])]) {
    const weg = z.wege.get(c.id) ?? z.netzwege.get(c.id);
    if (!weg) continue;
    const nr = z.kreise.vonLeitung.get(c.id), versatz = (((nr ?? 0) % 4) - 1.5) * 0.03;
    const m = new MeshBasicMaterial({ color: z.sel === c.id ? akzent : statusStrich(c.status, z.blick)?.farbe ?? netzfarbe.get(c.id) ?? farbe(nr, '#7b878b') });
    const v = weg.pts.map((p) => new Vector3(p[0], p[2] - null0 + versatz, p[1]));
    for (let i = 1; i < v.length; i++) {
      if (!z.ganz && (weg.g[i] !== z.g || weg.g[i - 1] !== z.g)) continue;
      const l = v[i].distanceTo(v[i - 1]);
      if (l < 0.005) continue;
      const rohr = new Mesh(new CylinderGeometry(0.028, 0.028, l + 0.03, 6), m);
      rohr.position.copy(v[i]).add(v[i - 1]).multiplyScalar(0.5);
      rohr.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), v[i].clone().sub(v[i - 1]).normalize());
      g.add(rohr);
    }
  }
  malen();
}
