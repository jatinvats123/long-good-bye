# UI redesign

The opening uses oversized type, cream/coral/lime colors, an original animated
exit illustration and an immediately available Leave button. Meeting controls
stay below a quiet dark call surface; the existing workflow trace and soundboard
are inside **Behind the goodbye**. Decorative CSS animations respect reduced
motion and do not advance the meeting.

Avatar styling is inspired by Kevin Al-Rizal / ThreeDee's
[3D Video Call reference](https://dribbble.com/shots/15976654-3D-Video-Call-Landing-Page-Design).
`src/avatar-scene.js` contains original Three.js meshes: a sculpted face, raised
nose, cheeks and jaw, coiled curls, swept hair, aviator glasses and hats. A
perspective camera, studio environment, physical materials and shadow-casting
lights produce real depth. The renderer and environment are bundled locally;
no third-party avatar assets or network services are used at runtime.
`src/avatar.js` caches all 27 combinations as canvases, using one offscreen
WebGL 2 context. Meeting tiles continue compositing those cached canvases.
Browsers without WebGL use the previous illustration in `avatar-fallback.js`.
The three numeric avatar choices, drawing strokes and wave paths retain their
existing formats. Players' drawings are painted directly as before.

## Validation

- All 13 unit tests, production build, syntax checks and `git diff --check` passed.
- Browser checks rendered all 27 distinct avatar combinations, completed the
  three-click picker, and inspected desktop and 390px mobile layouts without
  page errors or horizontal overflow.
- The 3D refinement was checked with the actual WebGL backend, not its fallback.
  All 27 combinations rendered once, 200 subsequent draws caused no additional
  GPU renders, and only one shared geometry remained allocated after cleanup.
  With WebGL disabled, drawing still worked without initializing a GPU context;
  avatar fallback rendered, and the player's drawing was preserved.
- The 3D picker passed in the running app on desktop and mobile. Fresh public
  admission also passed; the current room was already complete, so that check
  verifies its shared end screen rather than assuming every visitor sees a lobby.
  The local app and persisted Dev Server were restarted with their saved state.
- Existing private browser flow passed: W/H, keyboard mic hunt, autoplay,
  downloads, refresh-preserved photo strip and mobile completion.
- Existing two-browser check passed: same default public room, shared wave
  prompt, hand cancellation in both browsers, reconnect and duplicate-tab rejection.
- Existing media check passed: 11 distinct video copies, held Wi-Fi pixels until
  a new frame token, drawing variations, local microphone recording and camera
  track release, with zero media uploads.
- Against the baseline taken before this redesign, all 11 protected server,
  shared configuration, media-engine and realtime files remain unchanged.
  `src/portrait.js` intentionally changed for the avatar rendering and picker.

The earlier UI workflow checks used an isolated app on port 23001 and an ephemeral
Inngest Dev Server on port 22888, after stale jobs in the existing persisted
Dev Server caused timeouts. Existing application data and scheduler history
were preserved. Screenshots and test artifacts are ignored in `test-results/`.
