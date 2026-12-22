# The game show UI

The meeting is staged as a 1970s television game show. You stand at a podium
in front of a wall of twelve light-bulb boxes; the boxes are your eleven copies
plus Sam. One big red buzzer is always the next thing to press. Everything the
stage does is still driven by real published run state. The picture never
advances a meeting by itself.

## How it is built

- `src/show/` is an original Three.js set: characters, podium, box wall, neon
  rainbow, curtains, bulbs, 3D lettering, Sam's television and the buzzer. There
  are no downloaded models. `scripts/avatar-build.js` bundles it to
  `public/vendor/show.js`; run it again after any change in `src/show/`.
- `src/theatre.js` turns meeting state into poses, light and camera moves.
  `src/wall.js` puts the real HTML names, run links and mute buttons on the boxes.
- `src/buzzer.js` is an ordinary HTML button with an ordinary label. Its picture
  is a 3D render at four press depths.
- `src/avatar.js` renders the same characters as still portraits for the face
  picker, the photo strip and small previews.
- `src/show.css` is the only stylesheet. Shrikhand and Kanit are self-hosted
  under the Open Font License (see `public/fonts/`). Icons are from Phosphor (MIT).
- Sam's television shows a sponsor card for the contest, then an agenda that
  grows from 3 to 12 to 47 items while paper piles up on his desk. Every change
  is one durable workflow step (`SAM_TV` in `shared.js`, painted by `src/sam.js`).
- With a camera or a drawing you become a television set on the podium. If the
  camera is unplugged mid-meeting, your avatar takes over.
- The set lowers its own frame rate, shadows and sharpness on slower machines.
  Without WebGL 2 the same game is shown with flat pictures (`avatar-fallback.js`).
- Reduced-motion settings stop camera moves, waving and flicker.

## Validation, 22 December 2026

Run against a separate copy of the app with its own ports and database.

- 13 of 13 unit tests, the production build, and a load of the built `dist/`
  folder with no missing files.
- `browser-check.js`: whole private game, W/H keys, keyboard mic hunt, autoplay,
  downloads, refresh, phone layout, no video upload.
- `rooms-browser-check.js`: two browsers in one room, shared wave prompt, one
  hand cancelling both exits, reconnect, second tab rejected.
- `camera-check.js` and `media-check.js`: local hand model, eleven different
  copies, held Wi-Fi frames, camera and microphone release, no uploads. Edge's
  synthetic camera sometimes dies by itself with no app code running. Both
  scripts retry only in that case, and check that the app recovered.
- Every screen was looked at on 1440x810 and 390x844, and the private game also
  at 1366x650: avatar, drawing, webcam, no 3D, reduced motion, early exit, no wave and
  expired meetings.
- `api-check.js`: concurrency, retries, no-wave timeout, cancellation, artifacts.
- Speed on Intel UHD graphics at 1440x810: 50 to 60 pictures a second in play
  with an avatar, about 10 to 30 with a webcam because hand and face tracking
  share the processor.
  Leave works 0.1 s after opening; the full set appears after about 4 s the
  first time and 1.3 s later on. A closed curtain covers that wait.

Still needs a person: waving at a real webcam, and listening to the sounds.
