// Every pair of a screen through analysePair, spread across Bun Workers. One thread needs
// about 1.3 ms a pair, so the ~149,000 pairs of every eligible Bybit coin would take over
// three minutes; the workers share them out. The statistics are the same function either way.
import type { PairAnalysis } from "../stats/pair";

/** What a worker is given: every coin's closes, and its slice [from, to) of the pairs i < j. */
export interface PairsJob {
  closes: number[][];
  from: number;
  to: number;
}
/** What a worker sends back: the next results of its slice, in order. */
export interface PairsMessage {
  results: PairAnalysis[];
  done?: true;
}

export type AnalysedPair = PairAnalysis & { symbolA: string; symbolB: string };

// A worker costs some start-up time, so small screens use fewer of them.
const PAIRS_PER_WORKER = 2000;

/**
 * Every pair i < j of `symbols` (with `closes` in the same order), in that order, so symbolA is
 * the first of the two. `onProgress` hears how many pairs are done as the results come in.
 * `workers` defaults to one per spare core, fewer for a small screen.
 */
export async function analyseEveryPair(
  symbols: string[],
  closes: number[][],
  { onProgress, workers }: { onProgress?: (done: number, total: number) => void; workers?: number } = {},
): Promise<AnalysedPair[]> {
  const total = (symbols.length * (symbols.length - 1)) / 2;
  const count = workers ?? Math.max(1, Math.min(navigator.hardwareConcurrency - 1, Math.ceil(total / PAIRS_PER_WORKER)));
  const slices: PairAnalysis[][] = Array.from({ length: count }, () => []);
  const started: Worker[] = [];
  let done = 0;
  try {
    await Promise.all(
      slices.map((slice, w) => {
        const worker = new Worker(new URL("./pairs-worker.ts", import.meta.url));
        started.push(worker);
        return new Promise<void>((resolve, reject) => {
          worker.onmessage = ({ data }: MessageEvent<PairsMessage>) => {
            slice.push(...data.results);
            done += data.results.length;
            onProgress?.(done, total);
            if (data.done) resolve();
          };
          worker.onerror = (event) => reject(new Error(`testing pairs failed: ${event.message}`));
          const job: PairsJob = { closes, from: Math.floor((total * w) / count), to: Math.floor((total * (w + 1)) / count) };
          worker.postMessage(job);
        });
      }),
    );
  } finally {
    for (const worker of started) worker.terminate();
  }

  const results = slices.flat();
  const pairs: AnalysedPair[] = [];
  for (let i = 0; i < symbols.length; i++) {
    for (let j = i + 1; j < symbols.length; j++) {
      pairs.push({ symbolA: symbols[i]!, symbolB: symbols[j]!, ...results[pairs.length]! });
    }
  }
  return pairs;
}
