The local build was tested against Inngest Dev Server 1.58.0 and SDK 4.28.1 on Node.js 24.13.0.

Four persistence tests passed, including retry-safe writes, transaction rollback, separate meeting tokens and terminal state protection.

The browser test passed the complete desktop and 390-pixel mobile playthroughs with no page errors or horizontal overflow. It restored the meeting after a spotlight refresh, reached one successful exit, found all twelve operation categories in the real trace, submitted a real feedback vote and downloaded the meeting receipt.

The API check passed an optional scripted Wi-Fi failure and recovery, three waves settling into one farewell, two isolated visitor meetings, duplicate declines and exactly one final exit. The scheduler's run API independently returned Cancelled for the first exit child. Unauthorized reads returned 404. Oversized public actions returned 413.

The synthetic-camera test loaded the local MediaPipe hand model, displayed video, released the camera when switched off and handled permission denial. Enabling the camera made zero POST requests. A real person's wave detection has not been manually calibrated.

Camera-off mode uses a static stock portrait. Personal prerecorded character performances are not included. Cloud hosting and experiment scoring against a Cloud run are not verified. The local experiment selects a variant and stores real votes, while Cloud scoring code needs the deployment's Inngest keys.

Run the checks described in README.md to reproduce these results. Screenshots and local session data are intentionally excluded from Git.
