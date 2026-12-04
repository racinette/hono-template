export const description =
  'the database and its roles, made when its container first starts';
export const guidance = `
Two roles: the one the migrations run as, which owns the database, and the one the API connects as, which
only reads.
`;
