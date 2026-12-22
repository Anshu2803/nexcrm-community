FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html *.jsx *.css vite.config.mjs build-mcp.mjs ./
COPY agent ./agent
COPY public ./public
COPY ui ./ui
COPY lib ./lib
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY --from=build /app/dist ./dist
COPY team.mjs protection.mjs recovery.mjs server.mjs storage.mjs ollama.mjs backup.mjs ./
COPY lib ./lib
COPY agent ./agent
USER node
ENV NEX_DATA_DIR=/data NEX_BIND=0.0.0.0 PORT=4313
EXPOSE 4313
CMD ["node","server.mjs"]
