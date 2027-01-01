# Stage 1: Install dependencies & build Next.js production bundle
FROM node:24-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run typecheck && npm run build

# Stage 2: Minimal production runtime with Z3 Theorem Prover installed for live SMT-LIB2 verification
FROM node:24-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN apt-get update && apt-get install -y --no-install-recommends z3 ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && z3 --version

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/contracts ./contracts
COPY --from=builder /app/next.config.ts ./next.config.ts

RUN mkdir -p /app/.kassa1d-data && chown -R node:node /app/.kassa1d-data
USER node

EXPOSE 3000
CMD ["npm", "run", "start"]
