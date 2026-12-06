// Stretch: spread s_t = A_t - beta * B_t over the window;
// z = (s_T - mean(s)) / std(s, ddof=1), where T is the last day.
// It uses only the closes it is given, so the value for day T reads nothing after T.

export function stretch(a: readonly number[], b: readonly number[], beta: number): number {
  if (a.length !== b.length || a.length < 2) throw new Error("stretch needs two series of the same length, at least 2");
  const s = a.map((ai, i) => ai - beta * b[i]!);
  const mean = s.reduce((sum, x) => sum + x, 0) / s.length;
  const variance = s.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (s.length - 1);
  return (s[s.length - 1]! - mean) / Math.sqrt(variance);
}
