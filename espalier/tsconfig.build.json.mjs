export const description = 'what `npm run build` makes of src/';
export const guidance = `
\`npm run build\` writes \`dist/\`, the JavaScript of \`src/\` file for file, which is what the image runs,
and its declarations (\`.d.ts\`) too where another package imports from \`dist/\`.
It is \`tsconfig.json\` with nothing changed but that: every other setting is said there, once, so what is
built is what was checked. Development and the tests run \`src/\` itself, by \`tsx\`.
`;

const OWN = [
  'noEmit',
  'rootDir',
  'outDir',
  'sourceMap',
  'declaration',
  'declarationMap',
];

export async function lint({ read, emit }) {
  const {
    extends: base,
    compilerOptions = {},
    include,
  } = JSON.parse(await read());
  if (base !== './tsconfig.json')
    emit({
      code: 'build-settings',
      message:
        'It extends ./tsconfig.json, so what is built is what was checked.',
    });
  for (const name of Object.keys(compilerOptions))
    if (!OWN.includes(name))
      emit({
        code: 'build-settings',
        message: `${name} is a setting of tsconfig.json, where the types are checked by it too; here are only ${OWN.join(', ')}.`,
      });
  if (
    compilerOptions.rootDir !== 'src' ||
    compilerOptions.outDir !== 'dist' ||
    JSON.stringify(include) !== '["src"]'
  )
    emit({
      code: 'build-of',
      message:
        'It builds src/ into dist/, and nothing else: rootDir "src", outDir "dist", include ["src"].',
    });
}
