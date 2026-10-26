const {test}=require('node:test'),assert=require('node:assert/strict');const {harness}=require('./helpers/gas-harness.cjs');
function fixture(){const h=harness();h.c.Date=class extends Date{constructor(...args){super(...(args.length?args:['2026-10-06T12:00:00Z']))}};return h}
const event={id:'training@google.com',title:'Nat B Training',dateRaw:'2026-10-09'};
test('new, repeated and moved sailing events never generate packing tasks',()=>{
 for(const service of ['family','parents']){
  const h=harness({service});h.c.Date=class extends Date{constructor(...args){super(...(args.length?args:['2026-10-06T12:00:00Z']))}};let current=event;h.c.getEvents=()=>[current];
  for(const date of ['2026-10-09','2026-10-09','2026-10-10']){
   current={...event,dateRaw:date};const result=h.c.calendarPreparation_(h.ss,true);
   assert.equal(result.preparationState,'ready');assert.equal(result.events[0].dateRaw,date);
   assert.equal(h.sheets.ToDo,undefined);
  }
 }
});
test('Calendar reads preserve ordinary, legacy, completed and deleted tasks byte for byte',()=>{
 const h=fixture();h.write({note:'add_todo',todo_task:'Homework',todo_assignee:'Mikaela'});
 for(const status of ['Open','Done','Deleted'])h.sheets.ToDo.appendRow([new Date('2026-10-01'), 'Pack sailing bag', 'Mikaela',new Date('2026-10-08'),'System',status,status==='Done'?new Date('2026-10-07'):'','legacy-'+status,'cal_natb_training_'+status,'packing','Mikaela','Calendar: Nat B Training']);
 const before=JSON.stringify(h.sheets.ToDo.rows);
 for(const events of [[event],[{...event,dateRaw:'2026-10-11'}],[]]){
  h.c.getEvents=()=>events;h.c.calendarPreparation_(h.ss,true);assert.equal(JSON.stringify(h.sheets.ToDo.rows),before);
 }
});
test('non-finite money, invalid coordinates, oversized tasks and bad event dates never create records',()=>{const h=fixture();for(const p of [{note:'add_expense',ex_desc:'Lunch',ex_amount:'Infinity',ex_date:'2026-10-06'},{note:'set_budget',group:'School',budget:'Infinity'},{note:'add_recurring',rec_name:'Fees',rec_amount:'Infinity',rec_day:5},{note:'add_trip',trip_city:'X',trip_country:'Y',trip_date:'2026-10-06',trip_lat:91,trip_lng:0},{note:'add_trip',trip_city:'X',trip_country:'Y',trip_date:'2026-10-06',trip_lat:0,trip_lng:181},{note:'add_todo',todo_task:'x'.repeat(201)},{note:'add_event',event_date:'2026-02-30',event_title:'X'}])assert.equal(h.write(p).status,'error',JSON.stringify(p));assert.equal(h.sheets.Expenses,undefined);assert.equal(h.sheets.Travel,undefined);});

test('failed Calendar reads never change persisted tasks',()=>{const h=fixture();h.write({note:'add_todo',todo_task:'Homework',todo_assignee:'Mikaela'});const before=JSON.stringify(h.sheets.ToDo.rows);h.c.UrlFetchApp.fetch=()=>{throw Error('Calendar unavailable')};assert.throws(()=>h.c.getAllDashboardData('marcuswongjw@gmail.com'),/calendar/);assert.equal(JSON.stringify(h.sheets.ToDo.rows),before);});
