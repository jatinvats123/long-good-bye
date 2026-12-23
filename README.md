# The Long Goodbye

**You press Leave. Eleven copies of you want to say goodbye first.**

### [Play it live](https://the-long-goodbye.onrender.com)

It takes less than a minute. A camera is best, a cartoon of you is fine too.

<a href="https://the-long-goodbye.onrender.com">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="public/link-picture.jpg">
    <img src="docs/film.webp" width="960" alt="A 17 second film of the game. You press a big red Leave button. The show asks for your camera. The host's agenda grows from 3 to 47 items. Everybody waves. Eleven copies of you say goodbye on old televisions. A raised hand cancels the exit. At last a sign says: this meeting could have been an event.">
  </picture>
</a>

<sub>Filmed on the live site. The person on camera is one of the game's own characters, so nobody had to sit through this meeting.</sub>

Leaving a meeting is one click. This is the longest way I could find to do it: for one person it takes 31 Inngest runs and about 100 steps.

## What happens

1. You press **Leave**. The show wants your camera. If you say no, you get five seconds to draw your face.
2. Sam, the host, has three quick things. Then twelve. Then forty-seven.
3. Everybody in the room has to wave. With a camera you really wave, without one you hit the buzzer.
4. Eleven copies of you say goodbye. One is on hotel Wi-Fi, one is eating lunch, one is frozen, one is still on mute.
5. Six seconds to the exit. If anybody raises a hand, it is cancelled for the whole room.
6. You're out. This meeting could have been an event.

People who open the link at the same time land in the same room, and they have to get out together.

## The twelve features

One visit uses all twelve. Each link goes to the line that does it.

| Day | Feature | What you see | Code |
|---:|---|---|---|
| 1 | **Durable steps** | Sam's agenda grows one saved step at a time. If the server dies in the middle of a goodbye, the goodbye carries on when it is back. | [`step.run`](server/rooms-workflow.js#L18) |
| 2 | **Fail fast** | Your frozen laptop tries to join as well. You are already here, so its run fails at once, without retries. | [`NonRetriableError`](server/rooms-workflow.js#L100) |
| 3 | **Invoke** | Nobody can say goodbye before they have found the unmute button. That is a function of its own. | [`step.invoke`](server/rooms-workflow.js#L121) |
| 4 | **Wait for event** | The run waits for your wave. If you never wave, everyone leaves without you. | [`step.waitForEvent`](server/rooms-workflow.js#L119) |
| 5 | **Sleep and cancel** | The exit sleeps for six seconds. A raised hand cancels it. | [`cancelOn`](server/rooms-workflow.js#L167) |
| 6 | **Concurrency keys** | Only three people in a room may speak at once, even if a hundred are leaving. | [`concurrency`](server/rooms-workflow.js#L136) |
| 7 | **Throttling** | The copy on hotel Wi-Fi gets one new picture a second, never more. | [`throttle`](server/rooms-workflow.js#L153) |
| 8 | **Debounce** | Wave like mad. It still counts as one goodbye. | [`debounce`](server/rooms-workflow.js#L103) |
| 9 | **Fan-out** | One Leave starts a separate goodbye for every person in the room. | [`step.sendEvent`](server/rooms-workflow.js#L185) |
| 10 | **Priority** | Whoever pressed Leave speaks first. | [`priority`](server/rooms-workflow.js#L136) |
| 11 | **Batching** | The "Bye!" messages are written together, up to five at a time. | [`batchEvents`](server/rooms-workflow.js#L148) |
| 12 | **Agent Evals** | One of two AI notetakers writes the minutes, Corporate or Brutally Honest. It scores if somebody downloads them. | [`group.experiment`](server/rooms-workflow.js#L206), [`createDefer`](server/rooms-workflow.js#L175) |

Press **Behind the goodbye** while you play to see the real runs. At the end, the twelve televisions show what each feature did in your own goodbye.

## One click, drawn

```mermaid
%%{init: {"theme": "base", "flowchart": {"rankSpacing": 26, "nodeSpacing": 34, "wrappingWidth": 330}, "themeVariables": {"fontSize": "15px", "primaryColor": "#ffe3a1", "primaryTextColor": "#3a1206", "primaryBorderColor": "#c8321f", "lineColor": "#d9572b", "edgeLabelBackground": "#ffc53a"}}}%%
flowchart TD
  leave(["You press Leave"]) --> sam["Sam's agenda: 3, 12, 47<br/>durable steps"]
  sam --> people["One goodbye for each person<br/>fan-out"]
  sam --> copies["Your eleven copies<br/>throttling, debounce, fail fast"]
  people --> wave["Did you wave?<br/>wait for event"]
  wave --> mute["Find the unmute button<br/>invoke"]
  mute --> speak["Three may speak at once, you go first<br/>concurrency keys, priority"]
  speak --> bye["Bye! Bye! Bye!<br/>batching"]
  bye --> door["Six seconds to the exit<br/>sleep and cancel"]
  copies --> door
  door --> out(["This meeting could have been an event"])
  out --> notes["The minutes, by one of two AI notetakers<br/>agent evals"]
  door -- "somebody raises a hand" --> floor["They have the floor"]
  floor --> door
```

## What is real and what is a joke

**Real**

- Every goodbye, every hotel Wi-Fi picture, the raised hand and the way out are Inngest runs. The page only shows what they publish.
- The numbers on the televisions at the end are counted from your own goodbye.
- The other people in your room. Anybody marked as a ghost was here earlier and chose to stay.
- Your wave. A small model in your browser looks for your hand.
- The voices. I recorded the goodbyes myself.
- The minutes are written by AI, from a few numbers. When no AI answers, the page says so.

**A joke**

- Sam, his agenda and every line in the script.
- Your copies are not AI. They are your own last few seconds of video, delayed, cropped, frozen or turned sideways.
- Some pauses. A goodbye needs timing, so a few steps sleep on purpose.
- The frozen laptop. It tries to join every single time.

**Your video never leaves your device.** The models run in your browser, other people only see a cartoon of you, and your camera goes off as soon as you are out.

## Friends, or alone

- `/room/any-name` is a room for you and your friends.
- **Private meeting** in the lobby is a longer game for one. Somebody left their microphone on, and your goodbye wave gets mistaken for a raised hand.

## Run it yourself

You need Node.js 24 or newer. You don't need an Inngest account.

```sh
npm ci
npm run assets
npm run dev
```

The game is at [localhost:3001](http://localhost:3001) and the Inngest Dev Server, with every run, at [localhost:8288](http://localhost:8288). `npm run assets` downloads the hand and face models. `npm test` runs the unit tests.

Built with Inngest (TypeScript SDK, Realtime and Connect), Express and SQLite on Node.js, Three.js for the studio and everyone in it, and MediaPipe for hands and faces. The page is plain JavaScript without a framework. It runs on [Render](render.yaml).

## More

- [How it works in detail](docs/details.md): rooms, recovery, the notetaker, Inngest Cloud and hosting
- What was tested, and what was not: [the rooms](docs/tested-rooms.md), [the interface and the camera](docs/tested-interface.md), [the first version](docs/tested-first-version.md)
- [The voices](public/voices/README.md)

Made for [12 Days of Weird Workflows](https://www.inngest.com/12-days-of-workflows) by Inngest and CodeTV. The studio, the characters and the jokes were made for this game. The fonts are Shrikhand and Kanit (Open Font License), the icons are from Phosphor (MIT).
