export const description =
  'the database and its roles, made when its container first starts';
export const guidance = `
Three roles: the one the migrations run as, which owns the database, and the two the API connects as, of which
one may write rows and the other only reads. A database elsewhere needs the same three.
`;
