import { useSyncExternalStore } from "react";
import { YOUR_CLASS } from "./paths";
import type { QuestionData, QuestionSummary } from "./types";

// A teacher's own results file, from scripts/run_class.py. It is kept in this
// browser's IndexedDB, which holds files far larger than localStorage allows,
// and is never sent anywhere.
const DB = "diagnoscope";
const STORE = "files";
const KEY = "class";

function request<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const req = act(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.transaction!.oncomplete = () => db.close();
    };
  });
}

// undefined until IndexedDB has answered, then the class or null.
let current: QuestionData | null | undefined;
let reading: Promise<void> | undefined;
const listeners = new Set<() => void>();

function set(next: QuestionData | null) {
  current = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  reading ??= request<QuestionData | undefined>("readonly", (s) => s.get(KEY)).then(
    (data) => set(data ?? null),
    // Private windows in some browsers have no IndexedDB; act as if empty.
    () => set(null),
  );
  return () => listeners.delete(listener);
}

/** The class opened in this browser: undefined while loading, null if none. */
export const useLocalClass = () => useSyncExternalStore(subscribe, () => current);

export class ResultsError extends Error {}

export function parseResults(text: string): QuestionData {
  let data: Partial<QuestionData>;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ResultsError("That file isn't JSON.");
  }
  const complete =
    data?.question === YOUR_CLASS &&
    typeof data.id === "string" &&
    Array.isArray(data.patterns) &&
    Array.isArray(data.nodes) &&
    Array.isArray(data.tests) &&
    typeof data.counts === "object";
  if (!complete) {
    throw new ResultsError(
      "That isn't a results file from run_class.py. It writes diagnoscope.json in the class folder.",
    );
  }
  return data as QuestionData;
}

export async function openResults(file: File) {
  const data = parseResults(await file.text());
  await request("readwrite", (s) => s.put(data, KEY));
  set(data);
}

export async function removeClass(data: QuestionData) {
  await request("readwrite", (s) => s.delete(KEY));
  localStorage.removeItem(`drafts:${data.id}`);
  set(null);
}

export const summarize = (data: QuestionData): QuestionSummary => ({
  question: data.question,
  title: data.title,
  function: data.function,
  ...data.counts,
  covered:
    data.counts.covered ??
    data.patterns.filter((p) => !p.rare && p.likely_cause).reduce((sum, p) => sum + p.size, 0),
});

/** Opens the sample class that ships with the site, as if its file had been
 * picked. */
export async function openSample() {
  const res = await fetch("/samples/top-k.json");
  if (!res.ok) throw new ResultsError(`The sample couldn't be loaded: ${res.status}`);
  await openResults(new File([await res.blob()], "top-k.json"));
}
