/** Competition ranking: equal marks share a rank, next rank skips (1, 2, 2, 4). Absent students (null) get none. */
export function rankMarks<T extends { marks: number | null }>(rows: T[]): (T & { rank: number | null })[] {
  const sorted = rows.map((r) => r.marks).filter((m): m is number => m !== null).sort((a, b) => b - a);
  return rows.map((r) => ({ ...r, rank: r.marks === null ? null : sorted.indexOf(r.marks) + 1 }));
}
export function averageMarks(rows: { marks: number | null }[]): number | null {
  const m = rows.map((r) => r.marks).filter((x): x is number => x !== null);
  return m.length ? Math.round((m.reduce((a, b) => a + b * 100, 0) / m.length)) / 100 : null;
}
