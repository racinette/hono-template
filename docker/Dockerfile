# The API and its migrations, as one image: `npm run image`. The first stage builds src/ into dist/, and the
# second has dist/, the packages it runs with and no other. A deployment sets ENVIRONMENT, to the file of
# configs/ it runs by, and where its services are, as src/envs/ says them. It runs the migrations first, as a
# user that may change the schema,
#
#     docker run --env ENVIRONMENT=production --env DATABASE_URL=... <image> dist/bin/migrate.js
#
# and then the API, as whichever user it is given:
#
#     docker run --env ENVIRONMENT=production --env DATABASE_URL=... <image>
#
# Either traces what it does where OTEL_EXPORTER_OTLP_ENDPOINT names a collector. The API's metrics are at
# /metrics, on the port configs/ says, which is another than the API's.
FROM node:24.23.0-alpine AS build
WORKDIR /api
COPY package.json package-lock.json tsconfig.json tsconfig.build.json ./
RUN npm ci --ignore-scripts
COPY src ./src
RUN npm run build

FROM node:24.23.0-alpine
ENV NODE_ENV=production
WORKDIR /api
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY configs ./configs
COPY migrations ./migrations
COPY --from=build /api/dist ./dist
USER node
EXPOSE 8797
ENTRYPOINT ["node", "--enable-source-maps", "--import", "./dist/bin/shared/tracing.js"]
CMD ["dist/bin/serve.js"]
