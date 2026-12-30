let state = {};
let selectedDuration = 10;
let selectedDisasterId = (typeof DISASTERS !== 'undefined' && DISASTERS.length > 0) ? DISASTERS[0].id : 'freeze';

function initDisasterSelector() {
  const container = document.getElementById('disaster-selector');
  if (!container || typeof DISASTERS === 'undefined') return;
  container.innerHTML = DISASTERS.map(d => {
    const active = d.id === selectedDisasterId;
    return `<button type="button" onclick="selectDisaster('${d.id}')" data-disaster="${d.id}" class="disaster-btn py-2.5 px-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition text-left ${active ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300' : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/50'}">${d.name}</button>`;
  }).join('');
}

function selectDisaster(id) {
  selectedDisasterId = id;
  document.querySelectorAll('.disaster-btn').forEach(btn => {
    const active = btn.getAttribute('data-disaster') === id;
    btn.className = `disaster-btn py-2.5 px-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition text-left ${active ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300' : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/50'}`;
  });
}

window.addEventListener('DOMContentLoaded', initDisasterSelector);

function selectDuration(days) {
  selectedDuration = days;
  const labelEl = document.getElementById('start-days-label');
  const descEl = document.getElementById('start-days-desc');
  if (labelEl) labelEl.textContent = days;
  if (descEl) descEl.textContent = days;

  document.querySelectorAll('.duration-btn').forEach(btn => {
    const btnDays = parseInt(btn.getAttribute('data-days'), 10);
    if (btnDays === days) {
      btn.className = 'duration-btn py-2 px-2 rounded-lg text-xs sm:text-sm font-bold border border-emerald-500 bg-emerald-500/20 text-emerald-300 transition';
    } else {
      btn.className = 'duration-btn py-2 px-2 rounded-lg text-xs sm:text-sm font-semibold border border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/50 transition';
    }
  });
}

function startGame() {
  const disaster = DISASTERS.find(d => d.id === selectedDisasterId) || DISASTERS[0];
  state = {
    phase: 'prologue', // 'prologue' | 'prep' | 'survival'
    prologueIndex: 0,
    day: 1,
    actionsLeft: 2,
    maxActions: 2,
    maxPrepDays: selectedDuration,
    maxSurvivalDays: selectedDuration,
    money: 0,
    food: 0,
    bunker: 0,
    weapon: 0,
    power: 0,
    med: 0,
    sanity: 100,
    divergence: 0,
    disaster: disaster,
    tags: new Set(),
    trust: {}, // { 'พี่จั่น': 100, 'หมอโอม': 100, ... }
    seenEvents: new Set(),
    eventQueue: [],
    lastEventTitle: '',
    logs: ['คุณสะดุ้งตื่นขึ้นมาจากความตาย...']
  };

  document.getElementById('screen-start').classList.add('hidden');
  document.getElementById('screen-end').classList.add('hidden');
  document.getElementById('screen-game').classList.remove('hidden');

  updateUI();
  loadNextEvent();
}

// ตรวจสอบและกำหนดค่าความเชื่อใจเริ่มต้นเมื่อตัวละครเข้าทีม
function syncCharacterTrustByTag(tag) {
  if (typeof CHARACTER_CONFIG === 'undefined') return;
  Object.keys(CHARACTER_CONFIG).forEach(charName => {
    const cfg = CHARACTER_CONFIG[charName];
    if (cfg.tag === tag && state.trust[charName] === undefined) {
      state.trust[charName] = cfg.initialTrust;
    }
  });
}

function updateUI() {
  if (!state.phase) return;
  const badge = document.getElementById('phase-badge');
  const actionsBadge = document.getElementById('actions-badge');
  const dayTitle = document.getElementById('day-title');

  if (state.phase === 'prologue') {
    badge.textContent = 'บทนำ (Prologue)';
    badge.className = 'text-xs font-bold px-2.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30';
    if (actionsBadge) actionsBadge.classList.add('hidden');
    dayTitle.textContent = `ความทรงจำและจุดเริ่มต้น (${state.prologueIndex + 1}/${PROLOGUE_STEPS.length})`;
  } else if (state.phase === 'prep') {
    badge.textContent = 'ช่วงเตรียมการ (Preparation)';
    badge.className = 'text-xs font-bold px-2.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30';
    if (actionsBadge) {
      actionsBadge.classList.remove('hidden');
      actionsBadge.textContent = `⏳ Action: ${state.actionsLeft}/${state.maxActions}`;
    }
    const left = state.maxPrepDays - state.day + 1;
    dayTitle.textContent = `วันที่ ${state.day} / ${state.maxPrepDays} (อีก ${left} วันโลกแตก)`;
  } else {
    badge.textContent = `วันสิ้นโลก: ${state.disaster.name}`;
    badge.className = 'text-xs font-bold px-2.5 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30';
    if (actionsBadge) {
      actionsBadge.classList.remove('hidden');
      actionsBadge.textContent = `⏳ Action: ${state.actionsLeft}/${state.maxActions}`;
    }
    dayTitle.textContent = `เอาชีวิตรอดวันที่ ${state.day} / ${state.maxSurvivalDays}`;
  }

  const fTitle = document.getElementById('foresight-title');
  const fText = document.getElementById('foresight-text');
  if (state.tags.has('ผู้กลับชาติมาเกิดต่างโลก')) {
    if (fTitle) fTitle.textContent = 'ภูมิปัญญาจากต่างโลก:';
    fText.innerHTML = `<span class="text-cyan-300 font-semibold">[ไร้ความทรงจำอนาคต]</span> คุณไม่รู้เหตุการณ์ล่วงหน้าของโลกนี้ แต่ใช้ความรู้ระดับปรมาจารย์ต่างโลกเอาตัวรอด (ไทม์ไลน์ไม่บิดเบี้ยว 0%)`;
  } else if (state.divergence >= 50) {
    if (fTitle) fTitle.textContent = 'บันทึกความทรงจำชาติก่อน:';
    fText.innerHTML = `<span class="text-rose-400 font-semibold">[ความทรงจำเริ่มพร่ามัวจากความเพี้ยนไทม์ไลน์!]</span> ${state.disaster.name} — ระวังเหตุการณ์นอกบท!`;
  } else {
    if (fTitle) fTitle.textContent = 'บันทึกความทรงจำชาติก่อน:';
    fText.textContent = `${state.disaster.name} — ${state.disaster.hint}`;
  }

  document.getElementById('stat-money').textContent = state.phase === 'survival' ? 'ไร้ค่า' : state.money.toLocaleString();
  document.getElementById('stat-food').textContent = state.food;
  document.getElementById('stat-bunker').textContent = state.bunker;
  document.getElementById('stat-weapon').textContent = state.weapon;
  document.getElementById('stat-power').textContent = state.power;
  document.getElementById('stat-med').textContent = state.med;
  document.getElementById('stat-sanity').textContent = `${state.sanity}%`;
  document.getElementById('stat-divergence').textContent = `${state.divergence}%`;

  // อัปเดตแถบความเชื่อใจของตัวละครในทีม
  const trustSection = document.getElementById('trust-section');
  const trustContainer = document.getElementById('trust-container');
  if (trustSection && trustContainer) {
    const activeChars = Object.keys(state.trust);
    if (activeChars.length > 0) {
      trustSection.classList.remove('hidden');
      trustContainer.innerHTML = activeChars.map(name => {
        const val = state.trust[name];
        const icon = (typeof CHARACTER_CONFIG !== 'undefined' && CHARACTER_CONFIG[name]) ? CHARACTER_CONFIG[name].icon : '👤';
        const barColor = val >= 70 ? 'bg-emerald-400' : (val >= 40 ? 'bg-amber-400' : 'bg-rose-500');
        return `
          <div class="bg-slate-950/60 border border-slate-800 rounded-lg p-2">
            <div class="flex justify-between text-xs mb-1">
              <span class="font-semibold text-slate-200">${icon} ${name}</span>
              <span class="font-bold ${val >= 70 ? 'text-emerald-400' : (val >= 40 ? 'text-amber-400' : 'text-rose-400')}">${val}%</span>
            </div>
            <div class="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
              <div class="${barColor} h-1.5 rounded-full transition-all duration-300" style="width: ${val}%"></div>
            </div>
          </div>
        `;
      }).join('');
    } else {
      trustSection.classList.add('hidden');
    }
  }

  const tagsEl = document.getElementById('tags-container');
  tagsEl.innerHTML = '';
  state.tags.forEach(tag => {
    const isPower = tag.startsWith('พลัง:');
    const span = document.createElement('span');
    span.className = isPower
      ? 'text-[11px] px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-500/50 text-purple-300 font-semibold'
      : 'text-[11px] px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-cyan-300';
    span.textContent = isPower ? `✨ ${tag}` : `#${tag}`;
    tagsEl.appendChild(span);
  });

  const logEl = document.getElementById('log-container');
  logEl.innerHTML = state.logs.slice(0, 6).map(l => `<div class="border-l-2 border-slate-700 pl-2">${l}</div>`).join('');
}

function pickRandomEvent(pool, locationId = null) {
  const locPool = locationId ? pool.filter(e => e.location === locationId) : pool;
  const activePool = locPool.length > 0 ? locPool : pool;

  const eligible = activePool.filter(e => {
    if (e.once && state.seenEvents.has(e.title)) return false;
    if (e.reqTag && !state.tags.has(e.reqTag)) return false;
    if (e.excludeTag && state.tags.has(e.excludeTag)) return false;
    if (e.minDivergence && state.divergence < e.minDivergence) return false;
    return true;
  });

  const noRepeat = eligible.filter(e => e.title !== state.lastEventTitle);
  const fallbackPool = activePool.filter(e => {
    if (e.reqTag && !state.tags.has(e.reqTag)) return false;
    if (e.excludeTag && state.tags.has(e.excludeTag)) return false;
    return true;
  });
  const source = noRepeat.length > 0 ? noRepeat : (eligible.length > 0 ? eligible : (fallbackPool.length > 0 ? fallbackPool : activePool));
  const picked = source[Math.floor(Math.random() * source.length)];
  state.lastEventTitle = picked.title;
  state.seenEvents.add(picked.title);
  return picked;
}

function popQueuedEvent() {
  if (!state.eventQueue || state.eventQueue.length === 0) return null;
  const idx = state.eventQueue.findIndex(item => {
    const phaseMatch = !item.phase || item.phase === 'any' || item.phase === state.phase;
    return phaseMatch && state.day >= item.triggerDay;
  });
  if (idx !== -1) {
    const item = state.eventQueue.splice(idx, 1)[0];
    if (typeof CHAIN_EVENTS !== 'undefined' && CHAIN_EVENTS[item.id]) {
      return CHAIN_EVENTS[item.id];
    }
  }
  return null;
}

function renderLocationPanel() {
  const locPanel = document.getElementById('location-panel');
  const eventCard = document.getElementById('event-card');
  const locContainer = document.getElementById('locations-container');
  const actionsLeftEl = document.getElementById('location-actions-left');

  if (!locPanel || !locContainer || typeof LOCATIONS === 'undefined') return;

  if (eventCard) eventCard.classList.add('hidden');
  locPanel.classList.remove('hidden');

  if (actionsLeftEl) {
    actionsLeftEl.textContent = `เหลือ ${state.actionsLeft}/${state.maxActions} Action`;
  }

  const list = LOCATIONS[state.phase] || [];
  locContainer.innerHTML = list.map(loc => `
    <button type="button" onclick="visitLocation('${loc.id}')" class="w-full text-left p-3.5 rounded-xl border border-slate-700 bg-slate-800/60 hover:bg-slate-800 hover:border-emerald-500/60 transition active:scale-[0.99] space-y-1">
      <div class="font-bold text-slate-100 text-sm sm:text-base">${loc.name}</div>
      <div class="text-xs text-slate-400 leading-relaxed">${loc.desc}</div>
    </button>
  `).join('');
}

function visitLocation(locId) {
  state.actionsLeft = Math.max(0, state.actionsLeft - 1);
  updateUI();

  let ev;
  let eventMode = 'normal';

  if (state.phase === 'prep') {
    if (state.divergence > 0 && Math.random() * 100 < state.divergence) {
      ev = pickRandomEvent(ANOMALY_EVENTS);
      eventMode = 'anomaly';
    } else {
      ev = pickRandomEvent(PREP_EVENTS, locId);
    }
  } else {
    ev = pickRandomEvent(SURVIVAL_EVENTS, locId);
  }

  renderEvent(ev, eventMode);
}

function loadNextEvent() {
  const locPanel = document.getElementById('location-panel');
  const eventCard = document.getElementById('event-card');

  if (state.phase === 'prologue') {
    if (locPanel) locPanel.classList.add('hidden');
    if (eventCard) eventCard.classList.remove('hidden');
    renderEvent(PROLOGUE_STEPS[state.prologueIndex], 'prologue');
    return;
  }

  const chained = popQueuedEvent();
  if (chained) {
    if (locPanel) locPanel.classList.add('hidden');
    if (eventCard) eventCard.classList.remove('hidden');
    renderEvent(chained, 'chain');
    return;
  }

  renderLocationPanel();
}

function renderEvent(ev, eventMode = 'normal') {
  const locPanel = document.getElementById('location-panel');
  const eventCard = document.getElementById('event-card');
  if (locPanel) locPanel.classList.add('hidden');
  if (eventCard) eventCard.classList.remove('hidden');
  const typeEl = document.getElementById('event-type');
  if (eventMode === 'prologue' || state.phase === 'prologue') {
    typeEl.textContent = '📖 บทนำก่อนเริ่มนับถอยหลัง';
    typeEl.className = 'text-xs font-bold uppercase tracking-wider text-indigo-400';
  } else if (eventMode === 'chain') {
    typeEl.textContent = '⛓️ เหตุการณ์ต่อเนื่อง (EVENT CHAIN)';
    typeEl.className = 'text-xs font-bold uppercase tracking-wider text-amber-400';
  } else if (eventMode === 'anomaly') {
    typeEl.textContent = '🚨 เหตุการณ์นอกบท (ANOMALY)';
    typeEl.className = 'text-xs font-bold uppercase tracking-wider text-rose-400';
  } else {
    typeEl.textContent = state.phase === 'prep' ? 'เหตุการณ์ช่วงเตรียมการ' : 'บททดสอบเอาชีวิตรอด';
    typeEl.className = 'text-xs font-semibold uppercase tracking-wider text-cyan-400';
  }

  document.getElementById('event-title').textContent = ev.title.replace(/\{days\}/g, state.maxPrepDays);
  const rawDesc = (ev.descTemplate ? ev.descTemplate.replace('{pastDeath}', state.disaster.pastDeath) : ev.desc)
    .replace(/\{days\}/g, state.maxPrepDays);
  document.getElementById('event-desc').textContent = rawDesc;

  const choicesEl = document.getElementById('choices-container');
  choicesEl.innerHTML = '';

  let enabledCount = 0;

  ev.choices.forEach(choice => {
    if (choice.excludeTag && state.tags.has(choice.excludeTag)) return;

    const btn = document.createElement('button');
    const lackMoney = choice.reqMoney && state.money < choice.reqMoney;
    const lackTag = choice.reqTag && !state.tags.has(choice.reqTag);
    const disabled = lackMoney || lackTag;

    if (!disabled) enabledCount++;

    btn.disabled = disabled;
    const isPowerChoice = choice.reqTag && choice.reqTag.startsWith('พลัง:') && !disabled;

    btn.className = disabled
      ? 'w-full text-left p-3.5 rounded-xl border border-slate-800 bg-slate-950/40 text-slate-600 cursor-not-allowed text-sm'
      : isPowerChoice
        ? 'w-full text-left p-3.5 rounded-xl border border-purple-500/60 bg-purple-950/30 hover:bg-purple-900/40 text-purple-100 transition text-sm sm:text-base active:scale-[0.99]'
        : 'w-full text-left p-3.5 rounded-xl border border-slate-700 bg-slate-800/60 hover:bg-slate-800 hover:border-emerald-500/60 text-slate-100 transition text-sm sm:text-base active:scale-[0.99]';

    btn.innerHTML = choice.text
      + (lackMoney ? ' <span class="text-xs text-rose-500">(เงินไม่พอ)</span>' : '')
      + (lackTag ? ' <span class="text-xs text-rose-500">(ขาดเงื่อนไข)</span>' : '');
    btn.onclick = () => handleChoice(choice);
    choicesEl.appendChild(btn);
  });

  if (enabledCount === 0) {
    const fallbackBtn = document.createElement('button');
    fallbackBtn.className = 'w-full text-left p-3.5 rounded-xl border border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 transition text-sm sm:text-base';
    fallbackBtn.textContent = 'ตัวเลือกอื่นไม่พร้อม — ออกไปรับจ้าง/หาของเก่าขายแก้ขัด (+10,000 บาท)';
    fallbackBtn.onclick = () => handleChoice({
      effects: { money: 10000, sanity: -5 },
      log: 'ออกไปดิ้นรนหาเงินด่วนได้มา +10,000 บาท (-5% สุขภาพจิต)'
    });
    choicesEl.appendChild(fallbackBtn);
  }
}

function applyEffects(effects) {
  if (!effects) return '';
  let extraMsg = '';

  if (effects.money) state.money += effects.money;
  if (effects.food) state.food += effects.food;
  if (effects.bunker) state.bunker += effects.bunker;
  if (effects.weapon) state.weapon += effects.weapon;
  if (effects.power) state.power += effects.power;
  if (effects.med) state.med += effects.med;
  if (effects.sanity) state.sanity = Math.min(100, state.sanity + effects.sanity);
  if (effects.addTag) {
    state.tags.add(effects.addTag);
    syncCharacterTrustByTag(effects.addTag);
  }
  if (effects.addTag2) {
    state.tags.add(effects.addTag2);
    syncCharacterTrustByTag(effects.addTag2);
  }
  if (state.tags.has('ผู้กลับชาติมาเกิดต่างโลก')) {
    state.divergence = 0;
  } else if (effects.divergence) {
    state.divergence = Math.max(0, Math.min(100, state.divergence + effects.divergence));
  }
  if (effects.skipDays) {
    state.day = Math.min(state.day + effects.skipDays, state.maxPrepDays);
    state.actionsLeft = 0;
  }

  // ปรับค่าความเชื่อใจของตัวละคร (เฉพาะตัวละครที่อยู่ในทีมแล้ว)
  if (effects.trust) {
    Object.keys(effects.trust).forEach(charName => {
      if (state.trust[charName] !== undefined) {
        state.trust[charName] = Math.max(0, Math.min(100, state.trust[charName] + effects.trust[charName]));
        if (state.trust[charName] <= 0) {
          // ถ้าความเชื่อใจเหลือ 0% ตัวละครจะขอแยกทางออกจากทีม
          if (typeof CHARACTER_CONFIG !== 'undefined' && CHARACTER_CONFIG[charName]) {
            state.tags.delete(CHARACTER_CONFIG[charName].tag);
          }
          delete state.trust[charName];
          extraMsg += ` (💔 ${charName} หมดความเชื่อใจและขอแยกทางออกจากบังเกอร์!)`;
        }
      }
    });
  }

  if (effects.queueEvent) {
    const q = effects.queueEvent;
    if (!q.chance || Math.random() < q.chance) {
      const targetPhase = q.phase || state.phase;
      const baseDay = (targetPhase !== state.phase) ? 1 : state.day;
      state.eventQueue.push({
        id: q.id,
        phase: targetPhase,
        triggerDay: baseDay + (q.delay || 1)
      });
    }
  }

  if (effects.checkDisasterPriority) {
    const p = state.disaster.priority;
    state[p] -= 15;
    if (state[p] < 0) {
      state.sanity -= 25;
      extraMsg += ` (ทรัพยากรรับมือไม่พอ! -25% สุขภาพจิต)`;
    }
  }
  return extraMsg;
}

function handleChoice(choice) {
  const extraMsg = applyEffects(choice.effects);
  const prefix = state.phase === 'prologue' ? 'บทนำ' : (state.phase === 'prep' ? `เตรียมการ วันที่ ${state.day}` : `สิ้นโลก วันที่ ${state.day}`);
  state.logs.unshift(`[${prefix}] ${choice.log}${extraMsg}`);

  if (state.phase === 'prologue') {
    state.prologueIndex++;
    if (state.prologueIndex >= PROLOGUE_STEPS.length) {
      state.phase = 'prep';
      state.day = 1;
      state.actionsLeft = state.maxActions;
      state.logs.unshift(`⏳ นับถอยหลัง ${state.maxPrepDays} วันก่อนวันสิ้นโลกเริ่มต้นขึ้นแล้ว!`);
    }
    updateUI();
    loadNextEvent();
    return;
  }

  if (state.actionsLeft > 0) {
    if (state.sanity <= 0) return endGame(false, 'สติแตกและยอมแพ้ต่อความสิ้นหวังในบังเกอร์');
    if (state.phase === 'survival' && state.food <= -10) return endGame(false, 'เสบียงหมดเกลี้ยง คุณอดอาหารตายอย่างโดดเดี่ยว');
    if (state.phase === 'survival' && state.bunker <= 0) return endGame(false, 'บังเกอร์พังทลาย ไม่สามารถต้านทานหายนะได้อีกต่อไป');

    updateUI();
    loadNextEvent();
    return;
  }

  if (state.phase === 'survival') {
    state.food -= 5;
    state.power -= 3;
    if (state.food < 0) state.sanity -= 20;
    if (state.power < 0) state.sanity -= 10;
  }

  if (state.sanity <= 0) return endGame(false, 'สติแตกและยอมแพ้ต่อความสิ้นหวังในบังเกอร์');
  if (state.phase === 'survival' && state.food <= -10) return endGame(false, 'เสบียงหมดเกลี้ยง คุณอดอาหารตายอย่างโดดเดี่ยว');
  if (state.phase === 'survival' && state.bunker <= 0) return endGame(false, 'บังเกอร์พังทลาย ไม่สามารถต้านทานหายนะได้อีกต่อไป');

  state.day++;
  state.actionsLeft = state.maxActions;
  if (state.phase === 'prep' && state.day > state.maxPrepDays) {
    state.phase = 'survival';
    state.day = 1;
    state.actionsLeft = state.maxActions;
    state.logs.unshift(`🚨 วันสิ้นโลก (${state.disaster.name}) เริ่มต้นขึ้นแล้ว! เงินสดกลายเป็นเศษกระดาษ`);
  } else if (state.phase === 'survival' && state.day > state.maxSurvivalDays) {
    return endGame(true, 'คุณผ่านพ้นช่วงที่เลวร้ายที่สุดของวันสิ้นโลกมาได้ และกลายเป็นหนึ่งในผู้รอดชีวิตระดับตำนาน!');
  }

  updateUI();
  loadNextEvent();
}

function endGame(isWin, reason) {
  document.getElementById('screen-game').classList.add('hidden');
  document.getElementById('screen-end').classList.remove('hidden');

  document.getElementById('end-icon').textContent = isWin ? '🏆' : '💀';
  document.getElementById('end-title').textContent = isWin ? 'คุณรอดชีวิต!' : 'คุณไม่รอด...';
  document.getElementById('end-title').className = isWin ? 'text-2xl sm:text-3xl font-bold text-emerald-400' : 'text-2xl sm:text-3xl font-bold text-rose-400';
  document.getElementById('end-desc').textContent = reason;
  document.getElementById('end-disaster').textContent = state.disaster.name;
  document.getElementById('end-days').textContent = isWin ? `ครบ ${state.maxSurvivalDays} วัน (รอดสมบูรณ์)` : `${state.phase === 'prep' ? 'ช่วงเตรียมการ' : 'วันสิ้นโลก'} วันที่ ${state.day}`;
  document.getElementById('end-div').textContent = `${state.divergence}%`;
}

// ==========================================
// 7. HIDDEN DEBUG / CHEAT MODE
// วิธีเปิด: แตะ/คลิกที่ Footer (@mamazaki) รัว ๆ 5 ครั้ง หรือกด Ctrl+Shift+D
// ==========================================
(function initDebugMode() {
  let clickCount = 0;
  let clickTimer = null;

  window.addEventListener('DOMContentLoaded', () => {
    const footer = document.querySelector('footer');
    if (footer) {
      footer.style.cursor = 'pointer';
      footer.addEventListener('click', () => {
        clickCount++;
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => { clickCount = 0; }, 1500);
        if (clickCount >= 5) {
          clickCount = 0;
          openDebugModal();
        }
      });
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      openDebugModal();
    }
  });
})();

function openDebugModal() {
  if (!state.phase) {
    alert('กด "เริ่มเกม" ก่อนเปิด Debug Mode นะคะ!');
    return;
  }

  let modal = document.getElementById('debug-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'debug-modal';
    modal.className = 'fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4';
    document.body.appendChild(modal);
  }

  const chainEntries = (typeof CHAIN_EVENTS !== 'undefined')
    ? Object.keys(CHAIN_EVENTS).map(key => ({ label: `[ต่อเนื่อง] ${CHAIN_EVENTS[key].title}`, pool: 'chain', key: key }))
    : [];

  const allEvents = [
    ...PREP_EVENTS.map((e, i) => ({ label: `[เตรียมการ] ${e.title}`, pool: 'prep', index: i })),
    ...chainEntries,
    ...ANOMALY_EVENTS.map((e, i) => ({ label: `[นอกบท] ${e.title}`, pool: 'anomaly', index: i })),
    ...SURVIVAL_EVENTS.map((e, i) => ({ label: `[วันสิ้นโลก] ${e.title}`, pool: 'survival', index: i }))
  ];

  const eventOptions = allEvents.map((e, idx) => `<option value="${idx}">${e.label}</option>`).join('');
  const quickTags = [
    'พลัง:มิติเก็บของ', 'พลัง:เนตรพยากรณ์', 'พลัง:ระบบร้านค้า',
    'พลัง:กายาเหล็กกล้า', 'พลัง:พฤกษาชีวิต', 'พลัง:จิตสะกดใจ',
    'ผู้ใช้เวทย์มนต์', 'ผู้กลับชาติมาเกิดต่างโลก',
    'มีหมอโอมในทีม', 'มีพี่จั่นในทีม', 'มีหมอในทีม',
    'ช่างDIY', 'มีปืน', 'บังเกอร์เหล็ก', 'มีหมาเฝ้ายาม'
  ];

  const trustInputs = Object.keys(state.trust).length > 0
    ? Object.keys(state.trust).map(name => `
        <label class="text-xs">${name} (%)
          <input data-trust-char="${name}" type="number" min="0" max="100" value="${state.trust[name]}" class="dbg-trust-input w-full mt-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-emerald-300">
        </label>
      `).join('')
    : '<div class="text-xs text-slate-500 col-span-2">ยังไม่มีตัวละครในทีม (กดเปิด Tag ตัวละครด้านล่างก่อน)</div>';

  modal.innerHTML = `
    <div class="bg-slate-900 border border-emerald-500/50 rounded-2xl p-5 w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-4 text-sm text-slate-200 shadow-2xl">
      <div class="flex justify-between items-center border-b border-slate-800 pb-2">
        <h3 class="font-bold text-emerald-400 text-base">🛠️ DEV DEBUG / CHEAT MODE</h3>
        <button onclick="document.getElementById('debug-modal').remove()" class="text-slate-400 hover:text-white px-2">✕ ปิด</button>
      </div>

      <div>
        <div class="text-xs font-semibold text-slate-400 mb-2">1. แก้ไขทรัพยากร & สถานะ</div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label class="text-xs">เงินสด <input id="dbg-money" type="number" value="${state.money}" class="w-full mt-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-emerald-400"></label>
          <label class="text-xs">เสบียง <input id="dbg-food" type="number" value="${state.food}" class="w-full mt-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-amber-400"></label>
          <label class="text-xs">บังเกอร์ <input id="dbg-bunker" type="number" value="${state.bunker}" class="w-full mt-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-cyan-400"></label>
          <label class="text-xs">อาวุธ <input id="dbg-weapon" type="number" value="${state.weapon}" class="w-full mt-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-orange-400"></label>
          <label class="text-xs">พลังงาน <input id="dbg-power" type="number" value="${state.power}" class="w-full mt-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-yellow-400"></label>
          <label class="text-xs">ยา <input id="dbg-med" type="number" value="${state.med}" class="w-full mt-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-teal-400"></label>
          <label class="text-xs">สุขภาพจิต <input id="dbg-sanity" type="number" value="${state.sanity}" class="w-full mt-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-rose-400"></label>
          <label class="text-xs">เพี้ยน (%) <input id="dbg-div" type="number" value="${state.divergence}" class="w-full mt-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-rose-400"></label>
        </div>
      </div>

      <div>
        <div class="text-xs font-semibold text-slate-400 mb-2">2. แก้ไขความเชื่อใจของตัวละคร</div>
        <div class="grid grid-cols-2 gap-2">${trustInputs}</div>
        <button onclick="applyDebugStats()" class="mt-2 w-full py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg">บันทึกค่าสถานะ & ความเชื่อใจ</button>
      </div>

      <div>
        <div class="text-xs font-semibold text-slate-400 mb-2">3. เปิด/ปิด พลังระบบ & Tags (คลิกเพื่อสลับ)</div>
        <div class="flex flex-wrap gap-1.5">
          ${quickTags.map(t => {
            const active = state.tags.has(t);
            return `<button onclick="toggleDebugTag('${t}')" class="px-2.5 py-1 rounded-full text-xs border ${active ? 'bg-purple-600 border-purple-400 text-white' : 'bg-slate-800 border-slate-700 text-slate-400'}">${active ? '✓ ' : '+ '}${t}</button>`;
          }).join('')}
        </div>
      </div>

      <div>
        <div class="text-xs font-semibold text-slate-400 mb-2">4. บังคับเรียกอีเวนต์ (Force Spawn)</div>
        <div class="flex gap-2">
          <select id="dbg-event-select" class="flex-grow bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white">
            ${eventOptions}
          </select>
          <button onclick="forceDebugEvent()" class="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold rounded-lg text-xs shrink-0">เรียกทันที</button>
        </div>
      </div>

      <div>
        <div class="text-xs font-semibold text-slate-400 mb-2">5. วาร์ปช่วงเวลา</div>
        <div class="grid grid-cols-2 gap-2">
          <button onclick="warpDebugPhase('prep')" class="py-1.5 bg-amber-600/80 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold">ข้ามไป ช่วงเตรียมการ (วันที่ 1)</button>
          <button onclick="warpDebugPhase('survival')" class="py-1.5 bg-rose-600/80 hover:bg-rose-500 text-white rounded-lg text-xs font-semibold">ข้ามไป วันสิ้นโลก (วันที่ 1)</button>
        </div>
      </div>
    </div>
  `;

  window._debugEventsList = allEvents;
}

function applyDebugStats() {
  state.money = parseInt(document.getElementById('dbg-money').value) || 0;
  state.food = parseInt(document.getElementById('dbg-food').value) || 0;
  state.bunker = parseInt(document.getElementById('dbg-bunker').value) || 0;
  state.weapon = parseInt(document.getElementById('dbg-weapon').value) || 0;
  state.power = parseInt(document.getElementById('dbg-power').value) || 0;
  state.med = parseInt(document.getElementById('dbg-med').value) || 0;
  state.sanity = parseInt(document.getElementById('dbg-sanity').value) || 0;
  state.divergence = parseInt(document.getElementById('dbg-div').value) || 0;

  document.querySelectorAll('.dbg-trust-input').forEach(inp => {
    const charName = inp.getAttribute('data-trust-char');
    const val = Math.max(0, Math.min(100, parseInt(inp.value) || 0));
    state.trust[charName] = val;
  });

  state.logs.unshift('🛠️ [DEBUG] ปรับแก้ค่าทรัพยากรและความเชื่อใจเรียบร้อย');
  updateUI();
  document.getElementById('debug-modal').remove();
}

function toggleDebugTag(tag) {
  if (state.tags.has(tag)) {
    state.tags.delete(tag);
    if (typeof CHARACTER_CONFIG !== 'undefined') {
      Object.keys(CHARACTER_CONFIG).forEach(name => {
        if (CHARACTER_CONFIG[name].tag === tag) delete state.trust[name];
      });
    }
  } else {
    state.tags.add(tag);
    syncCharacterTrustByTag(tag);
  }
  updateUI();
  openDebugModal();
}

function forceDebugEvent() {
  const idx = document.getElementById('dbg-event-select').value;
  const item = window._debugEventsList[idx];
  let ev, mode = 'normal';
  if (item.pool === 'prep') ev = PREP_EVENTS[item.index];
  else if (item.pool === 'chain') { ev = CHAIN_EVENTS[item.key]; mode = 'chain'; }
  else if (item.pool === 'anomaly') { ev = ANOMALY_EVENTS[item.index]; mode = 'anomaly'; }
  else ev = SURVIVAL_EVENTS[item.index];

  document.getElementById('debug-modal').remove();
  renderEvent(ev, mode);
}

function warpDebugPhase(targetPhase) {
  state.phase = targetPhase;
  state.day = 1;
  state.actionsLeft = state.maxActions;
  state.logs.unshift(`🛠️ [DEBUG] วาร์ปข้ามไปยังเฟส: ${targetPhase}`);
  updateUI();
  loadNextEvent();
  document.getElementById('debug-modal').remove();
}
