/** Eigener Thread für Berechnungen, gestartet von rechner.ts. Hat keinen Zugang zur Datenbank. */
import { parentPort } from 'node:worker_threads';
import { aufgaben, type Antwort, type Aufgaben } from './aufgaben';

parentPort?.on('message', ({ art, eingabe }: { art: keyof Aufgaben; eingabe: never }) => {
  let a: Antwort;
  try { a = { ergebnis: aufgaben[art](eingabe) }; } catch (e) { a = { fehler: (e as Error).message, stapel: (e as Error).stack }; }
  parentPort!.postMessage(a);
});
