#!/usr/bin/env bash
# Rebuilds src/modules/reduce/engine/. Needs Rust with wasm32-unknown-unknown,
# clang, llvm-ar and wasm-bindgen-cli 0.2.130. Linux or WSL.
set -eu
cd "$(dirname "$0")"
export CC_wasm32_unknown_unknown=clang CXX_wasm32_unknown_unknown=clang++ AR_wasm32_unknown_unknown=llvm-ar
# The same names that Molde's own web/build.sh gives to C functions without libc.
export CFLAGS_wasm32_unknown_unknown="-Dfloorf=__builtin_floorf -Dlog2f=__builtin_log2f -Dfrexpf=__builtin_frexpf -Dldexpf=__builtin_ldexpf -Dceilf=__builtin_ceilf -Dcosf=__builtin_cosf"
cargo build --locked --release --target wasm32-unknown-unknown
wasm-bindgen --target web --no-typescript --out-dir ../../src/modules/reduce/engine --out-name molde target/wasm32-unknown-unknown/release/retrovisor_molde.wasm
