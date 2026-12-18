import { useEffect, useState } from "react";
import type { QuestionData, QuestionSummary } from "./types";

const requests = new Map<string, Promise<unknown>>();

function load<T>(path: string): Promise<T> {
  let request = requests.get(path);
  if (!request) {
    request = fetch(path).then((res) => {
      if (!res.ok) throw new Error(`${path}: ${res.status} ${res.statusText}`);
      return res.json();
    });
    // A failed request shouldn't stick; the next visit tries again.
    request.catch(() => requests.delete(path));
    requests.set(path, request);
  }
  return request as Promise<T>;
}

type Loaded<T> = { data?: T; error?: string };

function useJson<T>(path: string): Loaded<T> {
  const [state, setState] = useState<Loaded<T> & { path: string }>({ path });
  useEffect(() => {
    let live = true;
    load<T>(path).then(
      (data) => live && setState({ path, data }),
      (err: Error) => live && setState({ path, error: err.message }),
    );
    return () => {
      live = false;
    };
  }, [path]);
  return state.path === path ? state : {};
}

export const useIndex = () => useJson<QuestionSummary[]>("/data/index.json");

export const useQuestion = (n: number | string) => useJson<QuestionData>(`/data/q${n}.json`);
