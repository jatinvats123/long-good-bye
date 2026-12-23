# Shared-room verification

## Checked again on 23 December 2026

Everything below was repeated after the rooms learned who is really there, and
every change became one durable step instead of two.

- 37 unit tests, the production build, and the browser checks for the plain
  link, a friend's room and the private meeting all pass.
- One person on the plain link lights all twelve features. Three visitors who
  arrive, look away, come back and play again never wait for each other and
  never see somebody else's goodbye.
- Thirty people who open the plain link within three seconds are spread over
  three rooms. All three goodbyes finish in 31 seconds.
- 100 people in one room: **85 seconds**, **867** Realtime messages, **0**
  missing waves, never more than **3** speakers.
- With the live connection blocked completely, a goodbye still runs to the end.
- With the server killed in the middle of four goodbyes and started again, all
  four still finish with twelve bulbs and their minutes, also when the version
  that comes back is a newer one. If the server stays away longer than every
  retry, the people are let go with a clear message about 90 seconds later, and
  the same room works again.
- One goodbye on the plain link now takes about **140** Inngest executions
  instead of 200, a private meeting **324** instead of 416, and an open tab
  less than 1 a minute instead of 15.
- The first visit opens faster. The page fetches all its files at once, takes
  your seat first and prepares the 3D set in the background. On the same laptop
  with a slow connection, Leave works after **3** seconds instead of 7.6, and
  the longest freeze is **1** second instead of 4.3.

# First verification, 21 December

Verified locally on 21 December 2026, Node 24.13.0, Inngest SDK 4.28.1,
Dev Server 1.58.0, and headless Microsoft Edge. All orchestration used the real
Inngest scheduler, with no mock workflow or browser-driven scene progression.

## Passed

- 13 unit tests: retry-safe writes, rollback, authorization, drawing/path
  validation, hourly room identity, duplicate-device claims, 200-tile snapshots
  including the viewer, ghost opt-in persistence, calendar and notetaker fallback.
- Production build and JavaScript syntax checks.
- Two separate browser contexts opened `/` and joined the same hourly public
  room. A shared `/room/<code>` also worked. One Leave prompted both browsers
  to wave. H in the other browser cancelled both exits and displayed the same
  named spotlight. Decline resumed a shared successful exit.
- Browser refresh restored the Realtime connection and current room snapshot.
  Mobile had no horizontal overflow. A second tab of the same identity was
  rejected by the actual `NonRetriableError` admission function.
- A minutes download in one browser produced a true local outcome attributed
  to the original whole-room experiment. All twelve primitive categories
  were recorded in the room state after exercising duplicate-tab rejection.
- The final 100-client load script completed in **118 seconds**: **898** HTTP
  requests, **1,395** pushed Realtime messages, **100** goodbyes fanned out,
  **32** chat batches, maximum **3** speakers, **0** missing waves, and **1**
  shared exit cancellation. Every request succeeded. The script also asserted
  that the person clicking Leave was the first real speaker. Clients sent
  presence heartbeats throughout the run.
- Synthetic moving video produced **11 distinct rendered copies**. Wi-Fi
  pixels held exactly while its token stayed unchanged and advanced only when
  the token changed. Capture selected ten moment categories, plus the delayed
  original. A local microphone recording decoded successfully. Camera tracks
  were released, drawing variations differed, and no media POST occurred.
- Existing solo integration: all twelve primitives, eleven copy checkpoints,
  three-speaker maximum, priority overtaking, scripted crash recovery, actual
  exit-run cancellation, no-wave ending, unauthorized-read rejection and
  download scoring still passed.
- Existing private browser flow: W/H, keyboard mic hunt, server autoplay,
  three downloads, refresh-preserved photo strip, post-exit cameo, desktop
  and mobile all passed with no page errors or media uploads.

Evidence JSON, screenshots and scheduler logs are ignored under `test-results/`.
The earlier persisted local scheduler history was preserved in
`data/dev-history-before-shared-rooms-20261221/` before starting a clean Dev
Server, so the invalid sub-second-throttle test jobs are not resumed.
The commands are in [the details](details.md#checks). Room functions use the SDK's recommended blocking
checkpoints; this removed the `run not found` errors observed with buffered
checkpoints under bursts. The final Dev Server log still includes local
pause-cleanup/socket-close warnings and the intentional duplicate-tab failure;
the 100 load clients had no errors or missing goodbyes.

## Remaining inputs and limits

The human voices were added on 22 December, see [the voices](../public/voices/README.md). A
file that cannot load stays silent, with its words on screen. Optional
microphone playback is fully local.

Sam is an original 3D character. The agenda on his television is painted in
`src/sam.js`, and each new total is one durable step. No footage is used.

Camera/model tests use painted media. Real-person gesture calibration and
the precise half-blink/jaw-open selection still need a human camera check.
If face detection fails, the UI identifies its real-frame motion fallback.

The new shared-room flow was verified on the local scheduler, not with a Cloud
load run. Its Agent Evals outcome was measured locally; Cloud scoring uses the
existing SDK integration and is not claimed as newly verified here.

The tested deployment is one Node process with persistent SQLite. Before
multiple app instances, migrate room state, solo state, idempotency records,
credentials and rate limits together to a shared hosted transactional store.
