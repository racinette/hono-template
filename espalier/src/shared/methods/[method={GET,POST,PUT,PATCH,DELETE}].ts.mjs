import { requireOneExport } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'a method, by its name';
export const guidance = `
One export, named as the file is. The folder's name is the method's, and so is the function's: a \`POST\` in
another's folder does not compile.
`;

export async function lint(ctx) {
  requireOneExport(ctx, await sourceOf(ctx), ctx.captures.method);
}
