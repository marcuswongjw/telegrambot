const REWARD_SLOT_ORDER = ['head', 'eyes', 'body', 'back', 'companion'];
let rewardWardrobeFilter = 'all';
let rewardWardrobeSort = 'type';
function rewardGoalArt(family) {
  return rewardHomeSVG(family || false);
}
function rewardItemSlot(item) {
  return item?.slot || REWARD_ITEM_SLOTS[item?.id] || 'accessory';
}
function rewardSlotLabel(slot) {
  return { head: 'Headwear', eyes: 'Eyewear', body: 'Outfit', back: 'Back', companion: 'Soft toy' }[slot] || 'Accessory';
}
function rewardSlotGroupTitle(slot) {
  return { head: 'Headwear', eyes: 'Eyewear', body: 'Outfits', back: 'Back gear', companion: 'Soft toy companions' }[slot] || 'Accessories';
}
function rewardShopCardHTML(item, p, currentEquipped, saving) {
  const owned = p.owned.includes(item.id), wearing = currentEquipped.includes(item.id), pending = rewardPending.has(item.id), canBuy = p.balance >= item.cost;
  const slot = rewardItemSlot(item);
  const previewEquipped = wearing ? currentEquipped.join(',') : rewardEquippedList({ equipped: [...currentEquipped, item.id] }).join(',');
  return `<article class="reward-shop-item">${rewardCompanionSVG({ ...p, equipped: previewEquipped }, 'small')}<span class="reward-slot-badge">${escapeHtml(rewardSlotLabel(slot))}</span><h4>${escapeHtml(item.name)}</h4><p>${escapeHtml(item.description)}</p>
    <button class="btn ${wearing ? 'btn-g' : owned ? 'btn-s' : 'btn-p'} btn-sm" type="button" data-accessory="${item.id}" ${pending || (owned && saving) || (!owned && !canBuy) ? 'disabled' : ''}>${pending ? 'Saving…' : wearing ? 'Wearing · Take off' : owned ? 'Wear it' : 'Unlock · ★ ' + item.cost}</button>
    ${!owned && !canBuy ? `<small>${item.cost - p.balance} more stars to go</small>` : '<small>' + (wearing ? 'Currently worn' : owned ? 'Yours to keep' : 'One-time unlock') + '</small>'}
  </article>`;
}
function rewardWardrobeHTML(p, currentEquipped, saving) {
  const catalog = data.rewards?.catalog || [];
  const filters = [
    { id: 'all', label: 'All' },
    { id: 'owned', label: `Unlocked (${p.owned.length})` },
    { id: 'head', label: 'Headwear' },
    { id: 'eyes', label: 'Eyewear' },
    { id: 'body', label: 'Outfits' },
    { id: 'back', label: 'Back gear' },
    { id: 'companion', label: 'Soft toys' }
  ];
  const filtered = catalog.filter(item => {
    if (rewardWardrobeFilter === 'all') return true;
    if (rewardWardrobeFilter === 'owned') return p.owned.includes(item.id);
    return rewardItemSlot(item) === rewardWardrobeFilter;
  });
  const sorted = [...filtered].sort((a, b) => {
    if (rewardWardrobeSort === 'stars-asc') return a.cost - b.cost || a.name.localeCompare(b.name);
    if (rewardWardrobeSort === 'stars-desc') return b.cost - a.cost || a.name.localeCompare(b.name);
    if (rewardWardrobeSort === 'owned') return (Number(p.owned.includes(b.id)) - Number(p.owned.includes(a.id))) || a.cost - b.cost || a.name.localeCompare(b.name);
    const slotDiff = REWARD_SLOT_ORDER.indexOf(rewardItemSlot(a)) - REWARD_SLOT_ORDER.indexOf(rewardItemSlot(b));
    return (slotDiff !== 0 ? slotDiff : a.cost - b.cost) || a.name.localeCompare(b.name);
  });
  const showGroups = rewardWardrobeSort === 'type' && (rewardWardrobeFilter === 'all' || rewardWardrobeFilter === 'owned');
  let contentHTML = '';
  if (!sorted.length) {
    contentHTML = `<p class="reward-muted reward-wardrobe-empty">${rewardWardrobeFilter === 'owned' ? 'No unlocked items yet. Complete habits and tasks to earn stars for your first piece!' : 'No items match this filter.'}</p>`;
  } else if (showGroups) {
    const groups = REWARD_SLOT_ORDER.map(slot => ({
      slot,
      title: rewardSlotGroupTitle(slot),
      items: sorted.filter(item => rewardItemSlot(item) === slot)
    })).filter(g => g.items.length > 0);
    contentHTML = groups.map(g => `<div class="reward-wardrobe-group">
      <div class="reward-wardrobe-group-hdr"><h4>${escapeHtml(g.title)}</h4><span>${g.items.length} ${g.items.length === 1 ? 'item' : 'items'}</span></div>
      <div class="reward-shop-grid">${g.items.map(item => rewardShopCardHTML(item, p, currentEquipped, saving)).join('')}</div>
    </div>`).join('');
  } else {
    contentHTML = `<div class="reward-shop-grid">${sorted.map(item => rewardShopCardHTML(item, p, currentEquipped, saving)).join('')}</div>`;
  }
  return `<div class="reward-wardrobe-controls">
    <div class="reward-filter-pills" role="group" aria-label="Filter wardrobe items">${filters.map(f => `<button type="button" class="activity-pill ${rewardWardrobeFilter === f.id ? 'active' : ''}" data-wardrobe-filter="${f.id}" aria-pressed="${rewardWardrobeFilter === f.id}">${escapeHtml(f.label)}</button>`).join('')}</div>
    <label class="reward-wardrobe-sort"><span>Sort by</span><select id="reward-wardrobe-sort" aria-label="Sort wardrobe items">
      <option value="type" ${rewardWardrobeSort === 'type' ? 'selected' : ''}>Item type (★ low to high)</option>
      <option value="stars-asc" ${rewardWardrobeSort === 'stars-asc' ? 'selected' : ''}>Stars: Low to high</option>
      <option value="stars-desc" ${rewardWardrobeSort === 'stars-desc' ? 'selected' : ''}>Stars: High to low</option>
      <option value="owned" ${rewardWardrobeSort === 'owned' ? 'selected' : ''}>Unlocked first</option>
    </select></label>
  </div>${contentHTML}`;
}
function rewardToggleEquipped(profile, itemId) {
  const current = rewardEquippedList(profile);
  if (current.includes(itemId)) return current.filter(id => id !== itemId).join(',');
  return rewardEquippedList({ equipped: [...current, itemId] }).join(',');
}
/* Companions, accessory collection and a cooperative family goal. */
const rewardPending = new Set();
const rewardChecking = new Set();
const rewardHabitDrafts = new Map();
let rewardCelebrationTimer;
let rewardLoadState = { loading:false, error:'' };
function setRewardLoadState(loading,error='') {
  rewardLoadState={loading,error};
  if(['rewards','reward-admin'].includes(section))renderRewards();if(section==='companions')renderCompanionGallery();
}
function rewardProfile() { return data.rewards?.members?.find(p => p.member === user); }
function rewardStars(type, id) { return data.rewards?.rules?.find(r => r.type === type && r.sourceId === id)?.stars || 0; }
function rewardBadge(type, id) {
  const stars = rewardStars(type, id);
  return stars ? `<span class="reward-star-badge" aria-label="${stars} stars on completion">★ ${stars}</span>` : '';
}
function renderRewardHome() {
  const root = document.getElementById('reward-home');
  const profile = rewardProfile();
  if (!root) return;
  if (!profile) { root.innerHTML = ''; return; }
  const family = data.rewards.family;
  const progress = Math.min(100, Math.round(family.earned / family.goal * 100));
  root.innerHTML = `<section class="reward-welcome" aria-label="Your companion and family home">
    <div class="reward-welcome-person"><button type="button" class="reward-hello" aria-label="Say hello to ${escapeHtml(profile.name)}">${rewardCompanionSVG(profile)}</button>
      <div><span class="reward-eyebrow">SMALL WINS, BIG HEART</span><h2>${escapeHtml(profile.name)} is cheering you on.</h2>
      <p>${isAdultUser ? 'A few little wins. A happier family nest.' : 'One small step at a time. You’ve got this.'}</p>
      <button class="btn btn-s btn-sm reward-open" type="button">★ ${profile.balance} stars · Visit companions</button></div></div>
    <div class="reward-home-preview">${rewardGoalArt(family)}<div class="reward-goal-caption"><strong>${family.unlocked ? 'We reached our goal!' : escapeHtml(family.name || 'Our family garden')}</strong><span>${family.unlocked ? 'Everyone helped add this to our family home.' : family.earned + ' / ' + family.goal + ' stars earned together'}</span></div>
      <div class="reward-progress" role="progressbar" aria-label="Family goal progress" aria-valuenow="${Math.min(family.goal, family.earned)}" aria-valuemin="0" aria-valuemax="${family.goal}"><span style="width:${progress}%"></span></div></div>
  </section>`;
  root.querySelector('.reward-open').addEventListener('click', () => goTo('rewards'));
  root.querySelector('.reward-hello').addEventListener('click', e => rewardAnimate(e.currentTarget));
}
function rewardAnimate(root) {
  root.classList.remove('reward-happy'); void root.offsetWidth;
  root.classList.add('reward-happy');
  root.addEventListener('animationend', () => root.classList.remove('reward-happy'), { once: true });
}
function applyRewardResult(result, celebrate = true) {
  if (result.rewards) data.rewards = result.rewards;
  renderRewardHome();
  if (['rewards','reward-admin'].includes(section)) renderRewards();
  if(section==='companions')renderCompanionGallery();
  if (celebrate && (result.log || result.award)) document.querySelectorAll('#reward-home .reward-hello, #rewards-container .reward-hero-art').forEach(rewardAnimate);
  if (!celebrate || !result.award?.stars) return;
  const { stars, member } = result.award;
  const message = `${member === user ? 'You earned' : member + ' earned'} ${stars} ${stars === 1 ? 'star' : 'stars'}! A little step for our family nest.`;
  const notice = document.getElementById('reward-celebration');
  notice.textContent = message; notice.hidden = false;
  clearTimeout(rewardCelebrationTimer);
  rewardCelebrationTimer = setTimeout(() => { notice.hidden = true; }, 4500);
}
function resetRewards() {
  rewardHabitDrafts.clear();
  rewardPending.clear();
  rewardChecking.clear();
  rewardWardrobeFilter = 'all';
  rewardWardrobeSort = 'type';
  rewardLoadState={loading:false,error:''};
  clearTimeout(rewardCelebrationTimer);
  document.getElementById('reward-celebration').hidden = true;
  document.getElementById('reward-home').innerHTML = '';
  document.getElementById('rewards-container').innerHTML = '';
  for(const id of ['companion-gallery','reward-admin-container']){const el=document.getElementById(id);if(el)el.innerHTML='';}
}
function habitRewardSaveMatches(payload,result){
  return result?.status==='ok'&&Array.isArray(result.rewards?.rules)&&payload.rules.every(rule=>result.rewards.rules.some(saved=>saved.type==='habit'&&saved.sourceId===rule.source_id&&saved.stars===rule.stars));
}
async function rewardMutation(key, payload, success) {
  if (rewardPending.has(key)) return;
  const account = currentUserEmail, generation=sessionGeneration;
  const active=()=>account===currentUserEmail&&generation===sessionGeneration;
  rewardPending.add(key);
  renderRewards();
  try {
    let result = await gPost(payload);
    if (!active()) return;
    if ((!result || result.status !== 'ok') && key === 'habit-rules') {
      rewardChecking.add(key);renderRewards();
      const checked=await gasRequest({action:'get_rewards'});
      if(!active())return;
      if(habitRewardSaveMatches(payload,checked))result=checked;
    }
    if (!result || result.status !== 'ok') { showError('Save was not confirmed. Your star choices are still here. Please try saving again.'); return; }
    if (key === 'habit-rules') rewardHabitDrafts.clear();
    applyRewardResult(result, false);
    toast(success);
  } catch (error) {
    if (active()) showError("Could not save. Try again when connected.");
  } finally {
    if(active()){rewardChecking.delete(key);rewardPending.delete(key);if(['rewards','reward-admin'].includes(section))renderRewards();if(section==='companions')renderCompanionGallery();}
  }
}
function renderRewards() {
  const admin=section==='reward-admin';
  const root = document.getElementById(admin?'reward-admin-container':'rewards-container'); if (!root) return;
  if(admin&&!isAdultUser){root.innerHTML='';return;}
  const p = rewardProfile();
  if (!p) {
    const loading=rewardLoadState.loading;
    const message=loading?'Loading your companions…':rewardLoadState.error||'Your companion data has not loaded yet. Please try again.';
    root.innerHTML=`<div class="empty" role="${loading?'status':'alert'}" aria-live="polite"><p>${escapeHtml(message)}</p>${loading?'':'<button type="button" class="btn btn-p" id="reward-retry">Try again</button>'}</div>`;
    root.querySelector('#reward-retry')?.addEventListener('click',()=>loadData());
    return;
  }
  const family = data.rewards.family;
  const saving = rewardPending.has('profile');
  const currentEquipped = rewardEquippedList(p);
  root.innerHTML = `<div class="reward-page-heading"><div><span class="reward-eyebrow">OUR LITTLE NEST</span><h2>Companions & stars</h2><p>Celebrate the small things. Build something together.</p></div><span class="reward-wallet">★ ${p.balance}<small>your stars</small></span></div>
    <section class="reward-hero"><div class="reward-hero-art">${rewardCompanionSVG(p)}</div><div><h3>Meet ${escapeHtml(p.name)}</h3><p>${p.earned ? p.earned + ' stars earned through little everyday wins.' : 'Your companion is ready to share your first little win.'}</p>
      <p class="reward-muted">Stars unlock accessories. Every star earned also grows your family nest.</p></div></section>
    <div class="companion-page-links"><button class="btn btn-s" onclick="goTo('companions')">Visit family companions</button>${isAdultUser?'<button class="btn btn-s" onclick="goTo(\'reward-admin\')">Reward settings</button>':''}</div>
    <section class="reward-profile-settings"><h3>Make your companion yours</h3>
      <form id="reward-profile-form"><fieldset ${saving ? 'disabled' : ''}>
        <div class="reward-species">${(data.rewards.species || ['fox', 'rabbit', 'bear', 'cat']).map(species => `<label class="reward-species-option"><input type="radio" name="reward-species" value="${species}" ${species === p.species ? 'checked' : ''}>${rewardCompanionSVG({ species, name: species, equipped: '' }, 'small')}<span>${species[0].toUpperCase() + species.slice(1)}</span></label>`).join('')}</div>
        <div class="reward-profile-actions"><label>Companion name<input id="reward-name" maxlength="24" required value="${escapeHtml(p.name)}"></label><button type="submit" class="btn btn-p">${saving ? 'Saving…' : 'Save companion'}</button></div>
      </fieldset></form>
    </section>
    <section class="reward-collection"><div class="reward-section-heading"><h3>A little wardrobe</h3><p>Earn, choose, collect. Mix items across headwear, glasses, outfits, back gear, and soft toy companions.</p></div>
      ${rewardWardrobeHTML(p, currentEquipped, saving)}
      ${currentEquipped.length ? `<button type="button" class="btn btn-s btn-sm" id="reward-remove-accessory" ${saving ? 'disabled' : ''}>${currentEquipped.length > 1 ? 'Take all accessories off' : 'Take accessory off'}</button>` : ''}
    </section>
    <section class="reward-family"><div><span class="reward-eyebrow">EVERYONE CONTRIBUTES</span><h3>${escapeHtml(family.name || 'Our family garden')}</h3><p>${family.unlocked ? 'You reached this goal together! Every shared goal adds a permanent touch to our family home.' : 'Earn ' + family.goal + ' stars together to add this to our family home.'}</p><p class="reward-muted">Spending your stars keeps the family progress growing.</p></div>${rewardGoalArt(family)}
      <div class="reward-family-members">${data.rewards.members.map(m => `<div>${rewardCompanionSVG(m, 'small')}<strong>${escapeHtml(m.member)}</strong><span>${m.earned} stars contributed</span></div>`).join('')}</div>
      <div class="reward-progress" role="progressbar" aria-label="Family goal progress" aria-valuenow="${Math.min(family.goal, family.earned)}" aria-valuemin="0" aria-valuemax="${family.goal}"><span style="width:${Math.min(100, family.earned / family.goal * 100)}%"></span></div><p class="reward-muted">${family.earned} / ${family.goal} stars earned together</p>
    </section>
    <p class="reward-footnote">One reward per task, or per habit each day. Older habit entries can be recorded but earn no stars. Earned stars and accessories stay with you when a log is removed.</p>`;
  if(admin)root.innerHTML=`<div class="reward-page-heading"><div><span class="reward-eyebrow">PARENT CONTROLS</span><h2>Reward settings</h2><p>Choose stars for everyday activities and the next family goal.</p></div></div><button class="btn btn-s" onclick="goTo('rewards')">Back to companions</button>${rewardHabitRulesHTML()}    ${isAdultUser ? `<section class="reward-rule-settings"><h3>Our next family goal</h3><p class="reward-muted">Each shared milestone permanently adds a new detail to our family home illustration (shown greyed out until unlocked). Earned stars carry forward; choosing a goal does not spend them.</p><div id="family-goal-preview" class="reward-home-preview" style="margin:12px 0;max-width:460px;">${rewardGoalArt(family)}</div><form id="family-goal-form"><label for="family-goal">Choose a goal</label><select id="family-goal">${(data.rewards.goals||[]).map(g=>`<option value="${g.id}" ${family.goalId===g.id?'selected':''}>${g.emoji} ${escapeHtml(g.name)} · ${g.stars} stars${family.earned>=g.stars?' (✓ Unlocked)':''}</option>`).join('')}</select><button class="btn btn-p" ${rewardPending.has('family-goal')?'disabled':''}>Save family goal</button></form></section>` : ''}
${rewardRulesHTML()}`;
  root.querySelector('#family-goal')?.addEventListener('change', e => {
    const preview = root.querySelector('#family-goal-preview');
    const chosenGoal = (data.rewards.goals || []).find(g => g.id === e.target.value);
    if (preview && chosenGoal) preview.innerHTML = rewardGoalArt({ ...family, goalId: chosenGoal.id, goal: chosenGoal.stars, unlocked: family.earned >= chosenGoal.stars });
  });
  root.querySelector('#family-goal-form')?.addEventListener('submit', e => {e.preventDefault();rewardMutation('family-goal',{note:'set_family_goal',goal_id:root.querySelector('#family-goal').value},'Family goal updated.');});
  root.querySelector('#reward-profile-form')?.addEventListener('submit', e => {
    e.preventDefault();
    const species = root.querySelector('[name="reward-species"]:checked').value;
    const name = root.querySelector('#reward-name').value.trim();
    if (!name) return showError('Give your companion a name.');
    rewardMutation('profile', { note: 'save_companion', species, companion_name: name, equipped: p.equipped }, 'Your companion is ready.');
  });
  root.querySelectorAll('[data-wardrobe-filter]').forEach(btn => btn.addEventListener('click', () => {
    rewardWardrobeFilter = btn.dataset.wardrobeFilter || 'all';
    renderRewards();
  }));
  root.querySelector('#reward-wardrobe-sort')?.addEventListener('change', e => {
    rewardWardrobeSort = e.target.value || 'type';
    renderRewards();
  });
  root.querySelectorAll('[data-accessory]').forEach(button => button.addEventListener('click', () => {
    const id = button.dataset.accessory;
    if (p.owned.includes(id)) {
      const nextEquipped = rewardToggleEquipped(p, id);
      const removing = currentEquipped.includes(id);
      rewardMutation('profile', { note: 'save_companion', species: p.species, companion_name: p.name, equipped: nextEquipped }, removing ? 'Accessory put away.' : 'Looking lovely!');
    } else {
      rewardMutation(id, { note: 'buy_reward_item', item_id: id }, 'Accessory unlocked. Choose “Wear it” to try it on.');
    }
  }));
  root.querySelector('#reward-remove-accessory')?.addEventListener('click', () => rewardMutation('profile', { note: 'save_companion', species: p.species, companion_name: p.name, equipped: '' }, 'Accessory put away.'));

  root.querySelectorAll('[data-habit-stars]').forEach(input => input.addEventListener('input', () => {
    rewardHabitDrafts.set(currentUserEmail + ':' + input.dataset.habitStars, input.value);
  }));
  root.querySelector('#reward-habit-form')?.addEventListener('submit', e => {
    e.preventDefault();
    const rules = Array.from(root.querySelectorAll('[data-habit-stars]')).map(input => ({source_id:input.dataset.habitStars,stars:Number(input.value)}));
    rewardMutation('habit-rules', {note:'set_habit_rewards',rules}, 'Habit stars saved.');
  });
  root.querySelector('#reward-rule-type')?.addEventListener('change', rewardRuleOptions);
  root.querySelector('#reward-rule-source')?.addEventListener('change', rewardRuleValue);
  root.querySelector('#reward-rule-form')?.addEventListener('submit', e => {
    e.preventDefault();
    const type = v('reward-rule-type'), id = v('reward-rule-source');
    if (!id) return showError('Choose a task or habit first.');
    rewardMutation('rule', { note: 'set_reward_rule', source_type: type, source_id: id, stars: Number(v('reward-rule-stars')) }, 'Star reward saved.');
  });
  if (admin && isAdultUser) rewardRuleOptions();
}
function rewardHabitRulesHTML() {
  const habits = data.habits || [];
  return `<section class="reward-habit-settings"><h3>Stars for every habit</h3><p class="reward-muted">Choose the stars each family member earns on a scheduled habit day. Set 0 to turn its reward off.</p>
    ${habits.length ? `<form id="reward-habit-form"><fieldset ${rewardPending.has('habit-rules') ? 'disabled' : ''}>
      <div class="reward-habit-list">${habits.map(h => `<div class="reward-habit-row"><div><strong>${escapeHtml(h.habit)}</strong><small>${escapeHtml(habitMembers(h).join(', '))} · ${escapeHtml(habitScheduleLabel(h))}${h.state&&h.state!=='active'?' · '+escapeHtml(h.state):''}</small></div>
        <label>Stars<input type="number" data-habit-stars="${escapeHtml(h.id)}" value="${escapeHtml(rewardHabitDrafts.get(currentUserEmail + ':' + h.id) ?? rewardStars('habit',h.id))}" min="0" max="100" step="1" required aria-label="Stars for ${escapeHtml(h.habit)} (${escapeHtml(habitMembers(h).join(', '))})"></label></div>`).join('')}</div>
      <div class="reward-habit-save"><button type="submit" class="btn btn-p">${rewardChecking.has('habit-rules') ? 'Checking save…' : rewardPending.has('habit-rules') ? 'Saving…' : 'Save habit stars'}</button><small>Whole numbers from 0 to 100. Earned once per member each day.</small></div>
    </fieldset></form>` : '<p class="reward-muted">Add a habit in Habits to choose its star reward here.</p>'}
  </section>`;
}
function rewardRulesHTML() {
  return `<section class="reward-rule-settings"><h3>Task rewards</h3><p class="reward-muted">Tasks earn stars once. Choose an open task and its reward.</p>
    <form id="reward-rule-form"><fieldset ${rewardPending.has('rule') ? 'disabled' : ''}><div class="reward-rule-fields">
      <input type="hidden" id="reward-rule-type" value="task">
      <label>Task<select id="reward-rule-source"></select></label>
      <label>Reward<select id="reward-rule-stars"><option value="0">No stars</option><option value="1">★ 1 star</option><option value="3">★ 3 stars</option><option value="5">★ 5 stars</option></select></label>
      <button type="submit" class="btn btn-p">${rewardPending.has('rule') ? 'Saving…' : 'Save reward'}</button></div></fieldset></form>
    <p class="reward-muted">Asking for help never costs stars.</p></section>`;
}
function rewardRuleOptions() {
  const type = v('reward-rule-type');
  const select = document.getElementById('reward-rule-source');
  const sources = type === 'habit' ? (data.habits || []).map(h => ({ id: h.id, title: h.habit, member: h.member })) : (data.todos || []).map(t => ({ id: t.id, title: t.task, member: t.assignee }));
  select.innerHTML = '<option value="">Choose an activity</option>' + sources.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.title)} · ${escapeHtml(s.member)}</option>`).join('');
  rewardRuleValue();
}
function rewardRuleValue() { document.getElementById('reward-rule-stars').value = String(rewardStars(v('reward-rule-type'), v('reward-rule-source'))); }

function renderCompanionGallery(){
 const root=document.getElementById('companion-gallery');if(!root)return;
 const members=data.rewards?.members||[];
 root.innerHTML=`<div class="reward-page-heading"><div><span class="reward-eyebrow">OUR FAMILY FRIENDS</span><h2>Family companions</h2><p>Visit everyone’s companion and see their latest look.</p></div></div><button class="btn btn-s" onclick="goTo('rewards')">Dress my companion</button>
 <div class="companion-gallery-grid">${members.map(p=>{const worn=rewardEquippedList(p).map(id=>data.rewards.catalog?.find(i=>i.id===id)?.name).filter(Boolean).join(', ');return `<article class="companion-visit-card"><span class="reward-eyebrow">${escapeHtml(p.member)}</span><button class="companion-greeting" aria-label="Say hello to ${escapeHtml(p.member)}’s companion ${escapeHtml(p.name)}">${rewardCompanionSVG(p)}</button><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.species)}${worn?' · '+escapeHtml(worn):''}</p><small>${p.member===user?'Your companion':'Say hello with a tap'}</small></article>`;}).join('')||'<div class="empty">Companions haven’t loaded yet. <button class="btn btn-s" onclick="loadData()">Try again</button></div>'}</div>`;
 root.querySelectorAll('.companion-greeting').forEach(button=>button.addEventListener('click',()=>rewardAnimate(button)));
}
