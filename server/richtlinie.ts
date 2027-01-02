/**
 * Was die Seite laden und ausführen darf. Der Server schickt die Regeln als Kopfzeile; beim Bauen kommen sie zusätzlich
 * in die Seite, weil GitHub Pages keine eigenen Kopfzeilen kennt. wasm-unsafe-eval erlaubt nur WebAssembly für den IFC-Import, kein eval.
 */
export const RICHTLINIE = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'";
