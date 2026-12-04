export const abstract = true;
export const description = 'an endpoint: a method of a path';
export const referenceImplementation = 'src/routes/api/films/[film]/GET/';
export const guidance = `
A method's folder holds these three files and no other, and the folders above it are its path. An endpoint
never imports another, the other methods of its path included: what two need is in \`src/shared/\`.

Every endpoint is declared, with a line that says what it is for, so the API's URLs are read in one
place and none appears without being announced.
`;
