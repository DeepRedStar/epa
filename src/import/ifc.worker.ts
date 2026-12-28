/** Liest IFC-Dateien neben der Oberfläche her, damit sie bei großen Modellen bedienbar bleibt. */
import { IfcAPI } from 'web-ifc';
import wasm from 'web-ifc/web-ifc.wasm?url';
import { ifcLesen } from './ifc';
import { projektAusIfc, type IfcErgebnis } from './ifcprojekt';

export type Antwort = { ergebnis: IfcErgebnis | null } | { fehler: string };

self.onmessage = async (e: MessageEvent<ArrayBuffer>) => {
  try {
    const api = new IfcAPI();
    await api.Init(() => new URL(wasm, self.location.href).href, true);
    self.postMessage({ ergebnis: projektAusIfc(ifcLesen(api, new Uint8Array(e.data))) } satisfies Antwort);
  } catch (f) { self.postMessage({ fehler: String(f) } satisfies Antwort); }
};
