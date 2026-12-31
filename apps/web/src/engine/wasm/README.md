TinyASR's own WebAssembly builds, unmodified, from
[dkaraush/tinyasr](https://github.com/dkaraush/tinyasr) at `c2e03f26442ab2e4b9e14c3919a85eede2f86d84`
(`web/*.wasm`, built there by `web/build.sh`). Apache-2.0, see `LICENSE`.

To update, copy the files from a newer commit, change the commit above, and check that `Exports` in
`../wasm.ts` still matches `include/tinyasr.h` and `include/tinylid.h`.
