# STEVE 3D STUDIO

An Android-first 3D modelling, texturing, lighting, animation, and rendering studio built with **React**, **TypeScript**, **Three.js (WebGL2)**, **Zustand**, **IndexedDB**, **modular CSS**, **PWA**, and **Capacitor** — inspired by Blender and designed from the ground up for touchscreens.

> **Status:** **Milestones 1–8 Complete** — Full 3D creation workflow implemented, TypeScript/lint clean, unit-tested, code-split production web bundle, offline PWA shell, and Capacitor Android project ready for APK packaging.

---

## Tech Stack

- **UI & State:** React 19, TypeScript, Zustand, Lucide React, modular dark CSS design tokens
- **3D Engine:** Three.js (`WebGL2`, `OrbitControls`, `TransformControls`, `GLTFLoader`, `GLTFExporter`, `OBJLoader`)
- **Storage:** IndexedDB native versioned project format (`schemaVersion: 4` with v1–v3 migration) + autosave
- **Build & Tooling:** Vite 8 (with vendor chunk splitting & lazy-loaded IO), `oxlint`
- **Mobile & Offline:** Web App Manifest + Service Worker (PWA), **Capacitor Android** (`com.steve3dstudio.app`)
- **100% Free & Open Source** — no paid APIs, subscriptions, authentication, or cloud services required.

---

## Project Architecture

```text
steve-3d-studio/
├── public/
│   ├── manifest.webmanifest # PWA install manifest (portrait & landscape, standalone)
│   ├── sw.js                # Offline-first service worker app-shell cache
│   ├── icon-192.png         # 192×192 Android maskable app icon
│   ├── icon-512.png         # 512×512 Android maskable app icon
│   └── favicon.svg          # Vector isometric cube favicon
├── capacitor.config.ts      # Capacitor Android config (appId: com.steve3dstudio.app)
├── android/                 # Native Capacitor Android Gradle project (hardwareAccelerated)
└── src/
    ├── engine/
    │   ├── Renderer.ts         # WebGL2 renderer, DPR clamp, ACES tone mapping, High/Low, heap RAM monitor
    │   ├── SceneManager.ts     # Shadow catcher, dual-layer grid, RGB axes, LightManager
    │   ├── CameraManager.ts    # Perspective/Orthographic toggle, OrbitControls touch, presets, pos/rot/FOV
    │   ├── ObjectManager.ts    # 8 primitives, parenting, EditableMesh sync, modifier stack, disposal
    │   ├── MaterialManager.ts  # Shared PBR MeshStandardMaterials, 1024px texture resize/loader
    │   ├── LightManager.ts     # Dynamic Point/Directional/Spot/Ambient lights, 5 presets, helpers
    │   ├── ModifierStack.ts    # Non-destructive Mirror, Catmull-Clark Subdiv, Bevel, Solidify, Array
    │   ├── AnimationSystem.ts  # Keyframe tracks, Linear/Ease/Step interpolation, playback loop
    │   ├── IOManager.ts        # Lazy-loaded GLB/glTF/OBJ importer, GLB/glTF exporter, image download
    │   ├── EditableMesh.ts     # Indexed polygon mesh (quads, UVs, extrude, inset, bevel, merge, delete)
    │   ├── EditModeManager.ts  # Wireframe/point/face overlay, touch element picking, pivot proxy
    │   ├── SelectionManager.ts # Raycast tap-picking, Blender-orange BoxHelper selection outline
    │   ├── TransformGizmo.ts   # TransformControls wrapper (move/rotate/scale, world/local, snap, mobile size)
    │   ├── HistoryManager.ts   # Bounded 60-entry undo/redo snapshot stack
    │   ├── Engine.ts           # Main facade, rAF loop, undo batching, final render, multi-touch tap guard
    │   └── index.ts
    ├── storage/
    │   └── projectDb.ts        # IndexedDB versioned project storage (schema v4 + v1–v3 migration)
    ├── store/
    │   └── useStudioStore.ts   # Zustand store (serializable scene mirror, zero Three objects in React state)
    ├── types/
    │   └── studio.ts           # Core TypeScript types, catalogs, project schema v4
    ├── components/
    │   ├── TopToolbar.tsx      # Brand, Project pill, Undo/Redo, Add, Render, Persp/Ortho, View, Panel
    │   ├── ToolRail.tsx        # Bottom dock (portrait phones) / left vertical rail (landscape & desktop)
    │   ├── ViewportOverlay.tsx # Object/Edit switcher, Vert/Edge/Face, FPS/tris/Geo/RAM pill, axis views
    │   ├── InspectorPanel.tsx  # 5-tab Inspector: Props, Objs (Tree), Mod, Mat (PBR), Scene (Lights/Cam)
    │   ├── ModifiersTab.tsx    # Non-destructive modifier stack controls
    │   ├── MaterialTab.tsx     # PBR material editor & image texture uploader
    │   ├── SceneTab.tsx        # Lighting presets, ambient/bg, dynamic lights, camera pos/rot/FOV
    │   ├── TimelineBar.tsx     # Collapsible timeline, transport, FPS, scrubber, keyframe diamonds
    │   ├── ProjectModal.tsx    # New/Save/Save As/Open/Delete + Import/Export (GLB/glTF/OBJ)
    │   ├── RenderModal.tsx     # Offline Final Image Render (resolutions, AO, shadows, transparent PNG)
    │   ├── AddPrimitiveMenu.tsx# Grid picker for all 8 mesh primitives
    │   ├── SettingsPopover.tsx # Display toggles, High/Low graphics, camera views, snap steps, hints
    │   ├── NumberField.tsx     # Precision numeric input + horizontal axis scrubbing + undo batching
    │   └── PrimitiveIcon.tsx   # Geometric SVG icons for all 8 primitives
    └── styles/
        └── studio.css          # Responsive mobile-first dark studio stylesheet
```

---

## Completed Milestones

- [x] **Milestone 1:** Working WebGL2 3D viewport, camera navigation, grid/axes, 8 primitives (Cube, UV Sphere, Icosphere, Cylinder, Cone, Plane, Torus, Circle), raycast tap selection, transform gizmo (Move/Rotate/Scale, World/Local, Snap), responsive portrait/landscape dark UI, High/Low graphics mode.
- [x] **Milestone 2:** Real parent/child object hierarchy with cycle prevention & safe deletion unparenting, 60-step Undo/Redo history stack, versioned IndexedDB project management (New, Open, Save, Save As, Delete, Autosave, restore on reload).
- [x] **Milestone 3:** Genuine indexed polygon `EditableMesh` (quad reconstruction + box-projected UVs), Object/Edit Modes, Vertex/Edge/Face touch picking, Multi-select toggle, Select All, **Extrude**, **Inset**, **Bevel**, **Merge Vertices**, and **Delete geometry**, zero-drift centroid pivot gizmo.
- [x] **Milestone 4:** Shared PBR `MeshStandardMaterial` library (Base Color, Metallic, Roughness, Opacity/Transparency, Emission, `1024px` auto-resized device texture upload, material assignment), dynamic Point/Directional/Spot/Ambient lights, **5 lighting presets** (`Studio`, `Dramatic`, `Daylight`, `Night`, `Clay`), and explicit Camera Position/Rotation/FOV controls.
- [x] **Milestone 5:** Non-destructive Modifier Stack (**Mirror**, Catmull-Clark **Subdivision Surface** L1–L2, global closed-manifold **Bevel**, **Solidify**, **Array**) with toggle, reorder, live sliders, and Apply-to-base-mesh baking.
- [x] **Milestone 6:** Collapsible Animation Timeline (Play/Pause, Jump Start/End, frame step, FPS `12/24/30/60`, Loop, End Frame, Keyframe insert/delete, Position/Rotation/Scale animation, `Linear`/`Ease In/Out`/`Step` interpolation, touch scrubber, keyframe diamonds).
- [x] **Milestone 7:** Lazy-loaded **GLB/glTF/OBJ Import** (auto-scaled, grounded on `y=0`, PBR recovered), **GLB/glTF Export**, and **Offline Final Image Render** modal (clearly distinguished from real-time preview; `HD 720p`, `Full HD 1080p`, `Square 1080`, `Portrait 1080`, `2K 1440p`, custom size, PNG transparent background, JPEG, Shadows, AO approximation, download).
- [x] **Milestone 8:** PWA manifest + generated `192×192` / `512×512` icons + offline-first Service Worker, GPU geometry & JS heap RAM monitoring in stats pill, Vite vendor/lazy chunk splitting, **Capacitor Android** project (`android/`) with hardware acceleration & GL ES 3.0 feature hint.

---

## Touch Gestures & Keyboard Shortcuts

| Action | Touchscreen | Keyboard / Mouse |
| :--- | :--- | :--- |
| Select object / element | 1-finger tap | Left-click |
| Orbit camera | 1-finger drag | Left-drag |
| Zoom & Pan | 2-finger pinch / drag | Scroll wheel / Right-drag |
| Transform object / selection | Drag gizmo axis/plane | Drag gizmo handle |
| Object ↔ Edit Mode | `Object` / `Edit` pill | `Tab` |
| Vertex / Edge / Face (Edit) | `Vert` / `Edge` / `Face` pills | `1` / `2` / `3` |
| Multi-select / Select All (Edit) | `Multi` / `All` pills | Hold `Shift` / `A` |
| Extrude / Inset / Bevel / Merge (Edit) | Tool dock / Inspector sliders | `E` / `I` / `B` / `M` |
| Select / Move / Rotate / Scale | Tool dock buttons | `Q` / `W` or `G` / `R` / `S` |
| Play / Pause animation | Timeline Play button | `Space` |
| Step frame backward / forward | `<` / `>` buttons | `Left Arrow` / `Right Arrow` |
| Insert keyframe | `Key` diamond button | `K` |
| Undo / Redo | Top bar Undo / Redo | `Ctrl/Cmd + Z` / `Ctrl/Cmd + Y` or `Shift + Z` |
| Save Project | Project menu → Save | `Ctrl/Cmd + S` |
| Focus / Clone / Delete | Tool dock / Inspector | `F` / `Shift + D` / `Delete` or `X` |
| Front / Right / Top / Persp↔Ortho | `Z` / `X` / `Y` / `Persp` | `1` / `3` / `7` / `5` |
| Scrub numeric field | Drag `X` / `Y` / `Z` chip | Drag chip (`Shift` for fine step) |

---

## Development & Packaging Commands

```bash
# Development
npm install
npm run dev          # Start Vite dev server
npm run lint         # Run oxlint (0 warnings, 0 errors)
npm run build        # Type-check & build optimized production dist/
npm run preview      # Preview production bundle (with PWA service worker)

# Android Capacitor Packaging
npm run cap:sync     # Build dist/ and sync assets into android/
npm run cap:apk      # Build dist/, sync, and compile debug APK via Gradle
npm run cap:release  # Build dist/, sync, and compile signed release APK via Gradle
```

### Android Release Polish & Signing
- **Custom Branding:** Vector adaptive launcher icons (`drawable-v24/ic_launcher_foreground.xml` with monochrome support), 15 density-specific PNG mipmap icons (`mdpi`–`xxxhdpi`), and 11 dark charcoal splash screens (portrait & landscape).
- **Dark Native Chrome:** Matching `#17181A` status bar, navigation bar, Android 12+ `Theme.SplashScreen`, and zero-flash dark `WebView` backdrop inside `MainActivity.java`.
- **Signing Configuration:** `android/app/build.gradle` reads release credentials from gitignored `android/keystore.properties` or environment variables:
  - `STEVE3D_KEYSTORE_PATH`
  - `STEVE3D_KEYSTORE_PASSWORD`
  - `STEVE3D_KEY_ALIAS`
  - `STEVE3D_KEY_PASSWORD`
- **Security:** `*.jks`, `*.keystore`, and `keystore.properties` are excluded in `.gitignore`.

### Android APK Outputs
```text
android/app/build/outputs/apk/debug/app-debug.apk
android/app/build/outputs/apk/release/app-release.apk
```
To install onto a connected Android phone via USB debugging:
```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

### Installing as a PWA on Android
1. Host `dist/` over HTTPS (or preview on `localhost`).
2. Open in Chrome on Android.
3. Tap **⋮ → Add to Home screen / Install app** to launch standalone in portrait or landscape.

---

## Verification Notes
- All core TypeScript modules (`ObjectManager`, `HistoryManager`, `EditableMesh`, `MaterialManager`, `LightManager`, `ModifierStack`, `AnimationSystem`, `IOManager` OBJ/glTF/GLB round-trip) are verified via automated Vite SSR unit tests.
- Production build emits clean vendor + lazy-loaded IO chunks with zero TypeScript errors and zero `oxlint` warnings.
- Interactive on-device touch testing (pinch/orbit ergonomics, WebGL2 context loss/recovery on real mid-range Android GPUs, and OS file-picker behavior inside Capacitor WebView) is recommended before publishing a release APK.
