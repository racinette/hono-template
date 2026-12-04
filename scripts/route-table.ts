/** A folder in brackets is served after its neighbours, so a path is not taken for a parameter of the one before it. */
const last = (folder: string): string => folder.replaceAll('[', '~');

/**
 * The module of the route table, every endpoint by its path, from the folders of src/routes/ that hold
 * one: a path is the folder's, `[name]` a parameter.
 */
export function routeTable(folders: readonly string[]): string {
  const endpoints = folders
    .toSorted((one, other) => (last(one) < last(other) ? -1 : 1))
    .map((folder) => ({
      folder,
      path: `/${folder.replace(/\[(\w+)\]/g, '{$1}')}`,
      name: folder
        .replace(/^api\//, '')
        .replace(/\W+(\w|$)/g, (_, letter: string) => letter.toUpperCase()),
    }));
  return `${endpoints.map(({ name, folder }) => `import { route as ${name} } from '#src/routes/${folder}/route.ts';`).join('\n')}

export const routes = {
${endpoints.map(({ name, path }) => `'${path}': ${name},`).join('\n')}
};
`;
}
