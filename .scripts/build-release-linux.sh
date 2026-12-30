#!/usr/bin/env bash
# Local Linux release build for pot-desktop (mirrors .github/actions/build-for-linux).
#
#   ./ .scripts/build-release-linux.sh            # x86_64, deb + rpm + AppImage
#
# Prereqs (already satisfied on this machine):
#   apt: libgtk-3-dev libwebkit2gtk-4.0-dev libayatana-appindicator3-dev
#        librsvg2-dev patchelf libxdo-dev libxcb1 libxrandr2 libdbus-1-dev
#   Node 21 via fnm (see ~/.bashrc), Rust 1.83.0 via rustup in ~/.cargo
#
# Signing key: ~/.tauri/pot.key (+ ~/.tauri/pot.key.pub embedded in tauri.conf.json),
# password in ~/.tauri/pot.key.password (mode 600). Keep all three out of git.

set -euo pipefail

TARGET="${1:-x86_64-unknown-linux-gnu}"
KEY_DIR="${HOME}/.tauri"
# Locked wl-clipboard-rs 0.8.1 fails to compile on Rust >= ~1.9x (never-type inference change).
export RUSTUP_TOOLCHAIN="${RUSTUP_TOOLCHAIN:-1.83.0}"

cd "$(dirname "$0")/.."

export PATH="${HOME}/.local/share/fnm:${HOME}/.cargo/bin:${PATH}"
if command -v fnm >/dev/null 2>&1; then
    eval "$(fnm env --shell bash)"
    fnm use --silent-if-unchanged 21 2>/dev/null || fnm use 21
fi

if [[ ! -f "${KEY_DIR}/pot.key" || ! -f "${KEY_DIR}/pot.key.password" ]]; then
    echo "error: missing signing key in ${KEY_DIR}" >&2
    exit 1
fi

export TAURI_PRIVATE_KEY="$(cat "${KEY_DIR}/pot.key")"
export TAURI_KEY_PASSWORD="$(cat "${KEY_DIR}/pot.key.password")"

# CI applies this so libgit2/openssl links statically.
grep -q 'openssl={version' src-tauri/Cargo.toml ||
    sed -i 's/#openssl/openssl={version="0.10",features=["vendored"]}/g' src-tauri/Cargo.toml

pnpm install --frozen-lockfile
pnpm tauri build --target "${TARGET}"

echo
echo "Artifacts under src-tauri/target/${TARGET}/release/bundle/"
