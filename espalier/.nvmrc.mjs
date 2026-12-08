export const description = 'the Node everything runs on';
export const optional = true;
export const guidance = `
One exact version. A developer's Node is this one, \`nvm use\`, the workflow verifies on it and the image is
made of it, so what is checked is what runs. It is one \`engines\` of \`package.json\` allows.
`;

export async function lint({ read, emit }) {
  const said = (await read()).trim();
  if (!/^\d+\.\d+\.\d+$/.test(said))
    emit({
      code: 'node-version',
      message: `It says Node's exact version, 24.23.0, and nothing else; ${said || 'nothing'} is none.`,
    });
}
