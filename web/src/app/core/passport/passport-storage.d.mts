export function readPassport(storage?: () => Storage): Record<string, number>;
export function writePassport(value: Record<string, number>, storage?: () => Storage): void;
export function sortPassport<T extends { code: string; label: string }>(
  countries: T[],
  counts: Record<string, number>,
  language?: string,
): T[];
