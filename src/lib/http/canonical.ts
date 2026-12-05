import { z } from 'zod';

type Values = Readonly<Record<string, unknown>>;

/**
 * Where a request's answer is, when it writes a parameter another way than its schema does, as an
 * address may be written in several; null when it writes each as its schema does. An API that
 * redirects there has each answer under one URL. A parameter that was left out stays so, whatever its default.
 */
export function canonicalUrl(
  request: {
    readonly url: URL;
    readonly path: string;
    readonly params: Values;
    readonly query: Values;
  },
  schemas: {
    readonly params: z.ZodType<Values>;
    readonly query: z.ZodType<Values>;
  },
): string | null {
  const { url, path } = request;
  const params = z.encode(schemas.params, request.params) as Values;
  const query = z.encode(schemas.query, request.query) as Values;
  const pathname = path.replace(/\{(\w+)\}/g, (_, name: string) =>
    String(params[name]),
  );
  const { search, searchParams } = new URL(url);
  const changed = Object.entries(query).filter(
    (each): each is [string, string] =>
      searchParams.has(each[0]) &&
      typeof each[1] === 'string' &&
      each[1] !== searchParams.get(each[0]),
  );
  for (const [name, value] of changed) searchParams.set(name, value);
  if (changed.length > 0) return `${pathname}?${searchParams.toString()}`;
  return pathname === decodeURIComponent(url.pathname)
    ? null
    : `${pathname}${search}`;
}
