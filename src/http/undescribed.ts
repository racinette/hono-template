import { z } from 'zod';
import type { JsonSchema } from './types.ts';

type Part = { readonly [name: string]: unknown };

const isPart = (value: unknown): value is Part =>
  typeof value === 'object' && value !== null;

/** Whether a reader is told what a part is: by itself, or by each of those it may be, null aside. */
function isDescribed(part: Part, root: Part): boolean {
  const { $ref, description } = part;
  if (typeof description === 'string' && description.trim() !== '') return true;
  if (typeof $ref === 'string') return isDescribed(named($ref, root), root);
  const choices = [part.anyOf, part.oneOf, part.allOf]
    .flatMap((each) => (Array.isArray(each) ? (each as Part[]) : []))
    .filter(({ type }) => type !== 'null');
  return choices.length > 0 && choices.every((each) => isDescribed(each, root));
}

/** What a reference names: the whole schema, or one of its definitions. */
function named(reference: string, root: Part): Part {
  let found: unknown = root;
  for (const step of reference.split('/').slice(1))
    found = isPart(found) ? found[step] : undefined;
  // Without its own reference, as one could name itself.
  return isPart(found) ? { ...found, $ref: undefined } : {};
}

/** What of a schema has values in it, and no schemas. */
const VALUES = ['const', 'default', 'enum', 'examples'];

/**
 * The places in a schema that have no description: the schema itself, each object in it, and each field of
 * those, as `200.orders[].total`.
 */
export function undescribed(schema: JsonSchema, name: string): string[] {
  const root = z.toJSONSchema(schema, { io: 'input' }) as Part;
  const found = new Set<string>();
  const look = (part: unknown, at: string, isField = false): void => {
    if (!isPart(part)) return;
    const { properties, ...others } = part;
    if ((isField || isPart(properties)) && !isDescribed(part, root))
      found.add(at);
    if (isPart(properties))
      for (const [field, each] of Object.entries(properties))
        look(each, `${at}.${field}`, true);
    for (const [key, each] of Object.entries(others))
      if (!VALUES.includes(key)) look(each, key === 'items' ? `${at}[]` : at);
  };
  look(root, name, true);
  return [...found];
}
