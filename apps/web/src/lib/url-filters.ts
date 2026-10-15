export type UrlField = {
  key: string;
  kind: 'string' | 'boolean' | 'number' | 'csv';
  /** Leave this value out of the URL. */
  omit?: string;
};

export function readUrlFields(
  params: URLSearchParams,
  fields: UrlField[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const raw = params.get(field.key);
    if (field.kind === 'boolean') {
      if (raw === '1' || raw === 'true') out[field.key] = true;
      else if (raw === '0' || raw === 'false') out[field.key] = false;
      else out[field.key] = undefined;
      continue;
    }
    if (field.kind === 'number') {
      if (raw == null || raw.trim() === '') {
        out[field.key] = undefined;
        continue;
      }
      const parsed = Number(raw);
      out[field.key] = Number.isFinite(parsed) ? parsed : undefined;
      continue;
    }
    if (field.kind === 'csv') {
      const list = raw?.split(',').map((part) => part.trim()).filter(Boolean) ?? [];
      out[field.key] = list.length ? list : undefined;
      continue;
    }
    out[field.key] = raw && raw !== field.omit ? raw : undefined;
  }
  return out;
}

/** Absent URL keys keep the default. Present values replace it. */
export function readUrlFieldsOnto<T extends Record<string, unknown>>(
  params: URLSearchParams,
  fields: UrlField[],
  defaults: T,
): T {
  const read = readUrlFields(params, fields);
  const next = { ...defaults };
  for (const field of fields) {
    if (!params.has(field.key)) continue;
    (next as Record<string, unknown>)[field.key] = read[field.key];
  }
  return next;
}

export function writeUrlFields(
  params: URLSearchParams,
  fields: UrlField[],
  values: Record<string, unknown>,
): void {
  for (const field of fields) {
    params.delete(field.key);
    const value = values[field.key];
    if (field.kind === 'boolean') {
      if (value === true) params.set(field.key, '1');
      if (value === false) params.set(field.key, '0');
      continue;
    }
    if (field.kind === 'number') {
      if (typeof value === 'number' && Number.isFinite(value)) {
        params.set(field.key, String(value));
      }
      continue;
    }
    if (field.kind === 'csv') {
      const list = Array.isArray(value)
        ? value.map((item) => String(item).trim()).filter(Boolean)
        : [];
      if (list.length) params.set(field.key, list.join(','));
      continue;
    }
    const text = value == null ? '' : String(value).trim();
    if (!text || text === field.omit) continue;
    params.set(field.key, text);
  }
}

export function urlFieldSignature(
  fields: UrlField[],
  values: Record<string, unknown>,
): string {
  return JSON.stringify(fields.map((field) => values[field.key] ?? null));
}

type SyncArgs = {
  hydrated: { current: boolean };
  localSigRef: { current: string };
  searchParamsKey: string;
  pathname: string;
  router: { replace: (href: string, options?: { scroll?: boolean }) => void };
  fields: UrlField[];
  values: Record<string, unknown>;
  defaults: Record<string, unknown>;
  applyParsed: (parsed: Record<string, unknown>, params: URLSearchParams) => void;
  writeExtra?: (params: URLSearchParams) => void;
};

/**
 * Keeps filter fields in the query string. The first run adopts the URL.
 * A later URL change (reload, back) wins. An edit writes the URL without
 * dropping search, page, or other keys owned by `writeExtra`.
 */
export function syncFilterUrl(args: SyncArgs): void {
  const params = new URLSearchParams(args.searchParamsKey);
  const parsed = readUrlFieldsOnto(params, args.fields, args.defaults);
  const urlSig = urlFieldSignature(args.fields, parsed);
  const localSig = urlFieldSignature(args.fields, args.values);

  if (!args.hydrated.current) {
    args.hydrated.current = true;
    args.localSigRef.current = urlSig;
    if (localSig !== urlSig) args.applyParsed(parsed, params);
    return;
  }

  if (args.localSigRef.current === localSig && localSig !== urlSig) {
    args.localSigRef.current = urlSig;
    args.applyParsed(parsed, params);
    return;
  }

  args.localSigRef.current = localSig;
  writeUrlFields(params, args.fields, args.values);
  args.writeExtra?.(params);
  const next = params.toString();
  if (next !== args.searchParamsKey) {
    args.router.replace(next ? `${args.pathname}?${next}` : args.pathname, {
      scroll: false,
    });
  }
}
