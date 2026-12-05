# The API and its migrations, as one image: `npm run image`. Node runs the TypeScript of src/ as it is, so
# nothing is built. A deployment sets ENVIRONMENT, to the file of configs/ it runs by, and where its services
# are, as src/envs/ says them. It runs the migrations first, as a user that may change the schema,
#
#     docker run --env ENVIRONMENT=production --env DATABASE_URL=... <image> node src/bin/migrate.ts
#
# and then the API, as whichever user it is given:
#
#     docker run --env ENVIRONMENT=production --env DATABASE_URL=... <image>
FROM node:24.23.0-alpine
ENV NODE_ENV=production
WORKDIR /api
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY configs ./configs
COPY migrations ./migrations
COPY src ./src
USER node
EXPOSE 8797
CMD ["node", "src/bin/serve.ts"]
