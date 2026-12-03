# VideoForge implementation plan

## Product scope
VideoForge is a work-focused Android 8-compatible video creator/editor with a modular foundation for changing requirements. The first build combines a dependable video workspace with a Text Lab that accepts pasted or dictated text, rewrites or repairs it, decodes supported encodings, and generates a selectable output file. It also preserves the requested instruction-driven video flow: create a blank project from text or voice, import an existing video, and continue editing a generated or imported project with later instructions.

## Implementation approach

- Use the initialized Expo/React Native mobile starter with `minSdkVersion: 24`, covering Android 8 and newer supported devices.
- Use a Field Console visual direction: high-contrast near-black/green surfaces, IBM Plex Sans-style hierarchy through system-safe weights, compact controls, strong status labels, and a lime action color for visibility during work sessions.
- Keep the first screen usable without login: the local Text Lab performs URL/Base64/JSON/ROT13 transformations and export preview on-device. Rewrite/fix can call a public server procedure backed by the managed LLM helper when configured, with a local fallback when unavailable.
- Use Expo Document Picker for importing video/audio/image assets and Expo FileSystem/Sharing for generated text files. Keep media editing controls represented as an editable project model in this first slice; native timeline rendering/export can be extended without replacing the instruction and project UI.
- Add a compact project model in client state with blank/imported/generated modes, timeline rows, autosave-like local state during the session, and undo/redo for text transformations.
- Add a tRPC `textLab.transform` procedure for instruction-based rewrite/fix operations. Do not route deterministic decode/encode operations through the LLM.

## Project structure

- `app/(tabs)/index.tsx`: field console home, video workspace, Text Lab, import/create actions, and project controls.
- `app/(tabs)/_layout.tsx`: tab navigation for Home, Text Lab, and Projects.
- `lib/text-lab.ts`: deterministic text operations, output formatting, and filename helpers.
- `server/routers.ts`: public text transformation procedure with safe input limits.
- `app.config.ts`: Android 8-compatible native configuration and sharing plugin.
- `plan.md` / `TODO.md`: scope and delivery state.

## Design

### Alternative directions
- Field Console (selected, probability 0.06): rugged, high-contrast professional controls for demanding work environments.
- Signal Deck (probability 0.07): dark technical post-production workspace with cyan signal accents.
- Paper Edit (probability 0.04): warm light editorial surface with restrained red markers for calm long sessions.

### Selected direction: Field Console
- **Design movement:** professional field equipment and broadcast control surfaces, simplified for a phone.
- **Core principles:** legible at a glance, status before decoration, direct manipulation, and reversible actions.
- **Color philosophy:** charcoal and deep green reduce glare; lime marks only the next safe action; amber/red are reserved for warnings and recording state.
- **Layout paradigm:** a command strip at the top, one dominant work surface, then stacked tool modules and a persistent bottom rail rather than centered cards.
- **Signature elements:** lime vertical status bars, monospaced timecode chips, and bracket-style section labels.
- **Interaction philosophy:** every action states what it will do; destructive actions are secondary; generated output remains visible before export.
- **Animation:** short 120–180ms opacity/translation transitions; no decorative motion; recording uses a restrained pulse.
- **Typography system:** system sans for readability, bold condensed-like weights for section labels, and monospace for timecodes/file metadata.
- **Brand essence:** a practical creator's console for turning instructions and raw media into work-ready output; direct, adaptable, dependable.
- **Brand voice:** concise and operational. Example: “Start with a brief. Leave with a cut.” and “Keep the source. Iterate the output.”
- **Wordmark & logo:** a lime playhead notch crossing a square frame, paired with the VideoForge wordmark.
- **Signature brand color:** electric lime `#D6FF3F`.

## Delivery boundary

The first slice should be a functioning, previewable mobile UI and backend path, not a claim that arbitrary encrypted material can be broken. Decode support is limited to formats that are identifiable and do not require a secret key; key-based decryption can be added later when the algorithm and key workflow are specified.
