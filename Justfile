default:
    @just --list

build:
    bun run build

pack-check:
    bun run pack-check

qa:
    bun run qa

packed-live: build
    ./scripts/check-packed-consumer.sh --live

# Runs the packed consumer against the oldest Node this package claims to support.
pack-check-engines: build
    NODE_BIN="$(nix build --no-link --print-out-paths nixpkgs#nodejs_22)/bin/node" \
        ./scripts/check-packed-consumer.sh

test:
    bun run test

test-unit:
    bun vp test run test/unit

test-contract:
    bun vp test run test/contract

test-live:
    bun vp test run test/live

test-live-sops:
    ./scripts/run-live-tests.sh

test-live-sops-update:
    ./scripts/run-live-tests.sh -u

test-watch:
    bun vp test

lint:
    bun vp lint

format:
    bun vp fmt . --write

format-check:
    bun vp fmt --check

check:
    bun run check
