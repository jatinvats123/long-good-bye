# The Long Goodbye

One meeting. Twelve versions of you. Just try to say goodbye.

Leaving a meeting normally takes one click. Here the host acknowledges the request, eleven copies checkpoint their goodbyes, someone leaves their lunch mic on, and a goodbye wave becomes a raised hand. After you finally leave, the phone copy turns up and a weekly retro is offered.

**Run locally**

Node.js 24+ is required.

```sh
npm ci
npm run assets
npm run dev
```

Open [localhost:3001](http://localhost:3001). Both the Express app and actual Inngest Dev Server run. The [local dashboard](http://localhost:8288) shows real executions.

A normal playthrough targets about two minutes. Fast-forward sends an event that wakes current pacing waits and shortens future waits. It preserves executed checkpoints. “Watch it play itself” runs an Inngest autoplay worker that sends the same inputs as a player. The browser never schedules a copy's actions.

If Cloud handoffs have already consumed a minute, the speaking workers use shorter turns to keep the meeting moving. Player input windows stay available.

**Controls and scenes**

- Camera wave, shake the cursor, press W or Space, or use Wave goodbye.
- Press H during the first exit countdown to raise your hand. Otherwise the director deliberately misreads the earlier wave once.
- In mic hunt, move between tiles and listen for clearer noise. A visual waveform works with audio off. Tab through mic buttons and press M to mute the focused copy, or click its button.
- Lower your hand, press Space, or click I have nothing to add during the spotlight.
- Every scene works with camera off. No microphone permission is required.
- Sound is opt-in. Audio filtering follows cursor proximity. The server decides whether a mic was actually muted and when quiet is accepted.

Camera-off mode currently uses a labeled stock portrait. Your own filmed performances, fish opening, palm-held door and BYE recording are not included in this iteration.

**Live evidence and sabotage**

Each copy shows the primitives it demonstrates, its server-issued action and a real run ID linking to Inngest. The side panel shows the speaking queue, batched chat and latest operation. The detailed drawer retains all twelve categories and the real trace.

Cloud dashboard links require access to the project's Inngest account. The in-app trace remains visible to the person playing without dashboard access.

Bad connection sends Wi-Fi probe jobs through an actual throttle. Echo sends a burst into an actual debouncer. Crash a copy checkpoints, fails a step and retries it while preserving the original wave. Join twice sends a duplicate device that throws NonRetriableError in its own run.

An intentional duplicate failure and optional crash errors in the scheduler are expected demonstration incidents.

**All twelve primitives**

| Primitive | Implementation |
|---|---|
| Durable steps | Each copy checkpoints unmute, wave, bye and leave. SQLite side effects are idempotent. |
| Fail fast | The frozen duplicate device is permanently rejected without affecting the expected eleven replies. |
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

An executing server-side speaking step occupies concurrency capacity. The visual state is written by that run. Browser timers are only transport polling, video sampling and presentation interpolation. No CSS animation or frontend timeout advances a tile.

The reply and repair functions share one keyed lane per copy. Speaking uses a separate meeting key with three slots, so priority compares requests from the same meeting. A readiness barrier releases an actual burst of speaking events; the urgent request enters after a real speaker starts. This makes the queue visible even over a slower Cloud connection. Inngest still chooses the queued work's execution order.

The SDK checkpoints in groups of two with a one-second maximum interval. Application writes and emitted coordination events have stable idempotency keys so a retry preserves the existing wave and exit.

**Artifacts and endings**

The ending retains “This meeting could have been an event.” It then offers a local photo strip, text minutes, and a floating-time .ics event on Mondays at 09:00. Calendar import is up to the user. No invitations or social posts are sent.

The photo strip captures four actual gameplay moments. Still frames are stored in this tab's sessionStorage to survive refresh. Restart clears them, and closing the tab releases session storage. Video loops stay in memory. No camera frame, photo or audio recording is sent to the server or to the AI provider.

If a frame was not captured before refresh, the image honestly marks it unavailable. The app does not recreate past moments from a current webcam frame.

The phone cameo is a server-issued post-exit action and never restarts the meeting.

Public counters count active visitor sessions with a 90-second heartbeat window. Escapes are deduplicated by meeting. “Today” uses UTC. All counter writes pass through a batched worker.

**AI notetaker**

Configure GEMINI_API_KEY in the ignored .env file for Gemini. The default model is gemini-3.5-flash-lite, configurable with GEMINI_MODEL. The provider receives only numeric and text gameplay facts. It never receives video, photos, or actual call contents. OPENAI_API_KEY and NOTETAKER_MODEL are an optional alternative.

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
node --env-file=.env scripts/cloud-check.js
node --env-file=.env scripts/cloud-check.js --normal
```

API and browser checks require the dev app running. Cloud check requires the Cloud worker running. Windows browser tests use installed Edge. Set BROWSER_CHANNEL for another installed channel or use Playwright Chromium on other platforms.

The API test checks concurrency, copy checkpoints, retry recovery, no-wave timeout, actual scheduler cancellation, deferred outcome attribution, calendar contents and normal duration. Browser tests cover live UI, sabotage, W/H, keyboard mic hunt, refresh, downloads, phone cameo, mobile autoplay and no media uploads. Camera tests use synthetic video. Real-person hand calibration still needs a manual check.

Screenshots and verification data are in ignored test-results. Current observed results are in VERIFICATION.md.

**Public deployment**

The app still needs a public host for hackathon submission. Use a long-running Node or Docker host with persistent storage and one instance, because SQLite is the shared application state.

Build with npm ci, npm run assets and npm run build. For an HTTP-served deployment, start npm start and sync the public HTTPS /api/inngest URL in Inngest Cloud. For a Connect deployment, start npm run cloud, set CLOUD_PORT to the host's assigned port, and CLOUD_DATA_DIR to persistent storage. The included Dockerfile defaults to the HTTP-served configuration.

Camera permission requires HTTPS or localhost. Running npm run cloud locally verifies Cloud orchestration without making this computer's app publicly accessible.

**References and media**

[Inngest deferred scoring](https://www.inngest.com/docs/agent-evals/deferred-scoring), [experiments](https://www.inngest.com/docs/agent-evals/experiments), [Connect](https://www.inngest.com/docs/durable-execution/deploying-functions/connect), [Google text generation](https://ai.google.dev/api/generate-content).

The temporary portrait comes from [Unsplash](https://images.unsplash.com/photo-1506794778202-cad84cf45f1d), under the [Unsplash license](https://unsplash.com/license). It is a stock stand-in. Fonts use Google Fonts with system fallbacks. MediaPipe assets are served locally.

Built for [Inngest × CodeTV's 12 Days of Weird Workflows](https://www.inngest.com/12-days-of-workflows#build-a-thon).
