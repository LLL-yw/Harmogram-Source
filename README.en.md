# Harmogram

Harmogram is an independently developed Telegram client for HarmonyOS NEXT. Its ArkTS and ArkUI interface talks to TDLib through a C++ N-API bridge. An offline demo uses synthetic conversations so you can explore chat, media, and folders without a Telegram account.

This is a public source snapshot. The original repository, release packages, and CI workflow are not included.

## Core checks

With Node.js 24 or later, run `npm ci` and `npm test`. Other useful commands include `npm run demo`, `npm run check`, and `npm run typecheck`. These test the TypeScript core, not all live-account or physical-device flows.

## HarmonyOS build

Open the project in DevEco Studio with the HarmonyOS SDK, native toolchain, and OHPM. Start with the `emulator` target for the offline demo. Live-account builds require a compatible `libtdjson.so` and your own Telegram API ID and hash. For a physical device, use your own signing configuration.

Harmogram is not affiliated with Telegram. No license has been selected for Harmogram itself; third-party components retain their own terms. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
