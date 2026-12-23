# The Long Goodbye

**The meeting is over. Nobody leaves.**

So you press Leave, and eleven copies of you want to say goodbye first.

### [Play it live](https://the-long-goodbye.onrender.com)

It takes less than a minute. A camera is best, a cartoon of you is fine too.

<a href="https://the-long-goodbye.onrender.com">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="public/link-picture.jpg">
    <img src="docs/film.webp" width="840" alt="A 17 second film of the game, played by me. I press a big red Leave button. Twelve old televisions switch on, and I am on all of them. The host's agenda grows from 3 to 47 items. I wave at my camera. Eleven copies of me say goodbye: one is sideways, one is on bad Wi-Fi, one has an echo. I raise a hand, and the exit is cancelled. At last a sign says: this meeting could have been an event.">
  </picture>
</a>

<sub>That's me, trying to leave on the live site.</sub>

<details>
<summary><b>Watch the full film with sound</b> (70 seconds). The voices are me too.</summary>

https://github.com/user-attachments/assets/9bbfc017-dc1f-4a2d-83ff-a7be5d84817c

</details>

Leaving a meeting is one click. This is the longest way I could find to do it: for one person it takes about thirty Inngest runs and a hundred steps.

## Try this

1. Press **Leave meeting**, say yes to the camera, and wave as if you mean it.
2. When the exit counts down, raise your hand. Now nobody leaves, and everybody waits for your question.
3. Press **Behind the goodbye** while you play. Twelve lamps, and below them the real runs.
4. Open the link on your phone as well. The two of you can only get out together.

No camera? Draw your face, or put on a cartoon, and use the buttons.

## What happens

1. You press **Leave**. The show wants your camera. If you say no, you get ten seconds to draw
   your face. Then twelve televisions switch on, and all twelve are you.
2. Sam, the host, has three quick things. Then twelve. Then forty-seven.
3. Everybody in the room has to wave. With a camera you really wave, without one you hit the buzzer.
4. Eleven copies of you say goodbye. One is on hotel Wi-Fi, one is eating lunch, one is frozen, one is still on mute.
5. Six seconds to the exit. If anybody raises a hand, it is cancelled for the whole room.
6. You're out. This meeting could have been an event.

People who open the link at the same time land in the same room, and they have to get out together.

## The twelve features

One visit uses all twelve. Each link goes to the lines that do it.

| Day | Feature | What you see | Code |
|---:|---|---|---|
| 1 | **Durable steps** | Sam's agenda grows one saved step at a time. If the server dies in the middle of a goodbye, the goodbye carries on when it is back. | [`step.run`](server/rooms-workflow.js#L38) |
| 2 | **Fail fast** | Your frozen laptop tries to join as well. You are already here, so its run fails at once, without retries. | [`NonRetriableError`](server/rooms-workflow.js#L267-L269) |
| 3 | **Invoke** | Nobody can say goodbye before they have found the unmute button. That is a function of its own. | [`step.invoke`](server/rooms-workflow.js#L336) |
| 4 | **Wait for event** | The run waits for your wave. If you never wave, everyone leaves without you. | [`step.waitForEvent`](server/rooms-workflow.js#L323-L330) |
| 5 | **Sleep and cancel** | The exit sleeps for six seconds. A raised hand cancels it. | [`step.sleep`](server/rooms-workflow.js#L566), [`cancelOn`](server/rooms-workflow.js#L555) |
| 6 | **Concurrency keys** | Only three people in a room may speak at once, even if a hundred are leaving. | [`concurrency`](server/rooms-workflow.js#L404) |
| 7 | **Throttling** | The copy on hotel Wi-Fi gets one new picture a second, never more. | [`throttle`](server/rooms-workflow.js#L488) |
| 8 | **Debounce** | Wave like mad. It still counts as one goodbye. | [`debounce`](server/rooms-workflow.js#L277) |
| 9 | **Fan-out** | One Leave starts a separate goodbye for every person in the room. | [`step.sendEvent`](server/rooms-workflow.js#L670-L680) |
| 10 | **Priority** | Whoever pressed Leave speaks first. | [`priority`](server/rooms-workflow.js#L405) |
| 11 | **Batching** | The "Bye!" messages are written together, up to five at a time. | [`batchEvents`](server/rooms-workflow.js#L457) |
| 12 | **Agent Evals** | One of two AI notetakers writes the minutes, Corporate or Brutally Honest. It scores if somebody downloads them. | [`group.experiment`](server/rooms-workflow.js#L745-L759), [`createDefer`](server/rooms-workflow.js#L590-L635) |

At the end, the twelve televisions show what each feature did in your own goodbye.

## One click, drawn

<img src="docs/one-click.png" width="560" alt="You press Leave. Sam's agenda grows from 3 to 12 to 47: durable steps. Then two things happen at once. One goodbye starts for each person: fan-out. It asks if you waved: wait for event. It finds the unmute button: invoke. Three may speak at once and you go first: concurrency keys and priority. Bye, bye, bye: batching. Meanwhile your eleven copies perform: throttling, debounce, fail fast. When both are done, it is six seconds to the exit, unless somebody raises a hand: sleep and cancel. This meeting could have been an event. At the end one of two AI notetakers writes the minutes: agent evals.">

## One click, for real

<img src="docs/runs.png" width="838" alt="A list of 33 Inngest runs, oldest first. A visitor is admitted, the room-wide goodbye starts, and twelve pictures arrive over hotel Wi-Fi. The frozen laptop fails. The echo is debounced, frantic waves settle, the unmute button is found, three speakers speak and the byes are batched. The first exit is cancelled, the second one completes. The minutes are written, and a last run is still waiting to see if anybody downloads them.">

One goodbye with one raised hand, as the Inngest Dev Server lists it, oldest run first. The frozen laptop is supposed to fail. The cancelled exit is the raised hand. The last run is still waiting to see if anybody downloads the minutes.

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
- **Invite a friend** copies a link to your room. You can only get out together.
- **Play alone** is a longer game for one. Somebody left their microphone on, and your goodbye wave gets mistaken for a raised hand.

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
