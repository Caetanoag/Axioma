FROM oven/bun:1.4.3-debian AS build

WORKDIR /build
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY dev/build.ts dev/build.ts
COPY src/public/ src/public/
COPY public/ public/
RUN bun run build

FROM oven/bun:1.4.3-debian AS dependencies

WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    texlive-latex-base \
    texlive-latex-recommended \
    texlive-latex-extra \
    texlive-fonts-recommended \
    texlive-lang-portuguese \
    latexmk \
    perl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system app \
    && useradd --system --gid app --create-home --home-dir /home/app app

LABEL org.opencontainers.image.title="Axioma"
LABEL org.opencontainers.image.source="https://github.com/Caetanoag/LaTeX-Editor"

WORKDIR /app
ENV HOME=/home/app

COPY --from=build /usr/local/bin/bun /usr/local/bin/bun
COPY --from=dependencies /app/node_modules/ node_modules/
COPY --from=build /build/public/ public/
COPY src/server/ src/server/
COPY db/schema.sql db/schema.sql
COPY docker/ docker/

USER app

EXPOSE 3000
CMD ["bun", "run", "src/server/server.ts"]
