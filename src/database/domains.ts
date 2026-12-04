/**
 * The database's domains as TypeScript types, each its own brand over the value `pg` returns, so that
 * one cannot be given where another belongs. Each is exported under the domain's name in Pascal case,
 * which the generated types import, beside the function that makes one and checks what the column will.
 */
declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

/** A name as a URL has it: lower case, with dashes, and a hundred characters at most. */
export type Slug = Brand<string, 'slug'>;
export const slug = (text: string): Slug => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(text) || text.length > 100)
    throw new RangeError(`${text} is outside the slug domain.`);
  return text as Slug;
};
