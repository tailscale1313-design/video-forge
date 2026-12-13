# VideoForge

VideoForge is a custom, work-focused Android video creator/editor starter built around a high-contrast Field Console interface. The current build is configured for Android 8 and newer devices with `minSdkVersion: 24`, `armeabi-v7a`, and `arm64-v8a` support.

## What is working in this build

The Workspace can start a blank project, queue a typed brief, queue a dictated brief using the Android keyboard microphone, import video/audio/image media through the device picker, and keep the selected project active for later editing. The timeline is represented as an editable project surface with video, audio, and text lanes plus trim, split, duplicate, and overlay controls ready for the native editing engine to grow into.

The Text Lab has an Insert field, an output page, rewrite and fix/clean operations, deterministic Base64/URL/JSON/ROT13 encode/decode utilities, output format choices for TXT/Markdown/JSON/SRT, copy-to-clipboard, a selectable filename, and Android sharing/web download for generated files. Rewrite and fix use the managed LLM endpoint when configured and fall back to a local cleanup operation when it is not available.

The app deliberately does not claim to break unknown encryption. A future key-based decryption module needs the algorithm, key handling, and file format to be specified.

## Development

```bash
pnpm dev
pnpm check
pnpm lint
pnpm test
```

The Expo web preview runs on port 8081 and the API on port 3000. The managed project is already initialized and bound to the current task.

## Native APK packaging

The repository now includes `eas.json` with a `preview` profile that explicitly produces an installable APK. From a computer with Node.js and internet access:

```bash
pnpm install
npx eas-cli login
npx eas-cli init
npx eas-cli build --platform android --profile preview
```

When EAS asks about Android credentials, allow it to generate and manage a keystore unless you already have a company keystore. The build command uploads the project to EAS, builds it on a hosted Android runner, and prints a build-details URL when complete. Open that URL on the Android 8 phone, download the `.apk`, allow installation from that source if Android asks, and install it. The same APK can also be installed with `adb install path/to/app.apk` when USB debugging is enabled.

The `preview` profile uses internal distribution plus `android.buildType: "apk"`; this is the important difference from the default production build, which normally produces an AAB for Google Play. The production profile is intentionally left as the store-oriented default.

If you want to build on your own machine instead of EAS servers, install Android Studio with the Android SDK and NDK, authenticate with EAS, then run:

```bash
eas build --platform android --profile preview --local
```

Local EAS builds require the Android SDK/NDK and a working Java/Gradle environment. This sandbox does not have that native toolchain, so the hosted EAS command is the recommended path here.

For AI rewrite/fix features, make sure the built app receives the deployed API base URL through the Expo/EAS environment used by `app.config.ts` (`EXPO_PUBLIC_API_BASE_URL`). Native Android has no browser origin to derive this URL from. If it is omitted, the deterministic Text Lab operations still work and rewrite/fix use the local fallback instead of attempting an invalid relative request.
