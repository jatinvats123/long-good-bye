The goodbyes, recorded by a human for this game. One short MP3 per copy:
phone.mp3, wifi.mp3, polite.mp3, lunch.mp3, overachiever.mp3, echo.mp3,
boss.mp3, frozen.mp3, enthusiast.mp3, last.mp3.

The muted copy has no file and always stays silent. The words are in
`shared.js`. The mouth movement for each file is in `src/voice-clips.js`:
measure it again when a file changes, or `npm test` will complain.

A file that cannot load stays silent with its words on screen; it is never
replaced by synthetic speech or stock audio. A player's own local microphone
recording overrides these files, stays in memory, and is never uploaded.
