# The Long Goodbye

One meeting. Twelve versions of you. Just try to say goodbye.

Click **Leave meeting**, wave once, and watch eleven copies of yourself politely refuse to let the call end. Your goodbye becomes a raised hand, cancels the scheduled exit, and gives you the floor. Finally decline the floor and leave. This meeting could have been an event.

**Try locally**

Requires Node.js 24+. The app and real Inngest Dev Server start together.

```sh
npm ci
npm run assets
npm run dev
```

Open [localhost:3001](http://localhost:3001). The [Inngest console](http://localhost:8288) shows actual runs. Development data persists in .inngest and data. Keep one dev server running. Set PORT to change the app's port.

Camera access is optional. Click **Use my camera** before leaving for the full experience. Wave an open hand sideways when asked. You can also click **Wave goodbye** or press Space. During the spotlight, lower your hand or click **I have nothing to add**. Sound is opt-in. No microphone permission is requested.

Camera frames and the short wave loop stay in browser memory. They are discarded when the camera stops or the meeting ends. The server receives session actions and workflow metadata. The camera-off version currently uses a clearly labeled static stock portrait, transformations, captions and hand icons. Personal filmed performances are future artwork, not part of the current build.

**All twelve moving parts**

One connected workflow, implemented across seven functions in server/workflow.js. The main path reaches all twelve configured primitives. The optional feedback vote is required for an outcome score.

| Primitive | Implementation and evidence |
|---|---|
| Durable steps | Roster and final exit writes are idempotent in SQLite. |
| Fail fast | A scripted duplicate phone join throws NonRetriableError in its own worker. It is excluded from the expected eleven replies. |
| Invoke | The parent invokes an independent meeting-secretary function. |
| Wait for event | The parent waits for the settled wave, replies, decline and final exit. |
| Sleep and cancel | A real hand-raised event cancels the first sleeping exit child. The parent continues, and a new child handles the second exit. |
| Concurrency keys | Reply workers have one executing speaking slot per meeting. |
| Throttling | Reply starts are bounded to three per second, with a one-event burst. |
| Debounce | Wave events settle after one quiet second, capped at three seconds. |
| Fan-out | One goodbye sends eleven independent reply events and a duplicate-device test event. |
| Priority | The urgent “one quick thing” reply has a positive queue priority under contention. It never preempts an executing step. |
| Batching | A separate worker groups acknowledgements by meeting, at most four per batch with a two-second timeout. |
| Agent Evals | group.experiment chooses dry or awkward sign-off copy. An optional real yes/no vote is attributed to that variant. Dev stores feedback locally. Cloud submits the score against the original experiment run. |

The details drawer shows real application operations and run IDs. A recorded application trace is evidence of side effects. Use Inngest's console to inspect scheduler-level statuses such as the cancelled child and permanent failure. The copy experiment currently selects curated variants. No LLM key is required.

**Recovery and tests**

The details drawer has an optional switch to simulate hotel Wi-Fi failure on the next call. This injects one real retryable error. Other copies continue. The default game does not inject this delay.

```sh
npm test
npm run build
node scripts/browser-check.js
node scripts/api-check.js
node scripts/camera-check.js
```

The browser checks need the app and scheduler running. They use installed Microsoft Edge on Windows. Set BROWSER_CHANNEL to select another installed channel, or use bundled Playwright Chromium on other systems. Install that browser with npx playwright install chromium if needed.

Screenshots and run state go to ignored test-results. Browser coverage includes the complete camera-off flow, refresh during spotlight, one final exit, twelve operation categories, actual feedback and mobile overflow. Camera tests use a synthetic browser video source. Real human wave calibration still needs manual testing.

**Deployment**

This is an Express app with SQLite, so use a Node host with persistent storage and one application instance. It is not a frontend-only static deployment.

Build with npm ci, npm run assets, and npm run build. Start with npm start. Set INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY in the host's environment, set DATA_DIR to a persistent writable directory, and sync the public HTTPS /api/inngest URL in Inngest Cloud. Camera access needs HTTPS or localhost. Local Inngest Dev Server should not be exposed as the production scheduler.

A Dockerfile is included. Configure a persistent volume for /app/data and the Inngest keys when hosting it. Cloud deployment and Cloud experiment scoring require that configuration and have not been verified by local tests.

**Media credit**

The temporary camera-off portrait is served locally from [this Unsplash image](https://images.unsplash.com/photo-1506794778202-cad84cf45f1d). See the [Unsplash license](https://unsplash.com/license). It is a stock stand-in and is not the builder or a live participant. Typography uses Google Fonts with local system fallbacks. Camera tracking uses MediaPipe hand landmarks and locally served model assets.

Built for [Inngest × CodeTV's 12 Days of Weird Workflows](https://www.inngest.com/12-days-of-workflows#build-a-thon).
