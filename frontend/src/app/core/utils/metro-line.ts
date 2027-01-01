/** Sorts line ids the way riders read them: 1, 2, 3, 3bis, 4 … 14. */
export function compareLines(a: string, b: string): number {
  return parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b);
}

/** Short form, to fit in a badge: 3b. */
export function lineNumber(lineId: string): string {
  return lineId.replace('B', 'b');
}

/** The engine names the branch lines "3B" and "7B"; riders know them as 3bis and 7bis. */
export function lineLabel(lineId: string): string {
  return lineId.replace(/B$/, 'bis');
}
