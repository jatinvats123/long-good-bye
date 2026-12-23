# The game show UI

The meeting is staged as a 1970s television game show. You stand at a podium
in front of a wall of twelve light-bulb boxes; the boxes are your eleven copies
plus Sam. One big red buzzer is always the next thing to press. Everything the
stage does is still driven by real published run state. The picture never
advances a meeting by itself.

## How it is built

- `src/show/` is an original Three.js set: characters, podium, box wall, neon
  rainbow, curtains, bulbs, 3D lettering, Sam's television and the buzzer. There
  are no downloaded models. `scripts/avatar-build.js` bundles it to
  `public/vendor/show.js`; run it again after any change in `src/show/`.
- `src/theatre.js` turns meeting state into poses, light and camera moves.
  `src/wall.js` puts the real HTML names and mute buttons on the boxes. The names
  look like the ones in a video call. Small televisions leave out the "You".
- `src/opening.js` is the first scene after Leave: twelve dark televisions that
  switch on one after another. The dark picture tube is one small shader in
  `src/show/props.js`, so it looks the same for webcams, drawings and 3D copies.
- `src/buzzer.js` is an ordinary HTML button with an ordinary label. Its picture
  is a 3D render at four press depths.
- `src/avatar.js` renders the same characters as still portraits for the face
  picker, the photo strip and small previews.
- `src/show.css` is the only stylesheet. Shrikhand and Kanit are self-hosted
  under the Open Font License (see `public/fonts/`). Icons are from Phosphor (MIT).
- Sam's television shows a sponsor card for the contest, then an agenda that
  grows from 3 to 12 to 47 items while paper piles up on his desk. Every change
  is one durable workflow step (`SAM_TV` in `shared.js`, painted by `src/sam.js`).
- With a camera or a drawing you become a television set on the podium. If the
  camera is unplugged mid-meeting, your avatar takes over.
- The set lowers its own frame rate, shadows and sharpness on slower machines.
  Without WebGL 2 the same game is shown with flat pictures (`avatar-fallback.js`).
- Reduced-motion settings stop camera moves, waving and flicker.

## Validation, 22 December 2026

Run against a separate copy of the app with its own ports and database.

- 13 of 13 unit tests, the production build, and a load of the built `dist/`
  folder with no missing files.
- `browser-check.js`: whole private game, W/H keys, keyboard mic hunt, autoplay,
  downloads, refresh, phone layout, no video upload.
- `rooms-browser-check.js`: two browsers in one room, shared wave prompt, one
  hand cancelling both exits, reconnect, second tab rejected.
- `camera-check.js` and `media-check.js`: local hand model, eleven different
  copies, held Wi-Fi frames, camera and microphone release, no uploads. Since
  23 December they use a painted camera, see below.
- Every screen was looked at on 1440x810 and 390x844, and the private game also
  at 1366x650: avatar, drawing, webcam, no 3D, reduced motion, early exit, no wave and
  expired meetings.
- `api-check.js`: concurrency, retries, no-wave timeout, cancellation, artifacts.
- Speed on Intel UHD graphics at 1440x810: 50 to 60 pictures a second in play
  with an avatar. With a camera it was 10 to 30 then, see below for now.
  Leave works 0.1 s after opening; the full set appears after about 4 s the
  first time and 1.3 s later on. A closed curtain covers that wait.

Still needs a person: listening to the sounds.

## Camera first, 23 December 2026

After Leave the game asks for your camera before it asks for a drawing
(`src/casting.js`). Checked on this laptop with Edge and a painted camera, never
with a real one:

- The question appears within 0.02 s, and your live picture within 0.2 s of
  allowing the camera. The hand and face models are ready about 3 s later.
- `camera-check.js`: our 3D character waves, raises a hand and lowers it in front
  of the painted camera. The real hand model sees all three. After the exit the
  camera is off and the ending says so. Refused, missing, blocked before, no
  picture, a late yes and an unplugged camera all end at the drawing or the
  avatar. No picture is ever uploaded.
- Speed with a camera at 1280x720: 46 to 57 pictures a second in every scene (it
  was 23 to 30), because the models moved to a worker.
- The hand is searched for in every picture instead of being followed from the one
  before. The first real webcam showed that the rule for a wave was wrong: the hand
  was seen, but only slow and wide waves counted. Now an open hand that moves for
  half a second counts, or one held up for 1.2 s. Checked with 2, 3 and 4 waves a
  second, small ones, from further away, and in a dark room at 15 pictures a second.
- A browser that cannot run the models in a worker watches the hand on the page.
  A browser without WebGL shows the question and the game with flat pictures.
- The main scenes of both games, from the lobby to the ending, were measured at 14
  window sizes from 320x568 to 1920x950, with a camera and with a cartoon: no part
  of the controls covers another one.

Still needs a person: a real webcam, Safari, Firefox and an iPhone.

## The opening, 23 December 2026

After the question for your camera twelve televisions switch on, all of them you
(`src/opening.js`). Checked on this laptop with Edge and a painted camera:

- It lasts 3.7 to 3.9 seconds and ends when the goodbye has begun. Two people who
  press Leave together see every scene change within 0.04 s of each other.
- `camera-check.js` counts the televisions: not all at once, and then all twelve.
- A leave request that takes 6 s: the televisions stay on and the line changes. A
  request that fails: back to the lobby, with the button ready again. A camera that
  dies half way: the avatar takes over on every television.
- Laptops from 1280x720 to 1920x1080, tablet, phones from 360x640, a drawing, a
  cartoon, no 3D, and reduced motion (everything is on at once, 1.9 s).
- Only pictures that changed go to the graphics chip now, 3 instead of 12 in every
  frame. With a camera the opening went from 21 to 35-45 pictures a second, and the
  wall of goodbyes from about 40 to 60.
- The final screen has a plain "Play again" link next to the red button. If the
  connection drops just as the game ends, "Reconnecting" no longer stays there.

## A raised hand, 23 December 2026

The first recording with a real hand showed two mistakes: nothing said that the hand
has to come down, and a hand that stayed up cancelled every new countdown.

- The room now talks to whoever raised a hand ("Yes? Go ahead.") and says how to get
  out. One raised hand stops the exit once. It has to come down before it counts again.
- `camera-check.js` raises a hand and lowers it, then raises it and keeps it up: two
  cancelled exits, and then everybody is out.
- The camera button is the brightest one on the start screen and in the question after
  Leave. Drawing stays one click away.

## Drawing a face, 24 December 2026

A second recording, four minutes long, showed how the way without a camera feels:

- The drawing screen showed the old cartoon, so nobody knew where to draw. Now it is
  empty, a pencil shows what to do, and the clock starts with the first line.
- A line stopped after 48 points, which a quick mouse uses up in a second. Now it goes
  on for as long as the button is down.
- There was no way back from the cartoon. Now there is one at every step, up to the
  question for the camera (`camera-check.js`).
- How to wave is written across the stage, for a camera, a mouse or a finger.
- In a room that was used before, the opening showed old "Bye!" labels and lit bulbs,
  and the clock stood still. All three are gone.

## Playing with a friend, 24 December 2026

- "Invite a friend" copies the link to your room and says what it is for. On a phone it
  opens the share menu. "Play alone" is the private meeting.
- Both players read what the other one did: who is here, who pressed Leave, who has not
  waved yet, and who raised a hand (`rooms-browser-check.js`).

## When live messages stop, 24 December 2026

A recording from the live site showed the opening waiting for a goodbye that had long
begun: the connection for live messages was open but silent. The page only looked for
itself after seven seconds, and in the opening not at all, so a six second countdown
could pass unseen.

- Now it looks after 2.5 seconds of silence, and every second when something is about to
  happen. News that the connection did not bring means that it is dead, so the page
  takes a new one (`src/live.js`).
- `camera-check.js` cuts the messages on purpose. The goodbye still starts in time and
  there is time to raise a hand.
