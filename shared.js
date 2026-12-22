export const PARTICIPANTS = [
 {id:'muted',name:'You, but on mute',label:'STILL MUTED',line:'Ah. The button was here all along.',color:'#8976b7',kind:'muted',primitives:[1,3],priority:0},
 {id:'phone',name:'You (joined from phone)',label:'PORTRAIT MODE',line:'Bye! Wait, why is everyone sideways?',color:'#698b87',kind:'phone',primitives:[4],priority:0},
 {id:'wifi',name:'You on hotel Wi-Fi',label:'HOTEL WI-FI',line:'Can you hear me now?\nGood… bye.',color:'#a58a71',kind:'wifi',primitives:[7],priority:0},
 {id:'polite',name:'You, being polite',label:'PEOPLE PLEASER',line:'You hang up first. No, you. No, YOU.',color:'#9a8196',kind:'polite',primitives:[6],priority:0},
 {id:'lunch',name:'You, eating lunch',label:'WHO LEFT THEIR MIC ON?',line:'Mmm. Wait, am I not on mute?',color:'#72899b',kind:'lunch',primitives:[8],priority:0},
 {id:'overachiever',name:'You (one quick thing)',label:'HAND RAISED',line:'One quick thing. It’s only forty-seven slides.',color:'#a3945d',kind:'urgent',urgent:true,priority:120,primitives:[10]},
 {id:'echo',name:'You in the echo room',label:'ECHO… ECHO…',line:'Is there an echo?',color:'#6c8797',kind:'echo',primitives:[8],priority:0},
 {id:'boss',name:'You with manager energy',label:'CIRCLES BACK',line:'Great meeting! Same time, in five minutes?',color:'#8d8371',kind:'boss',priority:240,primitives:[10]},
 {id:'frozen',name:'You (definitely still here)',label:'FROZEN AT THE WORST TIME',line:'Guys, I think I’m fro',color:'#8d8c9b',kind:'frozen',primitives:[2],priority:0},
 {id:'enthusiast',name:'You, aggressively waving',label:'TOO MUCH ENERGY',line:'BYEEE! Love you! I mean… best regards.',color:'#83966b',kind:'enthusiast',primitives:[9],priority:0},
 {id:'last',name:'You on your old laptop',label:'STILL LOADING',line:'Hi everyone! Did we start yet?',color:'#9a786e',kind:'last',primitives:[5,11],priority:0}
];
export const PRIMITIVES=[
 ['Durable steps','Each copy checkpoints unmute → wave → bye → leave.'],
 ['Fail fast','Duplicate devices are rejected with NonRetriableError.'],
 ['Invoke','Each copy calls an independent find-unmute-button function.'],
 ['Wait for event','Host acknowledgement, your wave and the no-wave timeout.'],
 ['Sleep & cancel','An attempt-specific sleeping exit is cancelled by a raised hand.'],
 ['Concurrency keys','One execution lane per copy and three speaking steps per meeting.'],
 ['Throttling','Hotel Wi-Fi probe runs queue for capacity.'],
 ['Debounce','Frantic waving and microphone activity wait for quiet.'],
 ['Fan-out','One farewell launches eleven independent goodbye runs.'],
 ['Priority','Boss and urgent copy move ahead of queued work, without preemption.'],
 ['Batching','Chat, reply acknowledgements and public counters use real event batches.'],
 ['Agent Evals','Corporate vs Brutally Honest minutes, scored by a real download outcome.']
];
export const TERMINAL=['complete','expired','alone'];

// Playback is local. A run issues actions and Wi-Fi frame tokens; these values
// describe how to render them, never when a copy gets its turn.
export const COPY_MEDIA={
 frozen:{moment:'awkward',still:true,variation:'frozen',rate:0,pitch:0},
 muted:{moment:'mouth',variation:'muted',rate:.85,pitch:-2,silent:true,delayMs:120},
 enthusiast:{moment:'wave',variation:'enthusiast',rate:2,pitch:5,delayMs:80},
 phone:{moment:'away',variation:'sideways',rate:1.1,pitch:2,delayMs:320},
 last:{moment:'delayed',variation:'tiny',delayMs:4000,rate:.7,pitch:-5},
 wifi:{moment:'fidget',variation:'pixelated',rate:1,pitch:-3,tokenOnly:true},
 echo:{moment:'echo',variation:'duplicated',rate:1,pitch:3,debounced:true},
 polite:{moment:'idle',variation:'polite',rate:.9,pitch:1,delayMs:250},
 lunch:{moment:'lunch',variation:'lunch',rate:1.2,pitch:-1,delayMs:500},
 overachiever:{moment:'urgent',variation:'urgent',rate:1.3,pitch:4,delayMs:700},
 boss:{moment:'boss',variation:'boss',rate:.8,pitch:-4,delayMs:900}
};
// What Sam's television shows while you wait to be let go: one durable step each.
export const SAM_TV=[
 {seconds:2,line:'First, a word from our sponsor.'},
 {seconds:1,of:3,item:'Say hello',line:'Only three things today.'},
 {seconds:2,of:12,item:'Agenda review',line:'Small update. Make that twelve.'},
 {seconds:2,of:47,item:'The next meeting',line:'Forty-seven. We can stay late.'}
];
export const samBeat=n=>SAM_TV[Math.min(n||0,SAM_TV.length-1)];
export const CONTEST={name:'12 Days of Weird Workflows',url:'https://www.inngest.com/12-days-of-workflows'};
export const ROOM_TILE_CAP=200;
export const AVATAR_DEFAULT={shape:0,hair:0,accessory:0};
export const DRAW_COLORS=['#fff4d6','#ffc53a','#ff8f7a','#8fe0cf','#2c0c05'];
