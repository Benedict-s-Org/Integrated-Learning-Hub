# syntax=docker/dockerfile:1
# Build context is the repository root (see voxel/docker-compose.yml).
# Needs voxel-server/ plus sibling shared/voxel for include_str! and build.rs.
# lc-voxel-server listens on VOXEL_BIND_ADDR (default 127.0.0.1).
# Compose sets VOXEL_BIND_ADDR=0.0.0.0 so Caddy can reach it.

FROM rust:1.100-bookworm AS builder

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        git \
        pkg-config \
        protobuf-compiler \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /src
COPY voxel-server/Cargo.toml voxel-server/Cargo.lock voxel-server/build.rs ./
COPY voxel-server/src ./src
COPY voxel-server/config ./config
COPY shared /shared

RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=/src/target,sharing=locked \
    mkdir -p /out \
    && cargo build --release --locked \
    && cp /src/target/release/lc-voxel-server /out/lc-voxel-server

FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        passwd \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --home-dir /var/lib/voxel --create-home voxel \
    && mkdir -p /data \
    && chown voxel:voxel /data

COPY --from=builder /out/lc-voxel-server /usr/local/bin/lc-voxel-server

USER voxel
WORKDIR /var/lib/voxel

ENV VOXEL_PORT=4000 \
    VOXEL_DATA_DIR=/data/worlds \
    VOXEL_BIND_ADDR=127.0.0.1

EXPOSE 4000

HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --retries=10 \
    CMD curl -fsS "http://127.0.0.1:${VOXEL_PORT:-4000}/health" || exit 1

ENTRYPOINT ["lc-voxel-server"]
