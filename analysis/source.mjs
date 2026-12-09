import { dirname, join, matchesGlob } from 'node:path/posix';
import ts from 'typescript';

export { ts };

/** Files as they were parsed, by path; the text tells whether one is still what it was. */
const parsed = new Map();

/** A TypeScript file as its syntax tree: the one being checked, or another by its path. */
export async function sourceOf(ctx, path = ctx.path) {
  const text = await ctx.read(path);
  const known = parsed.get(path);
  if (known?.text === text) return known;
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.ESNext, true);
  parsed.set(path, file);
  return file;
}

/** A node and everything in it. */
export function nodesIn(node) {
  const found = [node];
  for (const each of found)
    ts.forEachChild(each, (child) => void found.push(child));
  return found;
}

/** A node and everything in it that runs, leaving out what is TypeScript's alone. */
export function valueNodesIn(node) {
  const found = [];
  const visit = (each) => {
    if (
      ts.isTypeNode(each) ||
      ts.isTypeAliasDeclaration(each) ||
      ts.isInterfaceDeclaration(each)
    )
      return;
    found.push(each);
    ts.forEachChild(each, visit);
  };
  visit(node);
  return found;
}

/** Reports what is wrong at a node of the file being checked. */
export function report(ctx, node, code, message) {
  const file = node.getSourceFile();
  const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
  ctx.emit({ path: file.fileName, code, message, line: line + 1 });
}

/**
 * What a file takes of other files and packages, however it is written: `import`, `export ... from`, and
 * `import('...')` as a value or as a type.
 *
 * - `from`: the text it is taken from
 * - `path`: the file of the project that is, undefined for a package
 * - `typeOnly`: whether types alone are taken
 * - `names`: what is taken, `*` for all of it
 */
export const importsOf = (file) =>
  nodesIn(file)
    .map((node) => ({ node, ...takenBy(node) }))
    .filter(({ from }) => from !== undefined)
    .map((taken) => ({ ...taken, path: pathOf(taken.from, file.fileName) }));

/** An `import()` of what is no text: of a file nobody can name. */
const WORKED_OUT = './a path worked out';

/** A file is imported by the name it has once it is built, `.js` for `.ts`. */
const built = (file) => file.replace(/\.js$/, '.ts');

function pathOf(from, importer) {
  if (from.startsWith('#src/')) return built(join(from.slice(1)));
  if (from.startsWith('.')) return built(join(dirname(importer), from));
  return undefined;
}

function takenBy(node) {
  if (ts.isImportDeclaration(node)) {
    const { importClause: clause, moduleSpecifier } = node;
    const named = elementsOf(clause?.namedBindings);
    const typesAlone = !clause?.name && named?.every((each) => each.isTypeOnly);
    return {
      from: moduleSpecifier.text,
      typeOnly: clause !== undefined && (clause.isTypeOnly || !!typesAlone),
      names: clause ? (named?.map(nameIn) ?? ['*']) : [],
    };
  }
  if (ts.isExportDeclaration(node) && node.moduleSpecifier)
    return {
      from: node.moduleSpecifier.text,
      typeOnly: node.isTypeOnly,
      names: elementsOf(node.exportClause)?.map(nameIn) ?? ['*'],
    };
  if (ts.isImportTypeNode(node))
    return { from: node.argument.literal.text, typeOnly: true, names: ['*'] };
  if (
    ts.isCallExpression(node) &&
    node.expression.kind === ts.SyntaxKind.ImportKeyword
  ) {
    const [from] = node.arguments;
    const said = from && ts.isStringLiteralLike(from);
    const taken = { typeOnly: false, names: ['*'] };
    return { ...taken, from: said ? from.text : WORKED_OUT };
  }
  return {};
}

/** The names in the braces of an import or an export, undefined where it has none. */
const elementsOf = (named) =>
  named && (ts.isNamedImports(named) || ts.isNamedExports(named))
    ? [...named.elements]
    : undefined;
const nameIn = (element) => (element.propertyName ?? element.name).text;

/**
 * What a file exports: each name, whether it is a value or a type alone, its declaration, and what a
 * constant is set to. What it gives on of another file has no declaration here.
 */
export function exportsOf(file) {
  const exported = file.statements.flatMap((statement) => {
    if (ts.isExportDeclaration(statement)) return givenOn(file, statement);
    if (ts.isExportAssignment(statement))
      return [{ name: 'default', value: true, node: statement }];
    if (!isExported(statement)) return [];
    return declaredBy(statement);
  });
  // A function's overloads are one export.
  return exported.filter(
    ({ name }, place) =>
      exported.findIndex((each) => each.name === name) === place,
  );
}

const isExported = (statement) =>
  ts.canHaveModifiers(statement) &&
  (ts.getModifiers(statement) ?? []).some(
    ({ kind }) => kind === ts.SyntaxKind.ExportKeyword,
  );

function declaredBy(statement) {
  if (ts.isVariableStatement(statement))
    return statement.declarationList.declarations.map((node) => ({
      name: node.name.getText(),
      value: true,
      node,
      init: node.initializer,
    }));
  const value =
    !ts.isTypeAliasDeclaration(statement) &&
    !ts.isInterfaceDeclaration(statement);
  return statement.name
    ? [{ name: statement.name.text, value, node: statement }]
    : [];
}

function givenOn(file, statement) {
  const named = elementsOf(statement.exportClause);
  if (!named) return [{ name: '*', value: true, node: statement }];
  return named.map((element) => {
    const own = statement.moduleSpecifier
      ? undefined
      : file.statements
          .flatMap(declaredBy)
          .find(({ name }) => name === nameIn(element));
    const value = !statement.isTypeOnly && !element.isTypeOnly;
    return { node: element, value, ...own, name: element.name.text };
  });
}

/** An expression without what TypeScript alone has of it. */
export function bare(node) {
  while (
    ts.isSatisfiesExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isParenthesizedExpression(node)
  )
    node = node.expression;
  return node;
}

/** The method a node calls and what it is called on, or the function it calls, and what either is given. */
export function calledIn(node) {
  if (!ts.isCallExpression(node)) return {};
  const { arguments: given, expression } = node;
  return ts.isPropertyAccessExpression(expression)
    ? { on: expression.expression, method: expression.name.text, given }
    : { by: expression.getText(), given };
}

/**
 * What a name is set to: by the file itself, or by the file it is imported from or given on from, where that
 * is under `within`.
 */
export async function setIn(ctx, file, name, within) {
  for (const statement of file.statements) {
    if (ts.isVariableStatement(statement))
      for (const each of statement.declarationList.declarations)
        if (each.name.getText() === name) return each.initializer;
    const named = ts.isImportDeclaration(statement)
      ? elementsOf(statement.importClause?.namedBindings)
      : ts.isExportDeclaration(statement) && statement.moduleSpecifier
        ? elementsOf(statement.exportClause)
        : undefined;
    const taken = named?.find((each) => each.name.text === name);
    if (!taken) continue;
    const path = pathOf(statement.moduleSpecifier.text, file.fileName);
    if (!path?.startsWith(within)) return undefined;
    return setIn(ctx, await sourceOf(ctx, path), nameIn(taken), within);
  }
  return undefined;
}

/** Whether a file is one of those named, each by its path or a glob. */
export const isFileOf = (path, named) =>
  named.some((each) => each === path || matchesGlob(path, each));

/** Whether an import is of a package of those named: `hono` is all of it, `@hono` all of that scope, `node` all of Node. */
export const isPackageOf = (from, named) =>
  named.some(
    (each) =>
      from === each ||
      from.startsWith(`${each}/`) ||
      (each === 'node' && from.startsWith('node:')),
  );
