export const PARTICIPANTS = [
  { id: 'muted', name: 'You, but on mute', label: 'STILL MUTED', line: '…', color: '#8976b7', kind: 'muted' },
  { id: 'phone', name: 'You (joined from phone)', label: 'PORTRAIT MODE', line: 'Byeee! Wait, am I sideways?', color: '#698b87', kind: 'phone' },
  { id: 'wifi', name: 'You on hotel Wi-Fi', label: 'HOTEL WI-FI', line: 'Goo— goo— goodbye.', color: '#a58a71', kind: 'wifi' },
  { id: 'polite', name: 'You, being polite', label: 'PEOPLE PLEASER', line: 'No, you hang up first.', color: '#9a8196', kind: 'polite' },
  { id: 'lunch', name: 'You, five minutes ago', label: 'LUNCH IS GETTING COLD', line: 'Great sync. Love a sync.', color: '#72899b', kind: 'lunch' },
  { id: 'overachiever', name: 'You (one quick thing)', label: 'HAND RAISED', line: 'Actually… one quick thing.', color: '#a3945d', kind: 'urgent', urgent: true },
  { id: 'echo', name: 'You in the echo room', label: 'ECHO… ECHO…', line: 'Bye. Bye. Bye.', color: '#6c8797', kind: 'echo' },
  { id: 'boss', name: 'You with manager energy', label: 'CIRCLES BACK', line: 'Let’s take this offline. We are online.', color: '#8d8371', kind: 'boss' },
  { id: 'frozen', name: 'You (definitely still here)', label: 'FROZEN AT THE WORST TIME', line: '…', color: '#8d8c9b', kind: 'frozen' },
  { id: 'enthusiast', name: 'You, aggressively waving', label: 'TOO MUCH ENERGY', line: 'BYEEEEEEEE.', color: '#83966b', kind: 'enthusiast' },
  { id: 'last', name: 'You on your old laptop', label: 'STILL LOADING', line: 'Sorry, what did I miss?', color: '#9a786e', kind: 'last' }
];
export const PRIMITIVES = [
  ['Durable steps', 'The roster and final exit survive retries.'],
  ['Fail fast', 'A duplicate device is rejected permanently.'],
  ['Invoke', 'An independent meeting secretary prepares the sign-off.'],
  ['Wait for event', 'The meeting waits for your wave and your reply.'],
  ['Sleep & cancel', 'Your raised hand cancels the scheduled exit.'],
  ['Concurrency keys', 'One speaker per meeting, independent visitor lanes.'],
  ['Throttling', 'Arrivals are paced instead of all landing at once.'],
  ['Debounce', 'Repeated waves settle into one goodbye.'],
  ['Fan-out', 'Eleven independent copies receive your farewell.'],
  ['Priority', '“One quick thing” jumps ahead of queued goodbyes.'],
  ['Batching', 'Reply acknowledgements are written in groups.'],
  ['Agent Evals', 'Two sign-off variants are scored by a real optional vote.']
];
