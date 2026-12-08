export const instanceOf = '[script@kebab].ts';
export const description = 'makes a project of the template, once';
export const guidance = `
\`npm run init -- --name my-project\` takes the example out, gives the project its name (unscoped or
\`@scope/name\`), and takes itself out. By default it also removes the example's goose migration rules and
local \`db:types\` generator so a project can take migrations and types from another package; pass
\`--keep-migrations\` to keep them. Pass \`--workspace\` when initializing inside an npm workspace of an
existing monorepo to drop standalone repo-root files and root the Docker image build at the repository root.
What is the example's is listed there and nowhere else, so a change to the example changes the list.
\`test/init/\` runs it.
`;
