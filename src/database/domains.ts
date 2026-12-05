/** What makes a value of each of the database's domains, which checks what the column will. */
import type { Slug } from './types.js';

export const slug = (text: string): Slug => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(text) || text.length > 100)
    throw new RangeError(`${text} is outside the slug domain.`);
  return text as Slug;
};
