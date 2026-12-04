export const description =
  'the snapshot every read is in, and the transaction every write is in';
export const guidance = `
\`src/shared/methods/\` alone calls them, so no endpoint is outside of one. A write is in a transaction of
Postgres's default, read committed, where what an insert or an update gives back says what it met.
`;
