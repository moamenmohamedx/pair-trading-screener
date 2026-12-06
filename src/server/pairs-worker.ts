// One worker of analyseEveryPair (pairs.ts): tests its slice [from, to) of the pairs i < j,
// in that order, and posts the results in batches so the screen can report progress.
import { analysePair, type PairAnalysis } from "../stats/pair";
import type { PairsJob, PairsMessage } from "./pairs";

declare const self: Worker;

const BATCH = 2000;

self.onmessage = ({ data: { closes, from, to } }: MessageEvent<PairsJob>) => {
  const post = (message: PairsMessage) => self.postMessage(message);
  let batch: PairAnalysis[] = [];
  let k = 0;
  for (let i = 0; i < closes.length && k < to; i++) {
    for (let j = i + 1; j < closes.length && k < to; j++, k++) {
      if (k < from) continue;
      batch.push(analysePair(closes[i]!, closes[j]!));
      if (batch.length === BATCH) {
        post({ results: batch });
        batch = [];
      }
    }
  }
  post({ results: batch, done: true });
};
