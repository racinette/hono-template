# The API, as an image: `npm run image`. The first stage builds src/ into dist/, and the second has dist/, the
# packages it runs with and no other. A deployment sets ENVIRONMENT, to the file of configs/ it runs by, and
# where its services are, as src/envs/ says them:
#
#     docker run --env ENVIRONMENT=production --env DATABASE_URL=... <image>
#
# It traces what it does where OTEL_EXPORTER_OTLP_ENDPOINT names a collector. Its metrics are at /metrics, on
# the port configs/ says, which is another than the API's. The database has its schema already: what runs the
# migrations is the tool of the project's choice, and no part of this image.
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
COPY --from=build /api/dist ./dist
USER node
EXPOSE 8797
ENTRYPOINT ["node", "--enable-source-maps", "--import", "./dist/bin/shared/tracing.js"]
CMD ["dist/bin/serve.js"]
