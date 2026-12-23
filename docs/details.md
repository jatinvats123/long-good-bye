# How it works in detail

The short version is in the [README](../README.md). This page is for people who want to know exactly what happens.

- [Rooms](#rooms)
- [Saving, publishing and recovering](#saving-publishing-and-recovering)
- [Your camera](#your-camera)
- [Voices and Sam's television](#voices-and-sams-television)
- [The private meeting](#the-private-meeting)
- [The notetaker and its score](#the-notetaker-and-its-score)
- [What you take home](#what-you-take-home)
- [Inngest Cloud](#inngest-cloud)
- [Hosting](#hosting)
- [Checks](#checks)

## Rooms

The public game is [server/rooms-workflow.js](../server/rooms-workflow.js).

- The plain link finds you a public lobby, titled “Standup HH:00 UTC”, with room for twelve. People who open it together leave together. If a goodbye is already running there, or somebody is still reading an ending, you get the room next door. `/room/your-code` is a room for friends.
- There is no field for a name or a chat message. Visitors get kind names from the server.
- Joining is throttled for each room. A second tab of the same person is rejected by a real `NonRetriableError` admission run. Every goodbye also sends your frozen laptop to the door, so you see that happen without opening a second tab.
- A tab nobody looks at gives up its place, so nobody waits for its wave. It takes the place back when you return.
- One Leave saves who is in the room and starts one run per person. Each run waits for that person's debounced wave, invokes unmute, and joins a priority queue with three speaking slots per room. The “Bye!” messages are written in real batches.
- Anybody's H key or raised hand cancels the shared exit and gives that person the floor.
- When you have left, you have left: the ending stays on your screen while the room is used again, and an abandoned goodbye is cancelled when the next visitor arrives.
- At most 200 televisions are drawn, including your copies. More people appear as “+N more trying to leave”.
- Drawings and waves are numbers with a strict schema. Payload limits, action limits per person and admission limits reject media and free text.
- A ghost is saved only if you ask for it at the end: your drawing, your kind name and your wave, for 24 hours. A lone visitor sees recent ghosts, marked as ghosts. A second real visitor replaces them.

## Saving, publishing and recovering

- Every change is saved and published in one durable step, with `inngest.realtime.publish`. A retry finds the saved change and repeats only the message, which browsers recognise by its revision. Every write and every event has a stable key, so a retry never waves or leaves twice.
- The browser subscribes first and then asks for a snapshot, so it never misses a change. An authorised endpoint hands out a scoped key. If the live connection cannot be opened, or goes silent in the middle of a goodbye, the page asks for a snapshot every few seconds instead.
- An open tab costs almost nothing. Being present is a timestamp in SQLite, not a run. One sleeping run per room wakes up every few minutes and clears the seats of people who are gone.
- Pull the plug on the server in the middle of a goodbye and start it again: the goodbye carries on where it was, because every step before that is saved. If the server stays away longer than every retry, the next sign-in of an open tab notices a goodbye that has been silent for 90 seconds and lets its people go with an apology.
- An open connection can be dead without saying so. When the page finds news that the connection never brought, it takes a new one, and looks every second until that one speaks ([src/live.js](../src/live.js)).
- No timer in the browser moves the story along. Browser timers only sample your camera, smooth the movements, say that you are still there and reconnect.
- The public counters count visitors seen in the last 90 seconds. Each escape counts once. “Today” means today in UTC.

## Your camera

- Right after Leave the game asks for your camera ([src/casting.js](../src/casting.js)). Saying no, having no camera, or a camera that does not answer all lead to the drawing. A device without a camera, or a browser that blocked it before, is never asked.
- Then comes the opening ([src/opening.js](../src/opening.js)): twelve televisions switch on one after another, in under four seconds. It is only a picture. The event that starts the goodbye is sent while the last ones warm up, so the opening also covers the second a workflow needs to begin. If the connection is slow, the televisions stay on until the goodbye has really started.
- The hand and face models run in a Web Worker ([src/eyes-worker.js](../src/eyes-worker.js)), so looking for your wave does not hold up the picture. If a browser cannot do that, the page watches your hand itself.
- [src/camera.js](../src/camera.js) keeps the last 20 seconds in memory: 8 small pictures a second. The face model scores half-closed eyes and an open mouth for the awkward still. Mouth, looking away, standing still and movement choose the other moments. Without a face model the choice is made from movement alone, and the game says so.
- [shared.js](../shared.js) says how each copy is shown. Frozen holds one still. Muted stays silent. Enthusiast runs at double speed. The phone is sideways. The old laptop is four seconds late. Hotel Wi-Fi only changes its picture when an Inngest run says so. The echo waits for its debounce.
- Without a camera you draw ([src/face.js](../src/face.js)), or choose a face, hair and something extra in three clicks. The clock gives you ten seconds and starts with your first line. Every step has a way back, up to the question for your camera. Whoever picks a face on the start screen is not asked again until the goodbye is over. The copies change that drawing and repeat your wave.
- Pictures for the photo strip stay in the session storage of this tab, recordings stay in memory. Closing the tab removes both.
- Every scene works without a camera and without a microphone.

## Voices and Sam's television

- Ten copies say goodbye in a real recorded voice, one after another, with their words on their own television. The muted one stays silent. Inngest decides when each copy may say goodbye; `src/voices.js` only makes them take turns, so that one joke ends before the next one begins.
- `src/voice-clips.js` holds how open the mouth is, 25 times a second, measured from each file. That is why the 3D mouths move with the sound. A file that cannot load stays silent, with its words still on screen. Sound starts when you press Leave, and the speaker button in the top bar is always there.
- **Record my bye** asks for the microphone for at most three seconds and replaces those lines with your own. Every copy plays it with its own delay, speed and pitch. The recording never leaves the tab.
- Sam's television is painted in the browser by `src/sam.js`: a card for the contest, then an agenda that grows from 3 to 12 to 47. Every beat is a durable step, from `SAM_TV` in `shared.js`.

## The private meeting

`/?private=1` is a longer game for one, about a minute and a half, in [server/workflow.js](../server/workflow.js). It uses all twelve features in its own way:

| Feature | In the private meeting |
|---|---|
| Durable steps | Every copy saves unmute, wave, bye and leave. |
| Fail fast | A second frozen laptop is rejected for good, without touching anybody else's goodbye. |
| Invoke | Every copy invokes `find-unmute-button`. The notetaker is invoked too. |
| Wait for event | The host's nod, your wave, the speaking result and your answer. Without a wave you are the last one left. |
| Sleep and cancel | The first exit sleeps. A raised hand cancels only that attempt. |
| Concurrency keys | One lane per copy, and at most three copies speaking at once. |
| Throttling | Hotel Wi-Fi pictures start at a limited rate. |
| Debounce | Frantic waves, the echo, and the quiet after you mute the microphone. |
| Fan-out | One wave starts eleven independent goodbyes. |
| Priority | The manager and the copy with one quick thing skip the line. Whoever is speaking may finish. |
| Batching | Replies, chat bursts and the public counters. |
| Agent Evals | Corporate or Brutally Honest minutes, scored by a real download. |

How you play it:

- Wave at the camera, shake the mouse, press W or Space, or hit the red button.
- In the microphone hunt, the stage says what to do, and after eight seconds also where to look. Move over the televisions and listen for the chewing. The waveform works without sound. Click a Mute button, or reach it with Tab and press M. The server decides whether that was the right one, and when it is quiet.
- Press H in the first countdown to raise your hand. If you don't, the game mistakes your earlier wave for one.
- Lower your hand, press Space, or press **Stop talking**.
- After you have left, your phone joins the meeting. That is one more step on the server, and it never starts the meeting again.

Under **Behind the goodbye** you can also break things. Bad connection sends pictures through the real throttle. Echo sends a burst into the real debounce. Crash a copy fails a step and retries it, and the wave before it stays saved. Join twice sends a device that throws `NonRetriableError` in a run of its own. These failures in the scheduler are on purpose. Links to the Inngest dashboard open only for people with access to the account; the list of runs in the game is there for everybody.

Fast-forward sends an event that ends the waits early and keeps every saved step. “Watch it play itself” runs an Inngest function that sends the same inputs as a player. If the meeting is running late, the copies take shorter turns.

## The notetaker and its score

- `GEMINI_API_KEY` in the ignored `.env` file switches on AI minutes. The model is `gemini-3.1-flash-lite`, or `GEMINI_MODEL`. If it is busy, the next model writes them. `OPENAI_API_KEY` and `NOTETAKER_MODEL` are an alternative.
- The model gets a few numbers and words about the game. It never gets video, photos or anything somebody said.
- Without a working model the page shows scripted minutes and calls them scripted.
- `group.experiment` picks Corporate or Brutally Honest. A deferred function then waits up to 15 minutes for somebody to download the minutes, and scores the run that started the experiment. In the private meeting the photo strip counts too. A download means that the browser saved a file. Nobody can know whether it was read.
- Local development measures the same result, but does not claim to have sent a score to Inngest Cloud.

## What you take home

- A photo strip of four moments from your own game. If a moment was not caught before a refresh, its picture says so.
- The minutes, as text.
- A weekly recurring meeting, as an `.ics` file for Mondays at 09:00. It reaches your calendar only if you import it. Nothing is sent to anybody.

## Inngest Cloud

Put `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` of the same environment into `.env`, then:

```sh
npm run build
npm run cloud
```

[localhost:3002](http://localhost:3002) is then a local page with real Inngest Cloud runs, connected from this machine through Connect. Its data is in `data/cloud`. `CLOUD_PORT` and `CLOUD_DATA_DIR` change that. The functions sync by themselves.

`INNGEST_API_KEY` is only for `scripts/cloud-check.js` and needs read access to runs. Keys belong in `.env` or in the secret store of your host, nowhere else.

## Hosting

- `render.yaml` sets the game up on [Render](https://render.com/docs/infrastructure-as-code): one instance that is always on, a 1 GB disk for SQLite, and a Connect worker, so there is no address to sync. Choose New, then Blueprint, pick the repository, and enter the two Inngest keys and the Gemini key.
- Do not run `npm run cloud` anywhere else with the same keys while the game is live. Inngest would share one game between two databases.
- Any other Node or Docker host works too. Give it a disk and exactly one instance, because SQLite holds the shared state. A second instance needs one shared database for rooms, meetings and limits first.
- For a host that Inngest calls over HTTP, run `npm ci`, `npm run assets` and `npm run build`, start `npm start`, and sync the public `/api/inngest` address in Inngest Cloud. The Dockerfile does it this way.
- Browsers only allow the camera on HTTPS or on localhost.

## Checks

```sh
npm test                               # unit tests, and the code links in the README
npm run build
node scripts/plain-link-check.js       # three strangers on the plain link
node scripts/rooms-browser-check.js    # a friend's room, two browsers, six phone sizes
node scripts/load-rooms.js             # 100 people in one room
node scripts/camera-check.js           # a real wave in front of a painted camera
node scripts/media-check.js            # eleven different copies, nothing uploaded
node scripts/browser-check.js          # the private meeting, twice; run it alone
node scripts/api-check.js              # the private workflows; --normal for full length
node scripts/restart-check.js          # kills the server in the middle of three goodbyes
```

They need `npm run dev` in another window, except the restart check, which starts its own server. On Windows they use Edge. `BROWSER_CHANNEL` chooses another browser, `TEST_BASE` another address, `CLIENTS` another crowd. `INNGEST_EPHEMERAL=1 npm run dev` starts with an empty scheduler.

No check opens a real camera. `scripts/painted-camera.js` paints one of the game's own characters on a canvas and hands it to the page as a webcam. The real hand model has to see it wave, raise a hand and lower it. A real person's hand still needs a real person.

What came out of the checks: [the rooms](tested-rooms.md), [the interface and the camera](tested-interface.md), [the first version](tested-first-version.md).

## References

[Realtime subscriptions](https://www.inngest.com/docs/reference/typescript/realtime/subscribing), [throttling](https://www.inngest.com/docs/durable-execution/flow-control/throttling), [experiments](https://www.inngest.com/docs/agent-evals/experiments), [deferred scoring](https://www.inngest.com/docs/agent-evals/deferred-scoring), [Connect](https://www.inngest.com/docs/durable-execution/deploying-functions/connect), [Gemini text generation](https://ai.google.dev/api/generate-content).
