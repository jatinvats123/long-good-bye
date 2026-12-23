import { NonRetriableError, RetryAfterError, experiment } from 'inngest';
import { createDefer } from 'inngest/experimental';
import { setTimeout as delay } from 'node:timers/promises';
import {
  roomRead,
  roomChange,
  roomLog,
  requestRead,
  claimDevice,
  rejectRequest,
  kindName,
  liveMembers,
  clearAbsent,
  giveUp,
  recentGhosts,
  saveGhost,
} from './rooms-store.js';
import { roomChannel, teller } from './channels.js';
import { writeMinutes } from './notetaker.js';
import { PARTICIPANTS, SAM_TV } from '../shared.js';

export function createRoomFunctions(inngest, { local }) {
  // Room bursts checkpoint every completed step before proceeding.
  const define = (options, handler) =>
    inngest.createFunction({ ...options, checkpointing: true }, handler);
  const key = 'event.data.room',
    roundMatch = 'data.roundId',
    cancel = [{ event: 'room/closed', match: roundMatch }];
  const send = (room, name, data = {}) => ({ name: 'room/' + name, data: { room, ...data } });
  // Save a change once, then tell every browser in the room. A retry finds the saved
  // change and only repeats the message, which browsers recognise by its revision.
  const tell = teller(inngest);
  const save = async (room, id, fn) => {
    const delta = roomChange(room, id, fn);
    if (delta) await tell(roomChannel(room).state, delta);
    return delta;
  };
  const publish = (step, room, id, fn) => step.run(id, () => save(room, id, fn));
  const roundOpen = (s, r) => s?.round?.id === r && !['complete', 'lobby'].includes(s.phase);
  const admission = define(
    {
      id: 'room-admit-visitor',
      triggers: { event: 'room/join' },
      throttle: { key, limit: 4, period: '1s', burst: 4 },
      retries: 2,
    },
    async ({ event: e, step, runId }) => {
      const { room, requestId } = e.data;
      const person = await step.run('one-device-per-person', async () => {
        const r = requestRead(requestId);
        if (!r) return null;
        if (claimDevice(r)) return r.person;
        rejectRequest(requestId);
        await save(room, 'duplicate-' + requestId, s =>
          roomLog(s, 2, 'A second tab was rejected permanently. One you per room.', runId),
        );
        await tell(roomChannel(room).admission, { requestId, status: 'rejected' });
        throw new NonRetriableError('A second tab of the same person cannot join this room.');
      });
      if (!person) return;
      const seat = await step.run('take-a-seat', async () => {
        const delta = await save(room, 'admit-' + requestId, s => {
          clearAbsent(s);
          const previous = s.members[person];
          s.members[person] = {
            id: person,
            name: previous?.name || kindName(),
            portrait: previous?.portrait || { avatar: { shape: 0, hair: 0, accessory: 0 } },
            wave: previous?.wave || [],
            action: 'waiting',
            seen: Date.now(),
            ghost: false,
          };
          const alone = liveMembers(s).length === 1;
          if (alone) for (const g of recentGhosts(person)) s.members[g.id] = g;
          else for (const [id, m] of Object.entries(s.members)) if (m.ghost) delete s.members[id];
          // Everybody from the last goodbye has left, perhaps in the middle of it. The
          // room starts over, and an unfinished goodbye is cancelled.
          const lost = id => {
            const m = s.members[id];
            return !m || m.away === 'close' || m.seen < Date.now() - 20000;
          };
          if (roundOpen(s, s.round?.id) && s.round.people.every(lost)) {
            s.abandoned = s.round.id;
            s.phase = 'lobby';
          }
          if (alone) {
            s.lease = requestId;
            if (s.phase === 'complete') s.phase = 'lobby';
          }
          roomLog(s, 7, 'Visitor admitted by the room join throttle.', runId);
        });
        await tell(roomChannel(room).admission, { requestId, status: 'admitted', person });
        return { people: delta.people, abandoned: delta.patch.abandoned };
      });
      const news = [
        ...(seat.people === 1 ? [send(room, 'lease', { generation: requestId })] : []),
        ...(seat.abandoned ? [send(room, 'closed', { roundId: seat.abandoned })] : []),
      ];
      if (news.length) await step.sendEvent('watch-the-seats', news);
    },
  );
  // Sleeps for a minute, clears the seats of people who are gone, and sleeps again,
  // up to five minutes at a time. One lease per room: an older one sees the newer
  // name on the door and stops.
  const lease = define(
    {
      id: 'room-expire-disconnected-visitors',
      triggers: { event: 'room/lease' },
      concurrency: { key, limit: 1 },
    },
    async ({ event: e, step, runId }) => {
      const { room, generation } = e.data;
      for (let i = 0; i < 30; i++) {
        await step.sleep('presence-window-' + i, Math.min(i + 1, 5) + 'm');
        const people = await step.run('clear-empty-seats-' + i, async () => {
          const s = roomRead(room);
          if (!s || s.lease !== generation) return 0;
          if (!clearAbsent(s)) return Object.values(s.members).filter(m => !m.ghost).length;
          await save(room, 'expire-' + runId + '-' + i, clearAbsent);
          return Object.values(roomRead(room).members).filter(m => !m.ghost).length;
        });
        if (!people) return;
      }
      await step.sendEvent('continue-presence-lease', send(room, 'lease', { generation }));
    },
  );
  const action = define(
    {
      id: 'room-record-action',
      triggers: { event: 'room/action' },
      retries: 2,
    },
    async ({ event: e, step, runId }) => {
      const { room, person, action, portrait, wave, roundId } = e.data,
        s = roomRead(room);
      // The ending belongs to its player, even after the room has started over.
      if (action === 'download' && roundId) {
        await publish(step, room, 'download-' + e.id, x => {
          x.downloads[person] = Date.now();
          x.roundDownloads ??= {};
          x.roundDownloads[roundId] = true;
        });
        await step.sendEvent('minutes-downloaded', send(room, 'downloaded', { roundId }));
        return;
      }
      if (action === 'ghost') {
        await step.run('opt-in-only', () =>
          saveGhost(person, portrait, wave, s?.members[person]?.name || kindName()),
        );
        return;
      }
      if (!s?.members[person]) return;
      if (action === 'portrait') {
        await publish(step, room, e.id, x => {
          const m = x.members[person];
          if (m) m.portrait = portrait;
        });
        return;
      }
      if (action === 'leave') {
        const delta = await publish(step, room, 'start-' + e.id, x => {
          if (!['lobby', 'complete'].includes(x.phase)) return;
          const people = liveMembers(x);
          if (!people.some(m => m.id === person)) people.push(x.members[person]);
          x.round = {
            id: e.id,
            leaver: person,
            people: people.map(m => m.id),
            done: [],
            ready: [],
            waves: {},
            timeouts: [],
            attempt: 0,
          };
          x.phase = 'host';
          x.samFrame = 0;
          x.startedAt = Date.now();
          x.notes = null;
          x.failure = null;
          x.downloads = {};
          x.stats = { fannedOut: x.stats.fannedOut + people.length, batches: 0, cancelled: 0 };
          for (const m of Object.values(x.members)) {
            m.action = 'waiting';
            m.actionAt = Date.now();
          }
          x.copies = {};
          x.copiesDone = null;
          roomLog(x, 1, 'Room roster checkpoint saved once.', runId);
          roomLog(x, 9, 'Goodbye fanned out to ' + people.length + ' real visitors.', runId);
        });
        // Only the transaction winner launches this round. Concurrent Leave clicks
        // become no-ops rather than starting competing meetings.
        if (delta.patch.round?.id === e.id)
          await step.sendEvent(
            'start-room-director',
            send(room, 'started', { roundId: e.id, person }),
          );
        return;
      }
      if (
        action === 'wave' &&
        s.round?.id === roundId &&
        s.phase === 'wave' &&
        s.round.people.includes(person)
      ) {
        await publish(step, room, e.id, x => {
          const m = x.members[person];
          m.wave = wave;
          m.seen = Date.now();
          m.action = 'wave';
          m.actionAt = Date.now();
        });
        await step.sendEvent('raw-wave', send(room, 'wave', { person, roundId }));
        return;
      }
      if (action === 'raise' && s.round?.id === roundId && s.phase === 'countdown') {
        const attemptId = s.exitAttempt;
        await publish(step, room, 'raised-' + e.id, x => {
          if (x.phase !== 'countdown' || x.exitAttempt !== attemptId) return;
          x.phase = 'spotlight';
          x.spotlight = { id: person, name: x.members[person].name };
          x.stats.cancelled++;
          roomLog(x, 5, x.members[person].name + ' raised their hand. Go ahead.', runId);
        });
        await step.sendEvent('cancel-everyones-exit', [
          send(room, 'hand.raised', { roundId, attemptId, person }),
          send(room, 'exit.outcome', { roundId, attemptId, hand: true }),
        ]);
        return;
      }
      if (
        action === 'decline' &&
        s.round?.id === roundId &&
        s.phase === 'spotlight' &&
        s.spotlight?.id === person
      )
        await step.sendEvent('floor-declined', send(room, 'declined', { roundId, person }));
    },
  );
  // In every goodbye your frozen laptop tries to join as well. You are already in
  // the room, so its run fails at once. Retrying would never change the answer.
  const twin = define(
    {
      id: 'room-reject-the-frozen-laptop',
      triggers: { event: 'room/second.device' },
      cancelOn: cancel,
      retries: 3,
    },
    async ({ event: e, step, runId }) => {
      const { room, person, roundId } = e.data;
      await step.run('is-this-person-already-here', async () => {
        const s = roomRead(room);
        if (!roundOpen(s, roundId) || !s.round.people.includes(person)) return false;
        await save(room, 'twin-' + roundId, x => {
          const name = x.members[person]?.name || 'Somebody';
          roomLog(
            x,
            2,
            name +
              '’s frozen laptop tried to join as well. ' +
              name +
              ' is already here, so that run failed at once.',
            runId,
          );
        });
        throw new NonRetriableError(
          'This person is already in the meeting. One you per meeting, please.',
        );
      });
    },
  );
  const wave = define(
    {
      id: 'room-settle-frantic-waves',
      triggers: { event: 'room/wave' },
      debounce: { key: "event.data.room + ':' + event.data.person", period: '1s', timeout: '3s' },
    },
    async ({ event: e, step, runId }) => {
      const { room, person, roundId } = e.data;
      await publish(step, room, 'wave-settled-' + roundId + '-' + person, s => {
        if (!roundOpen(s, roundId)) return;
        s.round.waves[person] = true;
        roomLog(s, 8, s.members[person]?.name + ' settled into one goodbye.', runId);
      });
      await step.sendEvent('settled', send(room, 'wave.settled', { person, roundId }));
    },
  );
  const unmute = define(
    {
      id: 'room-find-unmute',
      triggers: { event: 'room/unmute' },
    },
    async ({ event: e, step }) =>
      step.run('locate-unmute', () => ({ person: e.data.person, found: true })),
  );
  const personBye = define(
    {
      id: 'room-person-goodbye',
      triggers: { event: 'room/person.goodbye' },
      cancelOn: cancel,
      retries: 2,
    },
    async ({ event: e, step, runId }) => {
      const { room, person, roundId } = e.data;
      let waved = false;
      // A wave is saved before its event is sent, so one that slips in between a look
      // and a wait is found at the next look. Nobody waits for a visitor who has gone.
      const looks = Math.ceil(Number(process.env.ROOM_WAVE_TIMEOUT || 24) / 8);
      for (let i = 0; i <= looks; i++) {
        const seen = await step.run('wave-check-' + i, () => {
          const s = roomRead(room),
            m = s?.members[person];
          return s?.round?.waves[person]
            ? 'waved'
            : s?.round?.people.length > 1 && !(m?.seen > Date.now() - 20000)
              ? 'gone'
              : 'not yet';
        });
        waved = seen === 'waved';
        if (seen !== 'not yet' || i === looks) break;
        if (
          await step.waitForEvent('wait-for-person-wave-' + i, {
            event: 'room/wave.settled',
            timeout: '8s',
            if:
              'event.data.room == async.data.room' +
              ' && event.data.roundId == async.data.roundId' +
              ' && event.data.person == async.data.person',
          })
        ) {
          waved = true;
          break;
        }
      }
      await step.invoke('unmute', { function: unmute, data: { room, person, roundId } });
      const delta = await publish(step, room, 'ready-' + roundId + '-' + person, s => {
        if (!roundOpen(s, roundId)) return;
        const m = s.members[person];
        if (m) {
          m.action = 'queued';
          m.actionAt = Date.now();
        }
        s.round.ready.push(person);
        roomLog(s, 3, 'Invoked unmute for ' + (m?.name || 'visitor') + '.', runId);
        if (!waved) {
          s.round.timeouts.push(person);
          roomLog(
            s,
            4,
            'Everyone left without you · ' + (m?.name || 'visitor') + ' did not wave.',
            runId,
          );
        }
      });
      if (delta.patch.round && delta.patch.round.ready.length === delta.patch.round.people.length)
        await step.sendEvent('release-room-queue', {
          id: roundId + '-dispatch',
          ...send(room, 'dispatch', { roundId }),
        });
    },
  );
  const dispatch = define(
    {
      id: 'room-priority-dispatch',
      triggers: { event: 'room/dispatch' },
      cancelOn: cancel,
    },
    async ({ event: e, step }) => {
      const { room, roundId } = e.data,
        r = await step.run('ready-room-queue', () => roomRead(room)?.round);
      if (!r || r.id !== roundId) return;
      await Promise.all([
        step.waitForEvent('leaver-gets-first-slot', {
          event: 'room/speaker.started',
          timeout: '5s',
          if: 'event.data.roundId == async.data.roundId && async.data.person == "' + r.leaver + '"',
        }),
        step.sendEvent('priority-first', {
          id: roundId + '-speech-' + r.leaver,
          ...send(room, 'speak', { person: r.leaver, roundId, priority: 100 }),
        }),
      ]);
      await step.run('confirm-first-speaker', () => {
        if (!roomRead(room)?.round?.speechOrder?.includes(r.leaver))
          throw new RetryAfterError('Waiting for the leaver’s real speaking slot.', '2s');
        return true;
      });
      const rest = r.people.filter(p => p !== r.leaver);
      if (rest.length)
        await step.sendEvent(
          'admit-the-rest',
          rest.map(p => ({
            id: roundId + '-speech-' + p,
            ...send(room, 'speak', { person: p, roundId, priority: 0 }),
          })),
        );
    },
  );
  const speaker = define(
    {
      id: 'room-three-speakers',
      triggers: { event: 'room/speak' },
      concurrency: { key, limit: 3 },
      priority: { run: 'event.data.priority' },
      cancelOn: cancel,
      retries: 2,
    },
    async ({ event: e, step, runId }) => {
      const { room, person, roundId } = e.data;
      await step.run('hold-a-real-speaking-slot', async () => {
        // Told during the occupied step, so every browser sees the actual speaker.
        await save(room, 'speaking-' + roundId + '-' + person, s => {
          if (!roundOpen(s, roundId)) return;
          const m = s.members[person];
          if (m) {
            m.action = 'bye';
            m.actionAt = Date.now();
            m.runId = runId;
          }
          s.round.speechOrder ??= [];
          s.round.speechOrder.push(person);
          s.maxSpeaking = Math.max(
            s.maxSpeaking || 0,
            Object.values(s.members).filter(m => m.action === 'bye').length,
          );
          roomLog(s, 6, (m?.name || 'Visitor') + ' is speaking in one of three room slots.', runId);
          if (e.data.priority)
            roomLog(s, 10, 'The person leaving took a priority speaking slot.', runId);
        });
        await inngest.send({
          id: roundId + '-speaker-started-' + person,
          ...send(room, 'speaker.started', { roundId, person }),
        });
        await delay(Number(process.env.ROOM_SPEECH_MS || 900));
        await save(room, 'leave-' + roundId + '-' + person, s => {
          if (!roundOpen(s, roundId)) return;
          const m = s.members[person];
          if (m) {
            m.action = 'leave';
            m.actionAt = Date.now();
          }
        });
      });
      await step.sendEvent('write-bye-in-a-batch', {
        id: roundId + '-chat-' + person,
        ...send(room, 'bye', { person, roundId }),
      });
    },
  );
  // Five is the largest batch the free Inngest Cloud plan accepts. One bigger batch
  // stops the whole app from syncing.
  const batch = define(
    {
      id: 'room-batch-byes',
      triggers: { event: 'room/bye' },
      batchEvents: { key: "event.data.room + ':' + event.data.roundId", maxSize: 5, timeout: '1s' },
    },
    async ({ events, step, runId }) => {
      const { room, roundId } = events[0].data;
      const delta = await publish(step, room, 'batch-' + runId, s => {
        if (!roundOpen(s, roundId)) return;
        const ids = [...new Set(events.map(e => e.data.person))].filter(
          id => !s.round.done.includes(id),
        );
        if (!ids.length) return;
        s.round.done.push(...ids);
        s.chat.push(
          ...ids.map(id => ({
            name: s.members[id]?.name || 'Kind visitor',
            text: 'Bye!',
            at: Date.now(),
          })),
        );
        s.chat = s.chat.slice(-12);
        s.stats.batches++;
        roomLog(s, 11, ids.length + ' real bye messages written in one batch.', runId);
      });
      const r = delta.patch.round;
      if (r && r.done.length === r.people.length)
        await step.sendEvent('everyone-done', send(room, 'all.done', { roundId }));
    },
  );
  const wifi = define(
    {
      id: 'room-hotel-wifi-frames',
      triggers: { event: 'room/frame' },
      throttle: { key, limit: 1, period: '1s', burst: 1 },
      cancelOn: cancel,
    },
    async ({ event: e, step, runId }) => {
      const { room, roundId, frame } = e.data;
      await publish(step, room, 'frame-' + roundId + '-' + frame, s => {
        if (!roundOpen(s, roundId)) return;
        s.copies.wifi = { ...(s.copies.wifi || {}), frameToken: frame, runId };
        roomLog(s, 7, 'Wi-Fi released frame token ' + frame + '.', runId);
      });
    },
  );
  const echo = define(
    {
      id: 'room-debounce-echo',
      triggers: { event: 'room/echo' },
      debounce: { key, period: '1s', timeout: '3s' },
      cancelOn: cancel,
    },
    async ({ event: e, step, runId }) =>
      publish(step, e.data.room, 'echo-' + e.data.roundId, s => {
        if (!roundOpen(s, e.data.roundId)) return;
        s.copies.echo = { ...(s.copies.echo || {}), echoAt: Date.now(), runId };
        roomLog(s, 8, 'Debounce released one second of bye, repeated three times.', runId);
      }),
  );
  const copies = define(
    {
      id: 'room-local-copy-turns',
      triggers: { event: 'room/copies' },
      cancelOn: cancel,
    },
    async ({ event: e, step, runId }) => {
      const { room, roundId } = e.data;
      // Each second one copy says bye and the next one starts to wave.
      const turn = (s, i) => {
        if (!roundOpen(s, roundId)) return;
        const at = Date.now(),
          last = PARTICIPANTS[i - 1],
          next = PARTICIPANTS[i];
        if (last) Object.assign((s.copies[last.id] ??= {}), { action: 'bye', actionAt: at });
        if (next)
          s.copies[next.id] = {
            ...(s.copies[next.id] || {}),
            action: 'wave',
            actionAt: at,
            waveAt: at,
            runId,
          };
      };
      for (const [i, p] of PARTICIPANTS.entries()) {
        await publish(step, room, 'copy-' + roundId + '-' + p.id, s => turn(s, i));
        await step.sleep('copy-turn-' + p.id, '1s');
      }
      await publish(step, room, 'last-bye-' + roundId, s => turn(s, PARTICIPANTS.length));
      // The recorded voices queue up behind the waves. Four more seconds let all ten be heard.
      await step.sleep('let-the-last-voices-finish', '4s');
      await publish(step, room, 'copies-done-' + roundId, s => {
        if (roundOpen(s, roundId)) s.copiesDone = roundId;
      });
      await step.sendEvent('copies-finished', send(room, 'copies.done', { roundId }));
    },
  );
  const timer = define(
    {
      id: 'room-cancellable-exit',
      triggers: { event: 'room/exit' },
      cancelOn: [{ event: 'room/hand.raised', match: 'data.attemptId' }, ...cancel],
    },
    async ({ event: e, step, runId }) => {
      const { room, roundId, attemptId } = e.data;
      await publish(step, room, 'arm-' + attemptId, s => {
        if (!roundOpen(s, roundId) || s.phase === 'spotlight') return;
        s.phase = 'countdown';
        s.exitAttempt = attemptId;
        s.exitDeadline = Date.now() + 6000;
        roomLog(s, 5, 'Everyone’s exit countdown armed.', runId);
      });
      await step.sleep('six-seconds-to-leave', '6s');
      const result = await publish(step, room, 'commit-' + attemptId, s => {
        if (s.round?.id !== roundId || s.phase !== 'countdown' || s.exitAttempt !== attemptId)
          return;
        s.phase = 'complete';
        s.finishedAt = Date.now();
        roomLog(s, 1, 'Everyone left in one committed room exit.', runId);
      });
      if (result.patch.phase === 'complete')
        await step.sendEvent('room-left', [
          send(room, 'left', { roundId }),
          send(room, 'exit.outcome', { roundId, attemptId, left: true }),
        ]);
    },
  );
  const minutes = define(
    {
      id: 'room-minutes',
      triggers: { event: 'room/minutes' },
      retries: 1,
    },
    async ({ event: e, step }) =>
      step.run('whole-room-minutes', () => writeMinutes(e.data.style, e.data.facts)),
  );
  const score = createDefer(
    inngest,
    {
      id: 'room-score-minutes-download',
    },
    async ({ event: e, step, parents, runId }) => {
      const { room, roundId } = e.data;
      let outcome = await step.run('early-minutes-download', () =>
        Boolean(roomRead(room)?.roundDownloads?.[roundId]),
      );
      if (!outcome) {
        const signal = await step.waitForEvent('anyone-downloads-minutes', {
          event: 'room/downloaded',
          match: roundMatch,
          timeout: '15m',
        });
        outcome =
          Boolean(signal) ||
          (await step.run('reconcile-download', () =>
            Boolean(roomRead(room)?.roundDownloads?.[roundId]),
          ));
      }
      const parent = parents[0];
      if (!local)
        await step.run('score-original-room-experiment', () =>
          inngest.score.experiment({
            name: 'room-minutes-downloaded',
            value: outcome,
            experiment: parent.experiment,
            runId: parent.runId,
          }),
        );
      await publish(step, room, 'score-' + roundId, s => {
        if (s.round?.id !== roundId) return;
        s.scoring = { outcome, cloud: !local, runId, parentRunId: parent.runId };
        roomLog(
          s,
          12,
          (local ? 'Local room outcome measured.' : 'Original room experiment scored in Cloud.') +
            ' Download=' +
            outcome,
          runId,
        );
      });
    },
  );
  const director = define(
    {
      id: 'room-wide-goodbye',
      triggers: { event: 'room/started' },
      cancelOn: cancel,
      retries: 2,
    },
    async ({ event: e, step, group, defer, runId }) => {
      const { room, roundId } = e.data,
        s = await step.run('checkpoint-roster', () => ({ round: roomRead(room)?.round }));
      for (const [i, beat] of SAM_TV.entries()) {
        await publish(step, room, 'sam-tv-' + roundId + '-' + i, x => {
          if (!roundOpen(x, roundId)) return;
          x.samFrame = i;
          if (beat.of)
            roomLog(
              x,
              1,
              'Sam added to the agenda: ' +
                beat.item.toLowerCase() +
                '. This is item 1 of ' +
                beat.of +
                '.',
              runId,
            );
        });
        await step.sleep('sam-tv-hold-' + i, beat.seconds * 1000);
      }
      await publish(step, room, 'wave-prompt-' + roundId, x => {
        if (roundOpen(x, roundId)) {
          x.phase = 'wave';
          roomLog(x, 4, 'Each visitor is waiting for their own wave.', runId);
        }
      });
      await step.sendEvent(
        'one-goodbye-per-real-person',
        s.round.people.map(person => ({
          id: roundId + '-person-' + person,
          ...send(room, 'person.goodbye', {
            roundId,
            person,
            priority: person === s.round.leaver ? 100 : 0,
          }),
        })),
      );
      await step.sendEvent('local-copy-performances', [
        send(room, 'copies', { roundId }),
        ...[...Array(12)].map((_, frame) => send(room, 'frame', { roundId, frame })),
        send(room, 'echo', { roundId }),
        send(room, 'second.device', { roundId, person: s.round.leaver }),
      ]);
      const done = await step.waitForEvent('wait-for-room-byes', {
        event: 'room/all.done',
        match: roundMatch,
        timeout: '150s',
      });
      if (!done && roomRead(room)?.round?.done.length !== s.round.people.length) {
        await publish(step, room, 'failed-' + roundId, giveUp(roundId));
        return;
      }
      const copiesFinished = await step.run(
        'read-copy-barrier',
        () => roomRead(room)?.copiesDone === roundId,
      );
      if (!copiesFinished)
        await step.waitForEvent('all-local-copies-finished', {
          event: 'room/copies.done',
          match: roundMatch,
          timeout: '25s',
        });
      for (let attempt = 0; attempt < 20; attempt++) {
        const attemptId = roundId + '-exit-' + attempt;
        const result = await Promise.all([
          step.waitForEvent('hand-or-exit-' + attempt, {
            event: 'room/exit.outcome',
            timeout: '20s',
            if:
              'event.data.roundId == async.data.roundId && async.data.attemptId == "' +
              attemptId +
              '"',
          }),
          step.sendEvent('request-exit-' + attempt, send(room, 'exit', { roundId, attemptId })),
        ]);
        const current = await step.run('exit-state-' + attempt, () => roomRead(room));
        if (current.phase === 'complete') break;
        if (result[0] || current.phase === 'spotlight') {
          await step.waitForEvent('give-person-the-floor-' + attempt, {
            event: 'room/declined',
            match: roundMatch,
            timeout: '10s',
          });
          await publish(step, room, 'resume-' + attemptId, x => {
            if (roundOpen(x, roundId)) {
              x.phase = 'goodbyes';
              x.spotlight = null;
            }
          });
        }
      }
      const facts = await step.run('room-facts', () => {
        const x = roomRead(room);
        return {
          room: true,
          people: s.round.people.length,
          seconds: Math.round((x.finishedAt - x.startedAt) / 1000),
          interruptions: x.stats.cancelled,
          batches: x.stats.batches,
        };
      });
      const choice = await group.experiment('room-notetaker-style', {
        variants: {
          Corporate: () =>
            step.invoke('corporate-room-minutes', {
              function: minutes,
              data: { room, style: 'Corporate', facts },
            }),
          'Brutally Honest': () =>
            step.invoke('honest-room-minutes', {
              function: minutes,
              data: { room, style: 'Brutally Honest', facts },
            }),
        },
        select: experiment.weighted({ Corporate: 50, 'Brutally Honest': 50 }),
      });
      await publish(step, room, 'minutes-' + roundId, x => {
        if (x.round?.id === roundId) {
          x.notes = choice.result;
          roomLog(
            x,
            12,
            'Whole-room minutes experiment selected ' +
              choice.variant +
              '. Waiting for anyone to download.',
            runId,
          );
        }
      });
      defer('room-download-outcome', {
        function: score,
        data: { room, roundId },
        experiment: choice.experimentRef,
      });
    },
  );
  return [
    admission,
    lease,
    action,
    twin,
    wave,
    unmute,
    personBye,
    dispatch,
    speaker,
    batch,
    wifi,
    echo,
    copies,
    timer,
    minutes,
    score,
    director,
  ];
}
