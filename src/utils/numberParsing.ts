export function parseCurrency(value: string): number {
  return parseNumber(value.replace(/[£,]/g, ''));
}

export function parsePercentage(value: string): number {
  return parseNumber(value.replace('%', ''));
}

export function parseNumber(value: string): number {
  const match = value.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  if (!match) {
    throw new Error(`No numeric value could be parsed from "${value}".`);
  }

  return Number(match[0]);
}

export function isAscending(values: number[]): boolean {
  return values.every((value, index) => index === 0 || values[index - 1] <= value);
}

export function formatWholePounds(value: number): string {
  return value.toLocaleString('en-GB', {
    maximumFractionDigits: 0
  });
}
