# tinyasr-demo

An unofficial demo of [TinyASR](https://huggingface.co/TelegramMessenger/TinyASR), Telegram's small
speech recognition models. Pick the languages you speak, let the browser download their models once,
then transcribe your microphone or any audio or video file. Everything runs in the browser: audio
never leaves the device.

- 74 languages, about 30 to 40 MB per model. Related languages often share one.
- Auto-detects which of your languages is spoken, or stays with the one you choose.
- Custom words: names and rare words the recognizer should favor.
- Click a word to play from there. Copy the text, or save it as text or subtitles.

## How it works

- The recognizer is TinyASR's own Rust engine, in the
  [WebAssembly builds](apps/web/src/engine/wasm) it publishes. It runs in a worker, with threads where
  the browser allows them.
- Models come straight from Hugging Face, at a pinned revision, and are kept in the browser's Cache
  Storage. The server never sees or hosts them.
- `apps/server` is a small Rust (Axum) server with the web app built into its binary. It sends the
  cross-origin isolation headers WebAssembly threads need.

## Development

Needs Rust stable and bun.

    cd apps/web && bun install && bun dev                          # http://localhost:5173
    cd apps/web && bun run build && cd ../server && cargo run      # http://localhost:3000

Checks:

    cd apps/web && bun run lint && bun run build && bun test
    cd apps/server && cargo fmt --check && cargo clippy --all-targets && cargo test

## Links

- [Models on Hugging Face](https://huggingface.co/TelegramMessenger/TinyASR)
- [TinyASR source code](https://github.com/dkaraush/tinyasr)
- [Official web demo](https://dkaraush.github.io/tinyasr/web/)
