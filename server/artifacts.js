export function calendarFor(state,now=new Date()){
 const next=new Date(now);next.setUTCHours(9,0,0,0);
 let days=(1-next.getUTCDay()+7)%7;if(days===0)days=7;next.setUTCDate(next.getUTCDate()+days);
 const end=new Date(next.getTime()+15*60000);
 const stamp=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'');
 const text=s=>String(s).replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
 const seconds=Math.max(1,Math.round(((state.finishedAt||Date.now())-state.createdAt)/1000));
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//The Long Goodbye//Meeting Retro//EN','CALSCALE:GREGORIAN',
 'BEGIN:VEVENT','UID:'+state.id+'@the-long-goodbye','DTSTAMP:'+stamp(now)+'Z',
 'DTSTART:'+stamp(next),'DTEND:'+stamp(end),'RRULE:FREQ=WEEKLY;BYDAY=MO',
 'SUMMARY:'+text('Retro: why leaving took '+seconds+' seconds'),
 'DESCRIPTION:'+text('Great meeting. I have scheduled a follow-up.\nThis meeting could have been an event.\nMonday at 09:00 in your calendar local time.'),
 'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
