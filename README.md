# The Long Goodbye

[![A game show stage: you behind a big red Leave meeting button, with eleven copies of you on televisions](public/link-picture.jpg)](https://the-long-goodbye.onrender.com)

One meeting. Twelve versions of you. Just try to say goodbye.

**Play it live: [the-long-goodbye.onrender.com](https://the-long-goodbye.onrender.com)**

Leaving a meeting normally takes one click. Here the host acknowledges the request, eleven copies checkpoint their goodbyes, someone leaves their lunch mic on, and a goodbye wave becomes a raised hand. After you finally leave, the phone copy turns up and a weekly retro is offered.

**Run locally**

Node.js 24+ is required.

```sh
npm ci
npm run assets
npm run dev
```

Open [localhost:3001](http://localhost:3001). Both the Express app and actual Inngest Dev Server run. The [local dashboard](http://localhost:8288) shows real executions.

The default URL finds you a public lobby, titled “Standup HH:00 UTC”, with room for twelve. People who open it together leave together. If a goodbye is already running, or somebody is still reading an ending, you get the room next door. Share `/room/your-code` for a friend room. **Private meeting**, or `/?private=1`, keeps the original solo flow. No display-name or chat text input is available.

## Personal moments and shared rooms

- Right after Leave, the game asks for your camera: “Twelve televisions want your face.” Saying no, having no camera, or a camera that does not answer all lead to the drawing instead. A device without a camera, or a browser that blocked it before, is never asked. The camera switches off when you have left; the ending shows reruns.
- The hand and face models run in a Web Worker (`src/eyes-worker.js`), so looking for your wave does not hold up the picture. No video leaves the device.
- Camera capture uses a rolling 20-second, 8 fps, 320 × 200 buffer in memory from the host scene. FaceLandmarker scores half-blinks and jaw opening for the awkward still; mouth, looking-away, idle and motion scores select other moments. Insufficient camera movement cannot manufacture new performances. A missing face model falls back to actual motion frames and says so.
- `shared.js` defines copy media behavior; `src/camera.js` renders local moments. Frozen holds the selected still, muted stays silent, enthusiast runs the wave at 2×, phone crops sideways, and the old laptop follows the original by four seconds. Wi-Fi accepts only Inngest frame tokens; its 1-second throttle uses the scheduler’s supported granularity. Echo’s debouncer releases a one-second local clip repeated three times.
- Camera off: draw with mouse or touch for five seconds, or choose face, hair and accessory in three clicks. Copies transform that drawing and replay the coordinate-only wave. Real photo-strip frames stay in browser session storage; recordings stay in memory. Closing the tab releases them.
- Ten copies say goodbye in a real recorded human voice, one after another, with their words on their own television. Leave or Wave unlocks sound, and a mute toggle is always visible.
- Optional **Record my bye** requests microphone access for at most three seconds and replaces those lines with your own bye. Web Audio then applies each copy’s delay, playback rate and detune, and long goodbyes layer quiet loops under “Your exit is important to us.” A voice file that cannot load stays silent, with its words still on screen.
- Room admission is throttled by room. Visitors get server-generated kind names. A tab nobody looks at gives up its place, so nobody waits for its wave, and takes it back when you return. One Leave checkpoints the roster and fans out one run per person, waits for individual debounced waves, invokes unmute, releases a priority speaking queue with three slots per room, and writes fixed “Bye!” messages in real batches.
- Any participant’s H key or camera hand cancels the shared durable exit attempt and opens their named spotlight. Whole-room minutes use an invoked notetaker and Agent Evals experiment; a download from anyone scores that original round. Local development measures the outcome without pretending to submit a Cloud score.
- Every change is saved and published in one durable step, with `inngest.realtime.publish`. A retry finds the saved change and repeats only the message, which browsers recognise by its revision. The plain JS frontend bundles `subscribe` from `inngest/realtime`. An authorized endpoint issues a scoped key and API base URL. The browser subscribes before obtaining its initial/reconnect snapshot and applies ordered revisions. If the live connection cannot be opened, or goes silent in the middle of a goodbye, the page asks for a snapshot every few seconds instead.
- An open tab costs almost nothing. Being present is a timestamp in SQLite, not a run; one sleeping run per room wakes up every few minutes to clear the seats of people who are gone.
- At most 200 tiles render, including local copies. Extra people appear as “+N more trying to leave”. Numeric drawing/wave schemas, payload limits, per-person action limits and admission limits reject media and free text. A second tab is rejected by a real `NonRetriableError` admission run. Every goodbye also sends your frozen laptop to the door, so you see that happen without opening one.
- Pull the plug on the server in the middle of a goodbye and start it again: the goodbye carries on where it was, because every step before that is saved. If the server stays away longer than every retry, the next sign-in of an open tab notices a goodbye that has been silent for 90 seconds, and lets its people go with an apology.
- When you have left, you have left: the ending stays on your screen while the room is reused, and an empty goodbye is cancelled when the next visitor arrives.
- Ghosts are saved only after explicit end-screen opt-in: drawing, kind name and wave coordinates, for 24 hours. A lone visitor sees labeled recent ghosts; a second real visitor replaces them.

## Voices and pictures

Sam is an original 3D character. His television is painted in the browser by `src/sam.js`: a sponsor card for the contest, then an agenda whose total grows from 3 to 12 to 47. Each beat is its own durable step in `host-acknowledges-exit`, from `SAM_TV` in `shared.js`.

The voices were recorded by a human for this project and live in [public/voices](public/voices/README.md). No synthetic or stock voices are used. Inngest decides when each copy may say goodbye; `src/voices.js` only makes them take turns, so one joke ends before the next begins, and keeps the old laptop’s line for the very end. `src/voice-clips.js` holds how open the mouth is 25 times a second, measured from each file, so the 3D mouths move with the sound.

## Feature verification

```sh
npm test
npm run build
node scripts/plain-link-check.js
node scripts/rooms-browser-check.js
node scripts/load-rooms.js
node scripts/media-check.js
node scripts/browser-check.js
node scripts/api-check.js
node scripts/restart-check.js
```

The browser/load checks require the actual app and Inngest Dev Server. The restart check runs its own, because it kills the server in the middle of three goodbyes; stop `npm run dev` first. `CLIENTS` defaults to 100 and `TEST_BASE` defaults to localhost:3001 for the room load script. `INNGEST_EPHEMERAL=1 npm run dev` uses fresh scheduler state for isolated tests. See [FEATURE-VERIFICATION.md](FEATURE-VERIFICATION.md).

SQLite continues to support one application instance with a persistent volume. The 100-client room test runs on that configuration. Before adding a second server instance, migrate **both** room and solo state, idempotency records, admission credentials and action limits to a shared hosted transactional store; do not deploy separate SQLite copies. No hosted-store credentials were supplied and no additional server instance is required for this tested load.

The current SDK subscription interface was checked against the [v4 subscription reference](https://www.inngest.com/docs/reference/typescript/realtime/subscribing) and the installed 4.28.1 SDK. Throttle granularity follows the [current throttle documentation](https://www.inngest.com/docs/durable-execution/flow-control/throttling).

A normal playthrough targets about two minutes. Fast-forward sends an event that wakes current pacing waits and shortens future waits. It preserves executed checkpoints. “Watch it play itself” runs an Inngest autoplay worker that sends the same inputs as a player. The browser never schedules a copy's actions.

If Cloud handoffs have already consumed a minute, the speaking workers use shorter turns to keep the meeting moving. Player input windows stay available.

**Controls and scenes**

- Camera wave, shake the cursor, press W or Space, or use Wave goodbye.
- Press H during the first exit countdown to raise your hand. Otherwise the director deliberately misreads the earlier wave once.
- In mic hunt, move between tiles and listen for clearer noise. A visual waveform works with audio off. Tab through mic buttons and press M to mute the focused copy, or click its button.
- Lower your hand, press Space, or click I have nothing to add during the spotlight.
- Every scene works with camera off. No microphone permission is required.
- Sound is opt-in. Audio filtering follows cursor proximity. The server decides whether a mic was actually muted and when quiet is accepted.

Camera-off mode uses your five-second drawing or a three-click avatar. No stock player image is included. The eleven copies reuse only your own local media.

**Live evidence and sabotage**

Twelve bulbs in the top bar light up as each Inngest feature really runs, and one short card explains them one at a time in plain words. At the end the twelve televisions show what every feature did in that game, counted from the trace; a dark one says how to light it. The drawer keeps the speaking queue, batched chat, latest operation, real run links and all twelve categories and the real trace.

Cloud dashboard links require access to the project's Inngest account. The in-app trace remains visible to the person playing without dashboard access.

Bad connection sends Wi-Fi probe jobs through an actual throttle. Echo sends a burst into an actual debouncer. Crash a copy checkpoints, fails a step and retries it while preserving the original wave. Join twice sends a duplicate device that throws NonRetriableError in its own run.

An intentional duplicate failure and optional crash errors in the scheduler are expected demonstration incidents.

**All twelve primitives**

| Primitive | Implementation |
|---|---|
| Durable steps | Each copy checkpoints unmute, wave, bye and leave. SQLite side effects are idempotent. |
| Fail fast | The frozen duplicate device, or a real second tab, is permanently rejected without affecting anybody else’s goodbye. |
| Invoke | Each copy invokes find-unmute-button. The notetaker is also independently invoked. |
| Wait for event | Host acknowledgement, settled wave, speaking result and player response wait on real events. No wave produces the last-person-left ending. |
| Sleep and cancel | The first exit child sleeps durably. A hand-raised event cancels only that attempt. The next exit commits once. |
| Concurrency keys | One execution lane per copy and at most three executing speaking steps per meeting. |
| Throttling | Hotel Wi-Fi probe runs start at a bounded rate. |
| Debounce | Frantic waves, echo requests and the post-mute quiet period are real debounced functions. |
| Fan-out | A farewell sends eleven independent goodbye events. |
| Priority | Boss and urgent copy get positive priority in the actual speaking function's queue. An executing speaker continues. |
| Batching | Reply acknowledgements, chat bursts and live public counters use separate batchEvents functions. |
| Agent Evals | group.experiment runs one Corporate or Brutally Honest notetaker. A deferred function waits for a real minutes/photo download input and scores the original experiment run. |

An executing server-side speaking step occupies concurrency capacity. The visual state is written by that run. Browser timers handle media sampling, presentation interpolation, presence heartbeats and reconnect backoff. Room and private state arrive through Inngest Realtime, with a snapshot on connection or recovery. No CSS animation or frontend timeout advances a tile.

The reply and repair functions share one keyed lane per copy. Speaking uses a separate meeting key with three slots, so priority compares requests from the same meeting. A readiness barrier releases an actual burst of speaking events; the urgent request enters after a real speaker starts. This makes the queue visible even over a slower Cloud connection. Inngest still chooses the queued work's execution order.

The SDK checkpoints in groups of two with a one-second maximum interval. Application writes and emitted coordination events have stable idempotency keys so a retry preserves the existing wave and exit.

**Artifacts and endings**

The ending retains “This meeting could have been an event.” It then offers a local photo strip, text minutes, and a floating-time .ics event on Mondays at 09:00. Calendar import is up to the user. No invitations or social posts are sent.

The photo strip captures four actual gameplay moments. Still frames are stored in this tab's sessionStorage to survive refresh. Restart clears them, and closing the tab releases session storage. Video loops stay in memory. No camera frame, photo or audio recording is sent to the server or to the AI provider.

If a frame was not captured before refresh, the image honestly marks it unavailable. The app does not recreate past moments from a current webcam frame.

The phone cameo is a server-issued post-exit action and never restarts the meeting.

Public counters count active visitor sessions with a 90-second heartbeat window. Escapes are deduplicated by meeting. “Today” uses UTC. Arrivals and escapes pass through a batched worker; staying is only a timestamp.

**AI notetaker**

Configure GEMINI_API_KEY in the ignored .env file for Gemini. The default model is gemini-3.1-flash-lite, configurable with GEMINI_MODEL. If a model is busy, the next one writes the minutes. The provider receives only numeric and text gameplay facts. It never receives video, photos, or actual call contents. OPENAI_API_KEY and NOTETAKER_MODEL are an optional alternative.

Without a configured or successful provider, the app explicitly labels scripted fallback minutes. Fallback text is never presented as AI output.

**Inngest Cloud**

Set INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY for the same Production environment in .env. To run an outbound Cloud connection from this machine:

```sh
npm run build
npm run cloud
```

Open [localhost:3002](http://localhost:3002). It is a locally served frontend backed by real Inngest Cloud runs through Connect. Cloud data is isolated in data/cloud. The local Dev Server can remain on 3001. CLOUD_PORT and CLOUD_DATA_DIR override these defaults.

The Cloud worker automatically syncs functions. The scorer uses defer() from the original run and passes the experiment reference. It waits for a download event, reconciles an early download recorded before the listener was armed, and submits downloaded-minutes-or-photo to the original run. A no-download outcome is measured after a 15-minute window.

The recorded outcome means the browser triggered a user-requested artifact download. A website cannot confirm that a person later opened the downloaded file. No download is performed by autoplay.

Local development measures and stores the same outcome but does not pretend to write Cloud scores. The UI distinguishes local measurement from a successful Cloud submission.

INNGEST_API_KEY is optional for the Cloud verification script, with Runs Read access restricted to the chosen environment. It is not a substitute for Event and Signing keys. All keys belong only in .env or the hosting platform's secret store.

**Verification**

```sh
npm test
npm run build
node scripts/api-check.js --normal
node scripts/browser-check.js
node scripts/camera-check.js
node scripts/media-check.js
node scripts/rooms-browser-check.js
node scripts/plain-link-check.js
node --env-file=.env scripts/cloud-check.js
node --env-file=.env scripts/cloud-check.js --normal
```

API and browser checks require the dev app running. Cloud check requires the Cloud worker running. Windows browser tests use installed Edge. Set BROWSER_CHANNEL for another installed channel or use Playwright Chromium on other platforms.

The API test checks concurrency, copy checkpoints, retry recovery, no-wave timeout, actual scheduler cancellation, deferred outcome attribution, calendar contents and normal duration. Browser tests cover live UI, sabotage, W/H, keyboard mic hunt, refresh, downloads, phone cameo, mobile autoplay and no media uploads. No check opens a real camera: `scripts/painted-camera.js` paints this game's own 3D character on a canvas and hands it to the page as a webcam. The real hand model has to recognise its wave, its raised hand and its lowered hand. A real person's hand still needs a manual check.

Screenshots and verification data are in ignored test-results. Current observed results are in VERIFICATION.md.

**Public deployment**

`render.yaml` sets the app up on [Render](https://render.com/docs/infrastructure-as-code): one always-on instance, a 1 GB disk for SQLite, and an outbound Connect worker, so there is no URL to sync by hand. In Render choose New, then Blueprint, pick this repository, and enter INNGEST_EVENT_KEY, INNGEST_SIGNING_KEY and GEMINI_API_KEY when asked. Do not run `npm run cloud` on another machine with the same keys while it is live: Inngest would share one game between two databases.

Any other long-running Node or Docker host works too. Give it persistent storage and one instance, because SQLite is the shared application state.

Build with npm ci, npm run assets and npm run build. For an HTTP-served deployment, start npm start and sync the public HTTPS /api/inngest URL in Inngest Cloud. For a Connect deployment, start npm run cloud, set CLOUD_PORT to the host's assigned port, and CLOUD_DATA_DIR to persistent storage. The included Dockerfile defaults to the HTTP-served configuration.

Camera permission requires HTTPS or localhost. Running npm run cloud locally verifies Cloud orchestration without making this computer's app publicly accessible.

**References and media**

[Inngest deferred scoring](https://www.inngest.com/docs/agent-evals/deferred-scoring), [experiments](https://www.inngest.com/docs/agent-evals/experiments), [Connect](https://www.inngest.com/docs/durable-execution/deploying-functions/connect), [Google text generation](https://ai.google.dev/api/generate-content).

The 3D set and characters in src/show are original Three.js work. Shrikhand and Kanit are self-hosted under the Open Font License, and icons are from Phosphor (MIT). MediaPipe assets are served locally.

Built for [Inngest × CodeTV's 12 Days of Weird Workflows](https://www.inngest.com/12-days-of-workflows#build-a-thon).
