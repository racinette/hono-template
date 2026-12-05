/** A folder in brackets is served after its neighbours, so a path is not taken for a parameter of the one before it. */
const last = (folder: string): string => folder.replaceAll('[', '~');

/** An endpoint's name in the table, from its folders. */
const nameOf = (folder: string): string =>
  folder
    .replace(/^api\//, '')
    .replace(/\W+(\w|$)/g, (_, letter: string) => letter.toUpperCase());

/**
 * The module of the route table, every endpoint by its path and its method, from the folders of src/routes/
 * that hold one: the last is the method, and the others are the path, `[name]` a parameter.
 */
export function routeTable(folders: readonly string[]): string {
  const sorted = folders.toSorted((one, other) =>
    last(one) < last(other) ? -1 : 1,
  );
  const paths = Map.groupBy(sorted, (folder) =>
    folder.replace(/\/?[^/]*$/, '').replace(/\[(\w+)\]/g, '{$1}'),
  );
  const methods = (under: readonly string[]): string =>
    under
      .map((folder) => `${folder.replace(/^.*\//, '')}: ${nameOf(folder)},`)
      .join('\n');
  return `import type { Routes } from '#src/lib/http/types.js';
${sorted.map((folder) => `import { route as ${nameOf(folder)} } from '#src/routes/${folder}/route.js';`).join('\n')}

export const routes = {
${[...paths].map(([path, under]) => `'/${path}': {\n${methods(under)}\n},`).join('\n')}
} satisfies Routes;
`;
}
