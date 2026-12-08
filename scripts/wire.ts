/**
 * What a client imports of the API: the schemas of the endpoints and of src/shared/schemas/, and what they
 * import, built as they are for the server but for this. Where a file has a `.wire.ts` beside it, that is
 * built in its place, as what the server reads of the JSON a client has as it is; and every `#src/` import is
 * made relative, as `#src/` leads to the server's `dist/`. So what is written stands alone, without the
 * database, without Node, and without the rest of the API.
 */
import {
  existsSync,
  globSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { isBuiltin } from 'node:module';
import path from 'node:path';
import ts from 'typescript';

/** What a client imports: each endpoint's schemas, and the shared ones. */
const ENTRIES = ['src/routes/**/schema.ts', 'src/shared/schemas/*.ts'];
/** Where what they import may be: what is of the server elsewhere has its `.wire.ts`, or is not reached. */
const WITHIN = ['src/routes/', 'src/shared/schemas/', 'src/lib/http/'];

const posix = (file: string): string => file.split(path.sep).join('/');
const WIRE = /\.wire\.ts$/;
/** The file a `.wire.ts` stands for, and whose place it takes. */
const standsFor = (file: string): string => file.replace(WIRE, '.ts');

/** Each import of a file: the text it is taken from, and where that text is. */
function importsIn(
  file: ts.SourceFile,
): { from: string; start: number; end: number }[] {
  const found: { from: string; start: number; end: number }[] = [];
  const visit = (node: ts.Node): void => {
    const specifier =
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier
        ? node.moduleSpecifier
        : ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)
          ? node.argument.literal
          : ts.isCallExpression(node) &&
              node.expression.kind === ts.SyntaxKind.ImportKeyword
            ? node.arguments[0]
            : undefined;
    if (specifier && ts.isStringLiteralLike(specifier))
      found.push({
        from: specifier.text,
        start: specifier.getStart(file) + 1,
        end: specifier.getEnd() - 1,
      });
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** The files a client is given, each as it is staged: its path under src/, and its text. */
function closureOf(root: string): Map<string, string> {
  const entries = ENTRIES.flatMap((pattern) => globSync(pattern, { cwd: root }))
    .map(posix)
    .filter((file) => !WIRE.test(file))
    .toSorted();
  const staged = new Map<string, string>();
  const reachedBy = new Map<string, string>();
  const chainTo = (file: string): string => {
    const chain = [file];
    for (let at = reachedBy.get(file); at !== undefined; at = reachedBy.get(at))
      chain.unshift(at);
    return chain.join(' → ');
  };
  const queue = [...entries];
  const seen = new Set<string>();
  for (const file of queue) {
    if (seen.has(file)) continue;
    seen.add(file);
    const wire = file.replace(/\.ts$/, '.wire.ts');
    const read = existsSync(path.join(root, wire)) ? wire : file;
    if (!WITHIN.some((folder) => file.startsWith(folder)))
      throw new Error(
        `${chainTo(file)}: ${file} is the server's, and a client has no use of it. Give what imports it a .wire.ts that does not.`,
      );
    const text = readFileSync(path.join(root, read), 'utf8');
    const source = ts.createSourceFile(
      read,
      text,
      ts.ScriptTarget.ESNext,
      true,
    );
    let written = text;
    for (const { from, start, end } of importsIn(source).toReversed()) {
      if (!from.startsWith('#src/') && !from.startsWith('.')) {
        if (isBuiltin(from))
          throw new Error(
            `${chainTo(file)}: ${read} imports ${from}, which a browser has not. Give it a .wire.ts that does not.`,
          );
        continue;
      }
      const target = standsFor(
        posix(
          from.startsWith('#src/')
            ? path.posix.join('src', from.slice('#src/'.length))
            : path.posix.join(path.posix.dirname(file), from),
        ).replace(/\.js$/, '.ts'),
      );
      const relative = path.posix
        .relative(path.posix.dirname(file), target)
        .replace(/\.ts$/, '.js');
      written = `${written.slice(0, start)}${relative.startsWith('.') ? relative : `./${relative}`}${written.slice(end)}`;
      if (!reachedBy.has(target) && !seen.has(target))
        reachedBy.set(target, file);
      queue.push(target);
    }
    staged.set(file.slice('src/'.length), written);
  }
  return staged;
}

/** The compiler's options: those of tsconfig.json, for a browser and to be imported, with declarations. */
function optionsOf(
  root: string,
  rootDir: string,
  outDir: string,
): ts.CompilerOptions {
  const file = path.join(root, 'tsconfig.json');
  const { config } = ts.readConfigFile(file, (name) =>
    ts.sys.readFile(name),
  ) as {
    config: unknown;
  };
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, root);
  const compiled: ts.CompilerOptions = {
    ...options,
    noEmit: false,
    rootDir,
    outDir,
    declaration: true,
    sourceMap: false,
    declarationMap: false,
    lib: ['lib.esnext.d.ts', 'lib.dom.d.ts'],
    types: [],
  };
  // Every import is relative once staged.
  delete compiled.paths;
  return compiled;
}

/**
 * Writes what a client imports to `out`, under the root of a project, and gives back the files written,
 * each by its path there. It fails, and writes nothing, where a schema reaches what is the server's.
 */
export function wire(root: string, out = 'dist/wire'): string[] {
  const outDir = path.resolve(root, out);
  // Under the project, so that the packages are found as they are for the server.
  const stagedDir = `${outDir}.staged`;
  const files = closureOf(root);
  rmSync(outDir, { recursive: true, force: true });
  rmSync(stagedDir, { recursive: true, force: true });
  try {
    const names = [...files].map(([file, text]) => {
      const name = path.join(stagedDir, file);
      mkdirSync(path.dirname(name), { recursive: true });
      writeFileSync(name, text);
      return name;
    });
    const program = ts.createProgram(names, optionsOf(root, stagedDir, outDir));
    const emitted = program.emit();
    const diagnostics = [
      ...ts.getPreEmitDiagnostics(program),
      ...emitted.diagnostics,
    ];
    if (diagnostics.length > 0) {
      rmSync(outDir, { recursive: true, force: true });
      const host: ts.FormatDiagnosticsHost = {
        getCanonicalFileName: (name) => name,
        getCurrentDirectory: () => stagedDir,
        getNewLine: () => '\n',
      };
      throw new Error(
        `What a client imports does not compile, with each .wire.ts in its place:\n${ts.formatDiagnostics(diagnostics, host)}`,
      );
    }
  } finally {
    rmSync(stagedDir, { recursive: true, force: true });
  }
  return globSync('**/*', { cwd: outDir, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      posix(path.relative(outDir, path.join(entry.parentPath, entry.name))),
    )
    .toSorted();
}
