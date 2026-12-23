# Previous solo-flow verification (before shared-room features)

Verified on 21 December 2026 with Node.js 24.13.0, Inngest SDK 4.28.1 and Dev Server 1.58.0.

Eight unit tests passed. They cover retry-safe writes, transaction rollback, meeting-token isolation, terminal-state protection, counter deduplication, the weekly calendar, Gemini text parsing and explicit provider fallback.

The real local scheduler integration passed all twelve primitive categories. All eleven copies recorded unmute → wave → queued → bye → leave exactly once. Maximum concurrent speakers was three. The urgent copy spoke before an already-queued copy. All four sabotage controls, step retry recovery, the no-wave ending, unauthorized reads, oversized actions and the recurring calendar were verified. Inngest's run API independently confirmed the first exit timer was Cancelled. The final normal local playthrough took 110 seconds.

Desktop and 390-pixel mobile browser playthroughs passed with no page errors or horizontal overflow. Checks covered W, H, keyboard mic hunt, fast-forward, server autoplay, live run links, three downloads and the phone cameo. Refresh preserved the three earlier photo frames, and the final frame was added after leaving. Meeting requests contained metadata only, with no video or image uploads. A separate early-exit check confirmed cancelled work does not leave the UI promising unfinished minutes.

Synthetic-camera checks initialized the local MediaPipe model, displayed video, released camera tracks and handled permission denial. Enabling the camera sent zero POST requests. A real person's gestures still need manual calibration.

The final normal Inngest Cloud playthrough took 116 seconds. Gemini generated actual Corporate minutes using gemini-3.5-flash-lite. A minutes download triggered a deferred true score attributed to the original experiment. The named score was independently found in that original run's Cloud trace. The v2 REST API returned COMPLETED for the parent and CANCELLED for the first exit child. Priority overtaking and the three-speaker limit also passed on Cloud.

Cloud evidence:
- Parent run: 01MACBY9GRP127C5WVNDZMZ3SR
- Deferred scorer: 01MACC26H4RPRRX3GA0V9N8P97
- A separate no-download run reached the full 15-minute window and submitted false with no downloads recorded. Its score was present in the original Cloud trace: 01MACAJ9EMK3F1GM4ZA8HG9JNT.

These outcomes measure the browser-triggered download, not whether someone later opened the file. Cloud scoring and orchestration are live through an outbound Connect worker. At the time the frontend was served locally on port 3002. It has been public on Render since 22 December.

The earlier portrait stand-in has since been removed. See [the rooms](tested-rooms.md) for the drawing, capture and shared-room checks. Screenshots, gameplay data, photos and credentials are excluded from Git. The commands are in [the details](details.md#checks).
