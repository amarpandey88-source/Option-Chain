FROM node:22-bookworm-slim AS build

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m venv /opt/ocp-venv
ENV PATH="/opt/ocp-venv/bin:${PATH}"
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1
ENV NEXT_TELEMETRY_DISABLED=1
# Prisma generate reads the datasource env even during dependency installation.
ENV DATABASE_URL=file:./db/custom.db

WORKDIR /app

COPY package.json package-lock.json ./
# Prisma postinstall needs its schema before npm ci runs.
COPY prisma ./prisma
RUN npm ci

COPY . .
RUN python -m pip install --no-cache-dir -r python/requirements.txt
RUN npm run build

FROM node:22-bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY --from=build /app/.next/standalone ./
COPY --from=build /app/python ./python
COPY --from=build /app/CHANGELOG.md ./CHANGELOG.md
COPY --from=build /app/package.json ./package.json
# Keep Prisma client artifacts and the Linux query engine available in standalone runtime.
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=build /opt/ocp-venv /opt/ocp-venv

ENV PATH="/opt/ocp-venv/bin:${PATH}"
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1

EXPOSE 3000

CMD ["node", "server.js"]
