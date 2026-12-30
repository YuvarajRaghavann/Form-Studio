FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY tsconfig.json ./
COPY src ./src
COPY tests ./tests
COPY scripts ./scripts
COPY public ./public
RUN npm run verify:sdk && npm run build && npm prune --omit=dev
ENV HOST=0.0.0.0
ENV PORT=3000
ENV LIVE_ENABLED=false
EXPOSE 3000
USER node
CMD ["node","dist/src/server.js"]
