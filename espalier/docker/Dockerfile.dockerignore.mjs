export const description = 'what is sent to the build of the image';
export const guidance = `
Nothing but what the image is made of: it begins with \`*\`, which leaves everything out, and lets in each
folder the \`Dockerfile\` copies. So no file of \`envs/\`, with a machine's addresses and passwords, can be in an image.
`;

export async function lint({ read, emit }) {
  const [first] = (await read())
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.startsWith('#'));
  if (first !== '*')
    emit({
      code: 'image-context',
      message:
        'It leaves everything out first, with `*`, and then lets in what the image is made of: `!src`.',
    });
}
