# VideoForge delivery tasks

## Field Console shell and navigation
- Deliver a work-focused Android 8-compatible mobile interface with a high-contrast Field Console layout, clear status labels, direct controls, and navigation between Home, Text Lab, and Projects.
- Keep the app usable as a specific build rather than a generic off-the-shelf workflow, with a modular structure that can accommodate changing requirements.

## Video creator and editor workspace
- Provide a way to start from nothing with a blank project.
- Provide a text instruction entry point for building a video from a brief.
- Provide a voice instruction entry point for building a video from spoken instructions.
- Provide local media import for an existing video and show it as the active source.
- Provide an editable project model with timeline lanes and clip controls for trim, split, reorder, duplicate, delete, overlays, and audio/text tracks as the foundation for continued implementation.
- Allow the same generated or imported video project to remain the active project for later edit instructions.

## Text Lab transformations
- Provide an Insert field where the user can paste or type text, encoded text, or other supported input.
- Provide a choice to rewrite the source on a different output page while keeping the source visible.
- Provide a fix/clean operation for formatting and obvious text issues.
- Provide deterministic encode/decode operations for supported formats such as Base64, URL encoding, JSON formatting, and ROT13.
- Do not claim to break unknown encryption; show a clear explanation when a key or unsupported algorithm is required.
- Provide a choice of output file type and generate the transformed result as a file with a selectable filename.
- Provide an AI-backed rewrite/fix path with a local fallback when the managed model is unavailable.

## Reliability and Android compatibility
- Keep Android native configuration compatible with Android 8 by retaining `minSdkVersion: 24` and supporting `armeabi-v7a` and `arm64-v8a`.
- Preserve user work in the active session, show generated output before export, and keep deterministic transformations reversible with undo/redo.
- Validate the project with TypeScript diagnostics, lint, tests where available, and a running preview before delivery.
