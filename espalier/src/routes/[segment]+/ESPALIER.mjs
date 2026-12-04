export const abstract = true;
export const description = 'an endpoint';
export const referenceImplementation = 'src/routes/api/films/[film]/';
export const guidance = `
A folder that holds an endpoint holds these three files and no other. One that holds none is a step on
the way, and an endpoint may have others below it. An endpoint never imports another, its own steps
included: what two need is in \`src/shared/\`.

Every endpoint is declared, with a line that says what it is for, so the API's URLs are read in one
place and none appears without being announced.
`;
