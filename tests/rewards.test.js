'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { harness } = require('./helpers/gas-harness.cjs');
const child = 'mikaelawonght@gmail.com';
const sibling = 'meaghanwongzx@gmail.com';
const profile = (h, name = 'Mikaela') => h.c.getRewards_(h.ss).members.find(m => m.member === name);
const today = h => h.c.Utilities.formatDate(new Date(), 'Asia/Singapore', 'yyyy-MM-dd');
function activity(h, type = 'task', member = 'Mikaela', stars = 5) {
  const added = h.write(type === 'task' ? {note:'add_todo',todo_task:'Pack school bag',todo_assignee:member} : {note:'add_habit',habit:'Read together',member});
  assert.equal(added.status, 'ok');
  assert.equal(h.write({note:'set_reward_rule',source_type:type,source_id:added.id,stars}).status, 'ok');
  return added.id;
}
function complete(h, id, email = child) { return h.write({note:'complete_todo',todo_id:id}, email); }
function log(h, id, extra = {}, email = child) { return h.write({note:'log_habit',habit_id:id,date:today(h),...extra}, email); }

test('default companions need no migration or reward sheets on read', () => {
  const h = harness(), rewards = h.c.getRewards_(h.ss);
  assert.equal(rewards.members.length, 4); assert.equal(rewards.family.earned, 0);
  assert.equal(profile(h).name, 'Pip'); assert.equal(h.sheets.RewardLedger, undefined);
});
test('unselected tasks complete without awarding stars', () => {
  const h = harness(), id = h.write({note:'add_todo',todo_task:'Pack',todo_assignee:'Mikaela'}).id;
  assert.equal(complete(h,id).award.stars, 0); assert.equal(profile(h).balance, 0);
});
test('tasks created or edited with stars allocate rules and award stars on completion', () => {
  const h = harness();
  const res = h.write({ note: 'add_todo', todo_task: 'Clean room', todo_assignee: 'Mikaela', todo_stars: 3 });
  assert.equal(res.status, 'ok');
  assert.equal(h.c.getRewards_(h.ss).rules.find(r => r.type === 'task' && r.sourceId === res.id)?.stars, 3);
  assert.equal(complete(h, res.id).award.stars, 3);
  assert.equal(profile(h).balance, 3);

  const res2 = h.write({ note: 'add_todo', todo_task: 'Water plants', todo_assignee: 'Meaghan', todo_stars: 1 });
  assert.equal(res2.status, 'ok');
  assert.equal(h.write({ note: 'edit_todo', todo_id: res2.id, todo_task: 'Water plants', todo_assignee: 'Meaghan', todo_stars: 5 }).status, 'ok');
  assert.equal(h.c.getRewards_(h.ss).rules.find(r => r.type === 'task' && r.sourceId === res2.id)?.stars, 5);
});
test('only parents set rewards on existing open activities with allowed amounts', () => {
  const h = harness(), id = activity(h);
  for (const request of [{stars:5,email:child},{stars:2},{stars:100},{stars:-1},{stars:5,source_id:'missing'}]) {
    assert.equal(h.write({note:'set_reward_rule',source_type:'task',source_id:id,...request},request.email).status,'error');
  }
  complete(h,id);
  assert.equal(h.write({note:'set_reward_rule',source_type:'task',source_id:id,stars:5}).status,'error');
});
test('task completion awards assignee once, including retries and parent completion', () => {
  const h = harness(), id = activity(h);
  assert.equal(complete(h,id,'marcuswongjw@gmail.com').award.member,'Mikaela');
  assert.equal(complete(h,id).award.stars,0); assert.equal(profile(h).balance,5);
  assert.equal(profile(h,'Marcus').balance,0);
  assert.equal(h.write({note:'help_todo',todo_id:id},child).status,'error');
});
test('lost reward append response recovers without duplicate stars', () => {
  const h = harness(), id = activity(h);
  h.c.rewardSheet_(h.ss,'RewardLedger',['ID','Member','Kind','Stars','Source','At']).failAppendAfter = true;
  assert.equal(complete(h,id).status,'error');
  assert.equal(complete(h,id).status,'ok'); assert.equal(profile(h).balance,5);
  assert.equal(h.sheets.ToDo.rows[1][5],'Done');
});
test('Everyone task credits only the first completer', () => {
  const h = harness(), id = activity(h,'task','Everyone');
  assert.equal(complete(h,id).award.stars,5); assert.equal(complete(h,id,sibling).award.stars,0);
  assert.equal(profile(h,'Meaghan').balance,0);
});
test('habit duplicate retries preserve a single log and reward', () => {
  const h = harness(), id = activity(h,'habit');
  const first = log(h,id,{notes:'Read a chapter'}), second = log(h,id,{notes:'Different'});
  assert.equal(first.award.stars,5); assert.equal(second.award.stars,0);
  assert.equal(second.id,first.id); assert.equal(second.log.notes,'Read a chapter');
  assert.equal(h.sheets.HabitLogs.rows.length,2); assert.equal(profile(h).balance,5);
});
test('lost habit append response recovers log before awarding', () => {
  const h = harness(), id = activity(h,'habit'); h.sheets.HabitLogs.failAppendAfter = true;
  assert.equal(log(h,id).status,'error'); assert.equal(profile(h).balance,0);
  assert.equal(log(h,id).award.stars,5); assert.equal(h.sheets.HabitLogs.rows.length,2);
});
test('habit identity comes from definition, not client member or title', () => {
  const h = harness(), id = activity(h,'habit');
  assert.equal(log(h,id,{},sibling).status,'error');
  const saved = log(h,id,{member:'Meaghan',habit:'Forged'});
  assert.equal(saved.log.member,'Mikaela'); assert.equal(saved.log.habit,'Read together');
  assert.equal(profile(h,'Meaghan').balance,0);
});
test('deleting and relogging cannot farm rewards', () => {
  const h = harness(), id = activity(h,'habit'), first = log(h,id);
  assert.equal(h.write({note:'delete_habit_log',id:first.id},child).status,'ok');
  assert.equal(log(h,id).award.stars,0); assert.equal(profile(h).balance,5);
});
test('past entries earn nothing and future or invalid dates are rejected', () => {
  const h = harness(), id = activity(h,'habit');
  assert.equal(log(h,id,{date:'2020-01-01'}).award.stars,0);
  assert.equal(log(h,id,{date:'2099-01-01'}).status,'error');
  assert.equal(log(h,id,{date:'2026-02-30'}).status,'error');
  assert.equal(log(h,id,{notes:'x'.repeat(1001)}).status,'error');
  assert.equal(profile(h).balance,0);
});
test('shared habits reward each member once for the same day', () => {
  const h = harness(), id = activity(h,'habit','Everyone',3);
  assert.equal(log(h,id).award.stars,3); assert.equal(log(h,id,{},sibling).award.stars,3);
  assert.equal(h.c.getRewards_(h.ss).family.earned,6);
});
test('purchase validates balance, price, item and identity; duplicate buys spend once', () => {
  const h = harness(), request = {note:'buy_reward_item',item_id:'glasses',member:'Meaghan',cost:0};
  assert.equal(h.write(request,child).status,'error');
  complete(h,activity(h));
  assert.equal(h.write(request,child).status,'ok'); assert.equal(h.write(request,child).status,'ok');
  assert.equal(profile(h).balance,0); assert.deepEqual(Array.from(profile(h).owned),['glasses']);
  assert.equal(profile(h,'Meaghan').owned.length,0);
  assert.equal(h.write({...request,item_id:'unknown'},child).status,'error');
  assert.equal(h.c.getRewards_(h.ss).family.earned,5);
});
test('lost purchase response retry preserves one unlock and one debit', () => {
  const h = harness(); complete(h,activity(h)); h.sheets.RewardLedger.failAppendAfter = true;
  const request = {note:'buy_reward_item',item_id:'glasses'};
  assert.equal(h.write(request,child).status,'error'); assert.equal(h.write(request,child).status,'ok');
  assert.equal(profile(h).balance,0); assert.equal(profile(h).owned.length,1);
});
test('companion can only wear owned accessories and updates authenticated member', () => {
  const h = harness(), request = {note:'save_companion',species:'cat',companion_name:'Sunny',equipped:'glasses',member:'Meaghan'};
  assert.equal(h.write(request,child).status,'error'); complete(h,activity(h));
  h.write({note:'buy_reward_item',item_id:'glasses'},child);
  assert.equal(h.write(request,child).status,'ok'); assert.equal(profile(h).equipped,'glasses');
  assert.equal(profile(h).name,'Sunny'); assert.equal(profile(h,'Meaghan').name,'Mochi');
  for (const extra of [{species:'dog'},{companion_name:''},{companion_name:'x'.repeat(25)}]) assert.equal(h.write({...request,...extra},child).status,'error');
});
test('family milestone uses lifetime earnings and survives spending', () => {
  const h = harness(); for(let i=0;i<8;i++) complete(h,activity(h));
  h.write({note:'buy_reward_item',item_id:'backpack'},child);
  assert.equal(profile(h).balance,28); assert.equal(h.c.getRewards_(h.ss).family.unlocked,true);
});
function client(gPost) {
  const source = require('./helpers/app-source.cjs').readAppSource();
  const block = source.slice(source.indexOf('    const pendingHabitLogs'),source.indexOf('    async function delHabitLog'));
  const c = vm.createContext({window:{},Set,user:'Mikaela',sessionGeneration:0,currentUserEmail:child,data:{habits:[{id:'h',habit:'Read',member:'Mikaela'}],habitLogs:[]},schoolToday:()=> '2026-10-05',gPost,
    renderHabits(){},renderHome(){},renderSchoolHome(){},applyRewardResult(){c.celebrations++},toast(){},showError(){c.errors++},celebrations:0,errors:0});
  vm.runInContext(fs.readFileSync(require.resolve('../js/habits.js'),'utf8'),c);
  vm.runInContext(block,c); return c;
}
test('habit UI waits for confirmed save and blocks duplicate pending clicks', async () => {
  let resolve, calls=0; const c = client(()=>{calls++;return new Promise(r=>resolve=r)});
  const pending = c.window.logHabitQuick('h');
  assert.equal(c.data.habitLogs.length,0); assert.equal(c.celebrations,0);
  assert.equal(await c.window.logHabitQuick('h'),false); assert.equal(calls,1);
  resolve({status:'ok',log:{id:'confirmed',habitId:'h'}});
  assert.equal(await pending,true); assert.equal(c.data.habitLogs[0].id,'confirmed'); assert.equal(c.celebrations,1);
});
test('habit UI failed saves or account changes never add logs or celebrate', async () => {
  const c = client(async()=>({status:'error',message:'Offline'}));
  assert.equal(await c.window.logHabitQuick('h'),false); assert.equal(c.data.habitLogs.length,0); assert.equal(c.celebrations,0);
  let resolve; const changed = client(()=>new Promise(r=>resolve=r)); const pending=changed.window.logHabitQuick('h');
  changed.currentUserEmail=sibling; resolve({status:'ok',log:{id:'other-account'}});
  assert.equal(await pending,false); assert.equal(changed.data.habitLogs.length,0);
});
test('a failed task completion write earns no stars', () => {
  const h = harness(), id = activity(h), original = h.sheets.ToDo.getRange;
  h.sheets.ToDo.getRange = function(row,col,...rest) {
    if(row>1 && col===6) return {setValues(){throw new Error('Sheets unavailable')}};
    return original.call(this,row,col,...rest);
  };
  assert.equal(complete(h,id).status,'error'); assert.equal(profile(h).balance,0);
  h.sheets.ToDo.getRange = original;
  assert.equal(complete(h,id).award.stars,5);
});
test('shared task preserves first reward recipient if earning fails before append', () => {
  const h = harness(), id = activity(h,'task','Everyone');
  const ledger = h.c.rewardSheet_(h.ss,'RewardLedger',['ID','Member','Kind','Stars','Source','At']);
  const append = ledger.appendRow;
  ledger.appendRow = ()=>{throw new Error('Before append')};
  assert.equal(complete(h,id).status,'error'); assert.equal(h.sheets.ToDo.rows[1][5],'Done');
  ledger.appendRow = append;
  assert.equal(complete(h,id,sibling).award.member,'Mikaela');
  assert.equal(profile(h).balance,5); assert.equal(profile(h,'Meaghan').balance,0);
});

test('parents save custom habit stars together, preserving task rules and retry safety',()=>{
  const h=harness(), task=activity(h), own=activity(h,'habit'), shared=activity(h,'habit','Everyone');
  const request={note:'set_habit_rewards',rules:[{source_id:own,stars:7},{source_id:shared,stars:0}]};
  assert.equal(h.write(request).status,'ok');assert.equal(h.write(request).status,'ok');
  assert.equal(log(h,own).award.stars,7);assert.equal(log(h,shared).award.stars,0);assert.equal(complete(h,task).award.stars,5);
  assert.equal(h.sheets.RewardRules.rows.length,4);
});
test('habit star batches reject children and invalid rows before changing any rule',()=>{
  const h=harness(), id=activity(h,'habit');
  assert.equal(h.write({note:'set_habit_rewards',rules:[{source_id:id,stars:7}]},child).status,'error');
  for(const stars of [-1,101,1.5,'7',null]) assert.equal(h.write({note:'set_habit_rewards',rules:[{source_id:id,stars:stars}]}).status,'error');
  assert.equal(h.write({note:'set_habit_rewards',rules:[{source_id:id,stars:7},{source_id:'missing',stars:3}]}).status,'error');
  assert.equal(log(h,id).award.stars,5);
});
test('backend child reads expose only own and shared habits and own logs',()=>{
  const h=harness(), own=activity(h,'habit'), other=activity(h,'habit','Meaghan'), shared=activity(h,'habit','Everyone');
  log(h,own);log(h,other,{},sibling);
  const ids=Array.from(h.c.getHabits(h.ss,child),x=>x.id);
  assert.ok(ids.includes(own));assert.ok(ids.includes(shared));assert.ok(!ids.includes(other));
  assert.ok(h.c.getHabitLogs(h.ss,child).every(x=>x.member==='Mikaela'));
  const events=[{tags:['Mikaela']},{tags:['Meaghan']},{tags:['Family']},{tags:[]}];
  assert.equal(h.c.memberEvents_(events,child).length,2);assert.equal(h.c.memberEvents_(events,'marcuswongjw@gmail.com').length,4);
});

test('new wardrobe items spend stars once, stay owned on retry, and can be equipped',()=>{
 const h=harness();for(let i=0;i<20;i++)complete(h,activity(h));
 const items=['sunhat','scarf','crown','flower','cape','party-hat'];
 for(const itemId of items){
  const item=h.c.REWARD_ITEMS_.find(i=>i.id===itemId);assert.ok(item);
  const balance=profile(h).balance;
  assert.equal(h.write({note:'buy_reward_item',item_id:itemId},child).status,'ok');
  assert.equal(profile(h).balance,balance-item.cost);
  assert.equal(h.write({note:'buy_reward_item',item_id:itemId},child).status,'ok');
  assert.equal(profile(h).balance,balance-item.cost);
  assert.equal(h.write({note:'save_companion',species:'fox',companion_name:'Pip',equipped:itemId},child).status,'ok');
  assert.equal(profile(h).equipped,itemId);assert.ok(profile(h).owned.includes(itemId));
 }
});

test('new companions and life jacket retain member ownership and spending rules',()=>{
 const h=harness();for(let i=0;i<3;i++)complete(h,activity(h));
 assert.equal(h.write({note:'buy_reward_item',item_id:'life-jacket'},child).status,'ok');
 assert.equal(profile(h).balance,3);assert.equal(profile(h,'Meaghan').balance,0);
 for(const species of ['turtle','dolphin','penguin','otter']){assert.equal(h.write({note:'save_companion',species,companion_name:'Sunny',equipped:'life-jacket'},child).status,'ok');assert.equal(profile(h).species,species);assert.equal(profile(h).equipped,'life-jacket');assert.notEqual(profile(h,'Meaghan').species,species);}
 assert.equal(h.write({note:'save_companion',species:'dolphin',companion_name:'Sunny',equipped:'life-jacket'},sibling).status,'error');
});
test('family goal unlocks at its exact threshold and purchases preserve progress',()=>{
 const h=harness();for(let i=0;i<7;i++)complete(h,activity(h));assert.equal(h.c.getRewards_(h.ss).family.unlocked,false);
 complete(h,activity(h));assert.equal(h.c.getRewards_(h.ss).family.unlocked,true);
 assert.equal(h.write({note:'buy_reward_item',item_id:'life-jacket'},child).status,'ok');
 assert.equal(h.c.getRewards_(h.ss).family.earned,40);assert.equal(h.c.getRewards_(h.ss).family.unlocked,true);
});

test('characters can wear multiple accessories in different slots including soft toy companions and swap within the same slot',()=>{
 const h=harness();for(let i=0;i<24;i++)complete(h,activity(h));
 for(const itemId of ['glasses','life-jacket','sunhat','crown','backpack','plush-dog','plush-cat','plush-dino']){
  assert.equal(h.write({note:'buy_reward_item',item_id:itemId},child).status,'ok');
 }
 // Equip glasses (eyes) + life-jacket (body) + plush-dog (companion) together
 assert.equal(h.write({note:'save_companion',species:'otter',companion_name:'Pip',equipped:'glasses,life-jacket,plush-dog'},child).status,'ok');
 assert.deepEqual(Array.from(profile(h).equippedItems),['glasses','life-jacket','plush-dog']);
 assert.equal(profile(h).equipped,'glasses,life-jacket,plush-dog');

 // Passing two items of the same slot (sunhat + crown, or plush-dog + plush-dino) deduplicates to the latest in that slot while preserving other slots
 assert.equal(h.write({note:'save_companion',species:'otter',companion_name:'Pip',equipped:'glasses,life-jacket,sunhat,crown,plush-dog,plush-dino'},child).status,'ok');
 assert.deepEqual(Array.from(profile(h).equippedItems),['glasses','life-jacket','crown','plush-dino']);

 // Reject unowned item in multi-item list
 assert.equal(h.write({note:'save_companion',species:'otter',companion_name:'Pip',equipped:'glasses,cape'},child).status,'error');

 // Verify frontend toggle helper and SVG rendering include all equipped items and soft toys
 const ctx={window:{},escapeHtml:s=>String(s??''),data:{rewards:h.c.getRewards_(h.ss)},user:'Mikaela',isAdultUser:false};
 vm.createContext(ctx);
 vm.runInContext(fs.readFileSync('js/rewards-art.js','utf8'),ctx);
 vm.runInContext(fs.readFileSync('js/rewards.js','utf8'),ctx);
 const svg=ctx.rewardCompanionSVG({species:'otter',equipped:'glasses,life-jacket,plush-dino'});
 assert.ok(svg.includes('#E6A45D')); // life-jacket fill
 assert.ok(svg.includes('r="16"'));  // glasses lens frame
 assert.ok(svg.includes('reward-plush-dino')); // soft toy dinosaur
 assert.equal(ctx.rewardToggleEquipped({equipped:'glasses,life-jacket',owned:['glasses','life-jacket','sunhat']},'sunhat'),'glasses,life-jacket,sunhat');
 assert.equal(ctx.rewardToggleEquipped({equipped:'glasses,life-jacket,sunhat',owned:['glasses','life-jacket','sunhat','crown']},'crown'),'glasses,life-jacket,crown');
 assert.equal(ctx.rewardToggleEquipped({equipped:'glasses,life-jacket,plush-dog',owned:['glasses','life-jacket','plush-dog','plush-cat']},'plush-cat'),'glasses,life-jacket,plush-cat');
 assert.equal(ctx.rewardToggleEquipped({equipped:'glasses,life-jacket',owned:['glasses','life-jacket']},'glasses'),'life-jacket');
});

test('shared family goals render greyed out when selected and in full colour cumulatively once unlocked',()=>{
 const h=harness();
 const ctx={window:{},escapeHtml:s=>String(s??''),data:{rewards:h.c.getRewards_(h.ss)},user:'Marcus',isAdultUser:true};
 vm.createContext(ctx);
 vm.runInContext(fs.readFileSync('js/rewards-art.js','utf8'),ctx);
 vm.runInContext(fs.readFileSync('js/rewards.js','utf8'),ctx);

 // At 0 stars, garden is selected and appears greyed out on the house
 let family=h.c.getRewards_(h.ss).family;
 assert.deepEqual(Array.from(family.unlockedGoals),[]);
 let svg=ctx.rewardGoalArt(family);
 assert.ok(svg.includes('reward-home-scene'));
 assert.ok(svg.includes('home-layer-garden is-locked'));
 assert.ok(svg.includes('filter:grayscale(1)'));

 // Earn 80 stars and select picnic -> garden (40) and reading (80) are unlocked in colour, picnic (120) appears greyed out
 for(let i=0;i<16;i++)complete(h,activity(h));
 assert.equal(h.write({note:'set_family_goal',goal_id:'picnic'}).status,'ok');
 family=h.c.getRewards_(h.ss).family;
 assert.equal(family.earned,80);
 assert.deepEqual(Array.from(family.unlockedGoals),['garden','reading']);
 svg=ctx.rewardGoalArt(family);
 assert.ok(svg.includes('home-layer-garden is-unlocked'));
 assert.ok(svg.includes('home-layer-reading is-unlocked'));
 assert.ok(svg.includes('home-layer-picnic is-locked'));

 // Earn 40 more stars (120 total) -> garden, reading, and picnic are all unlocked in full colour on the same house
 for(let i=0;i<8;i++)complete(h,activity(h));
 family=h.c.getRewards_(h.ss).family;
 assert.equal(family.earned,120);
 assert.deepEqual(Array.from(family.unlockedGoals),['garden','reading','picnic']);
 svg=ctx.rewardGoalArt(family);
 assert.ok(svg.includes('home-layer-garden is-unlocked'));
 assert.ok(svg.includes('home-layer-reading is-unlocked'));
 assert.ok(svg.includes('home-layer-picnic is-unlocked'));
});

test('wardrobe groups by item type by default and supports filtering and sorting by stars',()=>{
 const h=harness();
 const ctx={window:{},escapeHtml:s=>String(s??''),data:{rewards:h.c.getRewards_(h.ss)},user:'Mikaela',isAdultUser:false};
 vm.createContext(ctx);
 vm.runInContext(fs.readFileSync('js/rewards-art.js','utf8'),ctx);
 vm.runInContext(fs.readFileSync('js/rewards.js','utf8'),ctx);
 const p={member:'Mikaela',species:'fox',name:'Pip',balance:10,owned:['glasses'],equipped:'glasses'};

 // Default view: grouped by item type (Headwear, Eyewear, Outfits, Back gear, Soft toy companions)
 const groupedHtml=ctx.rewardWardrobeHTML(p,['glasses'],false);
 assert.ok(groupedHtml.includes('reward-wardrobe-group'));
 assert.ok(groupedHtml.includes('<h4>Headwear</h4>'));
 assert.ok(groupedHtml.includes('<h4>Eyewear</h4>'));
 assert.ok(groupedHtml.includes('<h4>Outfits</h4>'));
 assert.ok(groupedHtml.includes('<h4>Back gear</h4>'));
 assert.ok(groupedHtml.includes('<h4>Soft toy companions</h4>'));

 // Sort by stars ascending: cheapest item (glasses, 5 stars) comes before flower (6 stars) and crown (20 stars) comes last
 vm.runInContext(`rewardWardrobeSort = 'stars-asc';`,ctx);
 const ascHtml=ctx.rewardWardrobeHTML(p,['glasses'],false);
 assert.ok(!ascHtml.includes('reward-wardrobe-group-hdr'));
 const ascIds=[...ascHtml.matchAll(/data-accessory="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ascIds[0],'glasses');
 assert.equal(ascIds[1],'flower');
 assert.equal(ascIds[ascIds.length-1],'crown');

 // Sort by stars descending: crown (20 stars) comes first
 vm.runInContext(`rewardWardrobeSort = 'stars-desc';`,ctx);
 const descHtml=ctx.rewardWardrobeHTML(p,['glasses'],false);
 const descIds=[...descHtml.matchAll(/data-accessory="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(descIds[0],'crown');
 assert.equal(descIds[descIds.length-1],'glasses');

 // Filter by companion slot: only the 3 soft toys are shown
 vm.runInContext(`rewardWardrobeFilter = 'companion'; rewardWardrobeSort = 'stars-asc';`,ctx);
 const companionHtml=ctx.rewardWardrobeHTML(p,['glasses'],false);
 const companionIds=[...companionHtml.matchAll(/data-accessory="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(companionIds,['plush-cat','plush-dog','plush-dino']);
});


