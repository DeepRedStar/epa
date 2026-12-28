/** 3D-Ansicht mit Three.js; fällt ohne WebGL still weg. */
import {
  BoxGeometry, Color, ColorManagement, CylinderGeometry, DirectionalLight, Group, HemisphereLight, LinearSRGBColorSpace,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Raycaster, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer,
  type ColorRepresentation, type Intersection, type Material, type Object3D,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Punkt, Wand } from '../modell/typen';
import { anStelle, auf, dicke, laenge, oeffnungHoehe, richtung } from '../modell/geometrie';
import { geraet, istGeraetTyp, wand } from '../modell/projekt';
import { $, farbe, toast } from './hilfen';
import { leuchteSetzen, setzen, verbinden } from './werkzeuge';
import { z, zeichnen } from './zustand';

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

const inRaum = (p: Punkt) => z.S.labels.some(({ r }) => r && p[0] > r[0] && p[0] < r[2] && p[1] > r[1] && p[1] < r[3]);

function antippen(hits: Intersection<Object3D>[]) {
  const id = hits.find((h) => h.object.userData.d)?.object.userData.d as number | undefined, { tool } = z;
  if (tool === 'cable') return verbinden(id == null ? undefined : geraet(z.S, id));
  if (id != null && (tool === 'select' || istGeraetTyp(tool))) { z.sel = id; return zeichnen(); }
  if (tool === 'lamp') {
    const f = hits.find((h) => h.object.userData.f);
    if (f) leuchteSetzen([f.point.x, f.point.z]);
    return;
  }
  // Durchsichtige Wände: bevorzugt die Wandfläche, die zu einem Raum zeigt
  const flaechen = hits.flatMap((h) => {
    const w = wand(z.S, h.object.userData.w);
    if (!w || !h.face) return [];
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld), u = richtung(w), q = auf(w, [h.point.x, h.point.z]);
    q.d = -n.x * u[1] + n.z * u[0] >= 0 ? 1 : -1;
    return [{ q, innen: inRaum([h.point.x + n.x * 0.15, h.point.z + n.z * 0.15]) }];
  });
  const n = (flaechen.find((f) => f.innen) ?? flaechen[0])?.q;
  if (tool === 'door' || tool === 'window' || istGeraetTyp(tool)) return n ? setzen(n) : toast('Bitte eine Wand antippen.');
  if (tool === 'select') { z.sel = n ? n.w.id : null; zeichnen(); }
}

export function ansichtAusrichten(vonOben = false) {
  if (!b3) return;
  const p = z.S.walls.flatMap((w) => [w.a, w.b]);
  if (!p.length) p.push([0, 0], [8, 6]);
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const x = (x0 + x1) / 2, y = (y0 + y1) / 2, d = Math.max(4, Math.hypot(x1 - x0, y1 - y0)) * Math.max(1, 1.45 / b3.kamera.aspect);
  b3.steuerung.target.set(x, 0.8, y);
  if (vonOben) b3.kamera.position.set(x, d * 1.25, y + 0.01);
  else b3.kamera.position.set(x - d * 0.36, d * 0.85, y + d * 0.8);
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
  const g = b3.gruppe, { S } = z;
  g.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as Material).dispose(); } });
  g.clear();
  const mat = (c: ColorRepresentation, o = 1) => new MeshLambertMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o === 1 });
  /** Quader entlang einer Wand von s0 bis s1 und z0 bis z1 */
  const quader = (w: Wand, s0: number, s1: number, z0: number, z1: number, t: number, m: Material, versatz = 0) => {
    if (s1 - s0 < 0.01 || z1 - z0 < 0.01) return;
    const u = richtung(w), p = anStelle(w, (s0 + s1) / 2), q = new Mesh(new BoxGeometry(s1 - s0, z1 - z0, t), m);
    q.position.set(p[0] - u[1] * versatz, (z0 + z1) / 2, p[1] + u[0] * versatz);
    q.rotation.y = -Math.atan2(u[1], u[0]);
    q.userData.w = w.id;
    g.add(q);
    return q;
  };

  const ps = S.walls.flatMap((w) => [w.a, w.b]);
  if (ps.length) {
    const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
    const x0 = Math.min(...xs) - 0.3, x1 = Math.max(...xs) + 0.3, y0 = Math.min(...ys) - 0.3, y1 = Math.max(...ys) + 0.3;
    const boden = new Mesh(new BoxGeometry(x1 - x0, 0.1, y1 - y0), mat(cssFarbe('--floor')));
    boden.position.set((x0 + x1) / 2, -0.055, (y0 + y1) / 2);
    boden.userData.f = 1;
    g.add(boden);
  }

  const mauer = mat(0xf4f6f5, z.xray ? 0.34 : 1), glas = mat(0x7fc4de, 0.4), rahmen = mat(0x8a5a35);
  for (const w of S.walls) {
    const L = laenge(w), t = dicke(w);
    let s = -t / 2;
    for (const o of S.opens.filter((x) => x.w === w.id).sort((a, b) => a.s - b.s)) {
      const a = o.s - o.l / 2, b = o.s + o.l / 2, [z0, z1] = oeffnungHoehe(o, S.H);
      quader(w, s, a, 0, S.H, t, mauer);
      quader(w, a, b, z1, S.H, t, mauer);
      quader(w, a, b, 0, z0, t, mauer);
      if (o.t === 'window') quader(w, a, b, z0, z1, 0.03, glas);
      else {
        quader(w, a, a + 0.05, 0, z1, t + 0.03, rahmen);
        quader(w, b - 0.05, b, 0, z1, t + 0.03, rahmen);
        quader(w, a, b, z1 - 0.05, z1, t + 0.03, rahmen);
      }
      s = b;
    }
    quader(w, s, L + t / 2, 0, S.H, t, mauer);
  }

  const akzent = cssFarbe('--acc'), unsichtbar = new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const AUSSEHEN = { socket: [0.13, 0.13, 0xf26a1b], switch: [0.13, 0.13, 0x2d86c9], big: [0.22, 0.22, 0xc22f3f], board: [0.4, 0.55, 0x39474c] } as const;
  for (const d of S.devs) {
    const an = z.sel === d.id || z.from === d.id;
    if (d.t === 'lamp') {
      const k = new Mesh(new SphereGeometry(0.15, 20, 14), new MeshBasicMaterial({ color: an ? akzent : 0xffd77a }));
      k.position.set(d.x, S.H - 0.12, d.y);
      k.userData.d = d.id;
      g.add(k);
      continue;
    }
    const [a, h, c] = AUSSEHEN[d.t], w = wand(S, d.w)!;
    const q = quader(w, d.s - a / 2, d.s + a / 2, d.h - h / 2, d.h + h / 2, 0.05, mat(an ? akzent : c), d.d * (dicke(w) / 2 + 0.02));
    if (q) q.userData.d = d.id;
    // Größere unsichtbare Fläche, damit kleine Geräte gut zu treffen sind
    const p = anStelle(w, d.s), k = new Mesh(new SphereGeometry(0.22, 8, 6), unsichtbar);
    k.position.set(p[0], d.h, p[1]);
    k.userData.d = d.id;
    g.add(k);
  }

  for (const c of S.cables) {
    const weg = z.wege.get(c.id);
    if (!weg) continue;
    const nr = z.kreise.vonLeitung.get(c.id), versatz = (((nr ?? 0) % 4) - 1.5) * 0.03;
    const m = new MeshBasicMaterial({ color: z.sel === c.id ? akzent : farbe(nr, '#7b878b') });
    const v = weg.pts.map((p) => new Vector3(p[0], p[2] + versatz, p[1]));
    for (let i = 1; i < v.length; i++) {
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
