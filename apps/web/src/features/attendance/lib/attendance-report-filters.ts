export function parseFilterList(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  return [
    ...new Set(
      raw
        .split(',')
        .map((part) => {
          try {
            return decodeURIComponent(part.trim());
          } catch {
            return part.trim();
          }
        })
        .filter(Boolean),
    ),
  ];
}

export function serializeFilterList(values: string[]): string {
  return values
    .map((value) => encodeURIComponent(value.trim()))
    .filter(Boolean)
    .join(',');
}

export function readFilterParam(
  params: { get(key: string): string | null; getAll?(key: string): string[] },
  key: string,
): string[] {
  const repeated = params.getAll?.(key) ?? [];
  if (repeated.length > 1) {
    return [...new Set(repeated.map((value) => value.trim()).filter(Boolean))];
  }
  return parseFilterList(params.get(key));
}
