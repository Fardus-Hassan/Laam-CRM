/** Normalize legacy array or paginated `{ items, total, page, pageSize }` API responses. */
export function coercePagedResult<T>(
  result:
    | T[]
    | {
        items: T[];
        total: number;
        page: number;
        pageSize: number;
      },
  fallbackPage = 1,
  fallbackPageSize = 25,
): { items: T[]; total: number; page: number; pageSize: number } {
  if (Array.isArray(result)) {
    return {
      items: result,
      total: result.length,
      page: fallbackPage,
      pageSize: fallbackPageSize,
    };
  }
  return result;
}
