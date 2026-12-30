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

let activePanelTab = 'locations'; // 'locations' | 'facilities'

function startGame() {
  const disaster = DISASTERS.find(d => d.id === selectedDisasterId) || DISASTERS[0];
  activePanelTab = 'locations';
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
    karma: 0,
    facilities: {
      hydroponics: 0,
      reactor: 0,
      turret: 0,
      infirmary: 0
    },
    bossTriggered: false,
    tvaSurvived: false,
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

function isMarketPanic() {
  if (state.phase !== 'prep') return false;
  const lateThreshold = Math.max(1, Math.ceil(state.maxPrepDays * 0.7));
  return state.day > lateThreshold || state.divergence >= 55;
}

function getPriceMultiplier() {
  if (!isMarketPanic()) return 1;
  if (state.tags && state.tags.has('พลัง:จิตสะกดใจ')) return 1;
  return 1.25;
}

function hasCraftDiscount() {
  if (!state.tags) return false;
  return state.tags.has('ช่างDIY') || state.tags.has('พลัง:ระบบร้านค้า') || state.tags.has('ผู้กลับชาติมาเกิดต่างโลก');
}

function getAdjustedRiskChance(baseChance) {
  let c = baseChance;
  if (state.tags && state.tags.has('พลัง:เนตรพยากรณ์')) c += 0.20;
  if (state.trust && state.trust['พี่จั่น'] !== undefined && state.trust['พี่จั่น'] >= 60) c += 0.15;
  return Math.min(0.95, Math.max(0.05, c));
}

function getWorldNewsText() {
  if (typeof WORLD_NEWS === 'undefined') return '';
  if (state.phase === 'prep') {
    if (isMarketPanic()) {
      const arr = WORLD_NEWS.prepPanic;
      return arr[state.day % arr.length];
    }
    const ratio = state.day / state.maxPrepDays;
    const arr = ratio > 0.35 ? WORLD_NEWS.prepMid : WORLD_NEWS.prepEarly;
    return arr[state.day % arr.length];
  }
  if (state.phase === 'survival') {
    if (state.day >= state.maxSurvivalDays) return WORLD_NEWS.survClimax[0];
    const ratio = state.day / state.maxSurvivalDays;
    const arr = ratio > 0.6 ? WORLD_NEWS.survLate : WORLD_NEWS.survEarly;
    return arr[state.day % arr.length];
  }
  return '⏳ ช่วงเวลาก่อนเริ่มนับถอยหลัง... จงเลือกตัวตนและปลุกพลังของคุณ';
}

function getDailyNetForecast() {
  if (state.phase !== 'survival') return '';
  const harshExtraPower = (state.day / state.maxSurvivalDays > 0.6) ? 1 : 0;
  const teamFood = Object.keys(state.trust || {}).reduce((acc, name) => {
    const cfg = (typeof CHARACTER_CONFIG !== 'undefined' && CHARACTER_CONFIG[name]) ? CHARACTER_CONFIG[name] : null;
    return acc + (cfg && cfg.foodUpkeep ? cfg.foodUpkeep : 1);
  }, 0);
  const f = state.facilities || {};
  const foodNet = (f.hydroponics || 0) * 2 - (5 + teamFood);
  const powerNet = (f.reactor || 0) * 2 - (3 + harshExtraPower);
  const fmt = n => (n >= 0 ? `+${n}` : `${n}`);
  return `📊 คาดการณ์ต่อวัน: เสบียง ${fmt(foodNet)}/วัน | พลังงาน ${fmt(powerNet)}/วัน`;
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

function cureAffliction(tag) {
  if (typeof AFFLICTION_CONFIG === 'undefined' || !AFFLICTION_CONFIG[tag]) return;
  if (!state.tags.has(tag)) return;
  const cfg = AFFLICTION_CONFIG[tag];
  const isFreeDiy = cfg.diyFree && state.tags.has('ช่างDIY');

  if (!isFreeDiy && cfg.cureCost) {
    for (const [res, amt] of Object.entries(cfg.cureCost)) {
      if ((state[res] || 0) < amt) {
        state.logs.unshift(`⚠️ ทรัพยากรไม่พอสำหรับรักษา [${cfg.name}]!`);
        updateUI();
        return;
      }
    }
    for (const [res, amt] of Object.entries(cfg.cureCost)) {
      state[res] -= amt;
    }
  }

  state.tags.delete(tag);
  state.logs.unshift(`✨ แก้ไขสถานะ [${cfg.name}] เรียบร้อยแล้ว!${isFreeDiy ? ' (ใช้ทักษะ #ช่างDIY ซ่อมฟรี!)' : ''}`);
  updateUI();
  if (!document.getElementById('event-card').classList.contains('hidden') && state._currentEvent) {
    renderEvent(state._currentEvent, state._currentEventMode);
  }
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
    badge.textContent = isMarketPanic() ? 'ช่วงเตรียมการ (ของแพง +25%)' : 'ช่วงเตรียมการ (Preparation)';
    badge.className = isMarketPanic()
      ? 'text-xs font-bold px-2.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40'
      : 'text-xs font-bold px-2.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30';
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

  const newsBar = document.getElementById('world-news-bar');
  const newsText = document.getElementById('world-news-text');
  const forecastText = document.getElementById('daily-forecast-text');
  if (newsBar && newsText) {
    if (state.phase === 'prologue') {
      newsBar.classList.add('hidden');
    } else {
      newsBar.classList.remove('hidden');
      newsText.textContent = getWorldNewsText();
      const fc = getDailyNetForecast();
      if (forecastText) {
        if (fc) {
          forecastText.classList.remove('hidden');
          forecastText.textContent = fc;
        } else {
          forecastText.classList.add('hidden');
        }
      }
    }
  }

  const fTitle = document.getElementById('foresight-title');
  const fText = document.getElementById('foresight-text');
  if (state.tags.has('ผู้กลับชาติมาเกิดต่างโลก')) {
    if (fTitle) fTitle.textContent = 'ภูมิปัญญาจากต่างโลก:';
    fText.innerHTML = `<span class="text-cyan-300 font-semibold">[ไร้ความทรงจำอนาคต]</span> คุณไม่รู้เหตุการณ์ล่วงหน้าของโลกนี้ แต่ใช้ความรู้ระดับปรมาจารย์ต่างโลกเอาตัวรอด (ไทม์ไลน์ไม่บิดเบี้ยว 0%)`;
  } else if (state.divergence >= 50) {
    if (fTitle) fTitle.textContent = 'บันทึกความทรงจำชาติก่อน:';
    fText.innerHTML = `<span class="text-rose-400 font-semibold">[ความทรงจำเริ่มพร่ามัวจากความเพี้ยนไทม์ไลน์!]</span> ${state.disaster.name} — ระวังเหตุการณ์นอกบทและหน่วย TVA!`;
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

  // อัปเดตแถบความเชื่อใจของตัวละครในทีม + Passive
  const trustSection = document.getElementById('trust-section');
  const trustContainer = document.getElementById('trust-container');
  if (trustSection && trustContainer) {
    const activeChars = Object.keys(state.trust);
    if (activeChars.length > 0) {
      trustSection.classList.remove('hidden');
      trustContainer.innerHTML = activeChars.map(name => {
        const val = state.trust[name];
        const cfg = (typeof CHARACTER_CONFIG !== 'undefined' && CHARACTER_CONFIG[name]) ? CHARACTER_CONFIG[name] : null;
        const icon = cfg ? cfg.icon : '👤';
        const passive = cfg && cfg.passiveDesc ? cfg.passiveDesc : '';
        const barColor = val >= 60 ? 'bg-emerald-400' : (val >= 35 ? 'bg-amber-400' : 'bg-rose-500');
        return `
          <div class="bg-slate-950/60 border border-slate-800 rounded-lg p-2 space-y-1">
            <div class="flex justify-between text-xs">
              <span class="font-semibold text-slate-200">${icon} ${name}</span>
              <span class="font-bold ${val >= 60 ? 'text-emerald-400' : (val >= 35 ? 'text-amber-400' : 'text-rose-400')}">${val}% ${val >= 60 ? '✨' : ''}</span>
            </div>
            <div class="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
              <div class="${barColor} h-1.5 rounded-full transition-all duration-300" style="width: ${val}%"></div>
            </div>
            ${passive ? `<div class="text-[10px] ${val >= 60 ? 'text-emerald-300/80' : 'text-slate-500'} leading-tight">${passive}</div>` : ''}
          </div>
        `;
      }).join('');
    } else {
      trustSection.classList.add('hidden');
    }
  }

  const tagsEl = document.getElementById('tags-container');
  tagsEl.innerHTML = '';

  // แสดงโมดูลบังเกอร์ที่สร้างแล้ว
  if (state.facilities && typeof FACILITY_CONFIG !== 'undefined') {
    Object.keys(FACILITY_CONFIG).forEach(fid => {
      const lv = state.facilities[fid] || 0;
      if (lv > 0) {
        const fCfg = FACILITY_CONFIG[fid];
        const fSpan = document.createElement('span');
        fSpan.className = 'text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-semibold';
        fSpan.textContent = `${fCfg.name} Lv.${lv}`;
        tagsEl.appendChild(fSpan);
      }
    });
  }

  state.tags.forEach(tag => {
    const isAffliction = tag.startsWith('สถานะ:');
    const isPower = tag.startsWith('พลัง:');
    if (isAffliction && typeof AFFLICTION_CONFIG !== 'undefined' && AFFLICTION_CONFIG[tag]) {
      const aCfg = AFFLICTION_CONFIG[tag];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.onclick = () => cureAffliction(tag);
      btn.className = 'text-[11px] px-2.5 py-0.5 rounded-full bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/60 text-rose-200 font-semibold transition animate-pulse';
      btn.textContent = `${aCfg.icon} ${aCfg.name} (${aCfg.desc}) — คลิกเพื่อ${aCfg.cureText}`;
      tagsEl.appendChild(btn);
      return;
    }
    const span = document.createElement('span');
    span.className = isPower
      ? 'text-[11px] px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-500/50 text-purple-300 font-semibold'
      : 'text-[11px] px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-cyan-300';
    span.textContent = isPower ? `✨ ${tag}` : `#${tag}`;
    tagsEl.appendChild(span);
  });

  const logEl = document.getElementById('log-container');
  logEl.innerHTML = state.logs.slice(0, 7).map(l => `<div class="border-l-2 border-slate-700 pl-2">${l}</div>`).join('');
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
    if (e.once && state.seenEvents.has(e.title)) return false;
    if (e.reqTag && !state.tags.has(e.reqTag)) return false;
    if (e.excludeTag && state.tags.has(e.excludeTag)) return false;
    return true;
  });
  const repeatableFallback = activePool.filter(e => {
    if (e.once) return false;
    if (e.reqTag && !state.tags.has(e.reqTag)) return false;
    if (e.excludeTag && state.tags.has(e.excludeTag)) return false;
    return true;
  });
  const source = noRepeat.length > 0
    ? noRepeat
    : (eligible.length > 0 ? eligible : (fallbackPool.length > 0 ? fallbackPool : (repeatableFallback.length > 0 ? repeatableFallback : activePool)));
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

function switchLocationTab(tab) {
  activePanelTab = tab;
  renderLocationPanel();
}

function getFacilityUpgradeCost(fid) {
  const cfg = FACILITY_CONFIG[fid];
  const curLv = (state.facilities && state.facilities[fid]) || 0;
  const nextLv = curLv + 1;
  const discount = hasCraftDiscount() ? 0.75 : 1;

  if (state.phase === 'prep') {
    const money = Math.round(cfg.prepBaseMoney * nextLv * discount * getPriceMultiplier());
    return { mode: 'prep', money };
  } else {
    const res = {};
    const scale = (0.7 + 0.3 * nextLv) * discount;
    Object.keys(cfg.survCost).forEach(k => {
      res[k] = Math.max(1, Math.round(cfg.survCost[k] * scale));
    });
    return { mode: 'survival', resources: res };
  }
}

function canAffordFacility(costObj) {
  if (costObj.mode === 'prep') {
    return state.money >= costObj.money;
  }
  return Object.entries(costObj.resources).every(([k, amt]) => (state[k] || 0) >= amt);
}

function formatResourceName(k) {
  const names = { food: 'เสบียง', bunker: 'บังเกอร์', weapon: 'อาวุธ', power: 'พลังงาน', med: 'ยา' };
  return names[k] || k;
}

function upgradeFacility(fid) {
  if (typeof FACILITY_CONFIG === 'undefined' || !FACILITY_CONFIG[fid]) return;
  const cfg = FACILITY_CONFIG[fid];
  const curLv = state.facilities[fid] || 0;
  if (curLv >= cfg.maxLevel) return;

  const costObj = getFacilityUpgradeCost(fid);
  if (!canAffordFacility(costObj)) return;

  if (costObj.mode === 'prep') {
    state.money -= costObj.money;
  } else {
    Object.entries(costObj.resources).forEach(([k, amt]) => {
      state[k] -= amt;
    });
  }

  state.facilities[fid] = curLv + 1;
  if (cfg.tag) state.tags.add(cfg.tag);
  if (cfg.instantBunker) state.bunker += cfg.instantBunker;
  state.actionsLeft = Math.max(0, state.actionsLeft - 1);

  const prefix = state.phase === 'prep' ? `เตรียมการ วันที่ ${state.day}` : `สิ้นโลก วันที่ ${state.day}`;
  state.logs.unshift(`[${prefix}] 🛠️ ต่อเติม [${cfg.name} Lv.${state.facilities[fid]}] สำเร็จ!${cfg.instantBunker ? ` (+${cfg.instantBunker} บังเกอร์)` : ''}`);

  advanceAfterAction();
}

function renderLocationPanel() {
  const locPanel = document.getElementById('location-panel');
  const eventCard = document.getElementById('event-card');
  const locContainer = document.getElementById('locations-container');
  const actionsLeftEl = document.getElementById('location-actions-left');
  const subtitleEl = document.getElementById('location-subtitle');
  const tabLocBtn = document.getElementById('tab-btn-locations');
  const tabFacBtn = document.getElementById('tab-btn-facilities');

  if (!locPanel || !locContainer || typeof LOCATIONS === 'undefined') return;

  if (eventCard) eventCard.classList.add('hidden');
  locPanel.classList.remove('hidden');

  if (actionsLeftEl) {
    actionsLeftEl.textContent = `เหลือ ${state.actionsLeft}/${state.maxActions} Action`;
  }

  if (tabLocBtn && tabFacBtn) {
    tabLocBtn.className = activePanelTab === 'locations'
      ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 transition'
      : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 border border-slate-700 text-slate-400 hover:text-slate-200 transition';
    tabFacBtn.className = activePanelTab === 'facilities'
      ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-cyan-500/20 border border-cyan-500/50 text-cyan-300 transition'
      : 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 border border-slate-700 text-slate-400 hover:text-slate-200 transition';
  }

  if (activePanelTab === 'facilities' && typeof FACILITY_CONFIG !== 'undefined') {
    const discountNote = hasCraftDiscount() ? ' (ได้รับส่วนลดสายช่าง/ร้านค้า/ต่างโลก -25%!)' : '';
    if (subtitleEl) {
      subtitleEl.textContent = `ต่อเติมโมดูลถาวรในบังเกอร์เพื่อผลิตทรัพยากรและป้องกันภัยอัตโนมัติ (ใช้ 1 Action)${discountNote}`;
    }
    locContainer.innerHTML = Object.keys(FACILITY_CONFIG).map(fid => {
      const cfg = FACILITY_CONFIG[fid];
      const lv = (state.facilities && state.facilities[fid]) || 0;
      const isMax = lv >= cfg.maxLevel;
      const costObj = getFacilityUpgradeCost(fid);
      const affordable = !isMax && canAffordFacility(costObj);
      const costLabel = isMax
        ? 'อัปเกรดสูงสุดแล้ว (MAX)'
        : (costObj.mode === 'prep'
            ? `💰 ${costObj.money.toLocaleString()} บาท`
            : Object.entries(costObj.resources).map(([k, v]) => `${formatResourceName(k)} ${v}`).join(' + '));

      return `
        <button type="button" ${(!affordable || isMax) ? 'disabled' : ''} onclick="upgradeFacility('${fid}')"
          class="w-full text-left p-3.5 rounded-xl border transition space-y-1.5 ${
            isMax
              ? 'border-emerald-500/30 bg-emerald-950/20 text-slate-400 cursor-default'
              : affordable
                ? 'border-cyan-500/40 bg-slate-800/70 hover:bg-slate-800 hover:border-cyan-400 active:scale-[0.99]'
                : 'border-slate-800 bg-slate-950/40 text-slate-500 cursor-not-allowed'
          }">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-slate-100 text-sm">${cfg.name}</span>
            <span class="text-[11px] font-bold px-2 py-0.5 rounded-full ${lv > 0 ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-slate-800 text-slate-400'}">Lv.${lv}/${cfg.maxLevel}</span>
          </div>
          <div class="text-xs text-slate-400 leading-relaxed">${cfg.desc}</div>
          <div class="text-xs font-semibold ${isMax ? 'text-emerald-400' : (affordable ? 'text-amber-300' : 'text-rose-400')}">
            ${isMax ? '✓ ' : 'ใช้ 1 Action — '}${costLabel}
          </div>
        </button>
      `;
    }).join('');
    return;
  }

  if (subtitleEl) {
    subtitleEl.textContent = 'เลือกสถานที่เพื่อทำกิจกรรมและสุ่มพบเหตุการณ์ (ใช้ 1 Action ต่อ 1 สถานที่)';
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

  // วันสุดท้ายของวันสิ้นโลก: บังคับเกิด Final Climax Boss ตามภัยพิบัติ!
  if (state.phase === 'survival' && state.day === state.maxSurvivalDays && !state.bossTriggered && typeof FINAL_BOSS_EVENTS !== 'undefined') {
    const bossEv = FINAL_BOSS_EVENTS[state.disaster.id];
    if (bossEv) {
      state.bossTriggered = true;
      state.actionsLeft = 0;
      updateUI();
      renderEvent(bossEv, 'boss');
      return;
    }
  }

  renderLocationPanel();
}

function renderEvent(ev, eventMode = 'normal') {
  state._currentEvent = ev;
  state._currentEventMode = eventMode;
  if (ev && ev.title && ev.title.includes('[TVA บุก!]')) {
    state.tvaSurvived = true;
  }

  const locPanel = document.getElementById('location-panel');
  const eventCard = document.getElementById('event-card');
  if (locPanel) locPanel.classList.add('hidden');
  if (eventCard) eventCard.classList.remove('hidden');
  const typeEl = document.getElementById('event-type');
  if (eventMode === 'prologue' || state.phase === 'prologue') {
    typeEl.textContent = '📖 บทนำก่อนเริ่มนับถอยหลัง';
    typeEl.className = 'text-xs font-bold uppercase tracking-wider text-indigo-400';
  } else if (eventMode === 'boss') {
    typeEl.textContent = '🔥 บททดสอบสุดท้ายตัดสินชะตา (FINAL CATACLYSM)';
    typeEl.className = 'text-xs font-bold uppercase tracking-wider text-rose-400 animate-pulse';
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
  const priceMult = getPriceMultiplier();

  ev.choices.forEach(choice => {
    if (choice.excludeTag && state.tags.has(choice.excludeTag)) return;

    const btn = document.createElement('button');
    const effReqMoney = choice.reqMoney ? Math.round(choice.reqMoney * priceMult) : 0;
    const lackMoney = effReqMoney > 0 && state.money < effReqMoney;
    const lackTag = choice.reqTag && !state.tags.has(choice.reqTag);
    const lackAnyTag = choice.reqAnyTag && !choice.reqAnyTag.some(t => state.tags.has(t));
    const lackRes = choice.reqResource && Object.entries(choice.reqResource).some(([k, amt]) => (state[k] || 0) < amt);
    const disabled = lackMoney || lackTag || lackAnyTag || lackRes;

    if (!disabled) enabledCount++;

    btn.disabled = disabled;
    const isPowerChoice = !disabled && (
      (choice.reqTag && (choice.reqTag.startsWith('พลัง:') || choice.reqTag === 'ผู้ใช้เวทย์มนต์' || choice.reqTag === 'ผู้กลับชาติมาเกิดต่างโลก')) ||
      (choice.reqAnyTag && choice.reqAnyTag.some(t => t.startsWith('พลัง:') || t === 'ผู้ใช้เวทย์มนต์' || t === 'ผู้กลับชาติมาเกิดต่างโลก'))
    );
    const isRiskChoice = !!choice.risk && !disabled;

    btn.className = disabled
      ? 'w-full text-left p-3.5 rounded-xl border border-slate-800 bg-slate-950/40 text-slate-600 cursor-not-allowed text-sm'
      : isPowerChoice
        ? 'w-full text-left p-3.5 rounded-xl border border-purple-500/60 bg-purple-950/30 hover:bg-purple-900/40 text-purple-100 transition text-sm sm:text-base active:scale-[0.99]'
        : isRiskChoice
          ? 'w-full text-left p-3.5 rounded-xl border border-amber-500/50 bg-slate-800/70 hover:bg-slate-800 hover:border-amber-400 text-slate-100 transition text-sm sm:text-base active:scale-[0.99]'
          : 'w-full text-left p-3.5 rounded-xl border border-slate-700 bg-slate-800/60 hover:bg-slate-800 hover:border-emerald-500/60 text-slate-100 transition text-sm sm:text-base active:scale-[0.99]';

    let badges = '';
    if (choice.risk) {
      const pct = Math.round(getAdjustedRiskChance(choice.risk.chance) * 100);
      badges += ` <span class="inline-block px-2 py-0.5 text-[11px] rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold">🎲 โอกาสสำเร็จ ${pct}%</span>`;
    }
    if (priceMult > 1 && choice.reqMoney) {
      badges += ` <span class="text-xs text-amber-400">(ภาวะของแพง: ใช้ ${effReqMoney.toLocaleString()} บาท)</span>`;
    }
    if (lackMoney) badges += ' <span class="text-xs text-rose-500">(เงินไม่พอ)</span>';
    if (lackTag || lackAnyTag) badges += ' <span class="text-xs text-rose-500">(ขาดเงื่อนไข)</span>';
    if (lackRes) badges += ' <span class="text-xs text-rose-500">(ทรัพยากรไม่พอ)</span>';

    btn.innerHTML = choice.text + badges;
    btn.onclick = () => handleChoice(choice);
    choicesEl.appendChild(btn);
  });

  if (enabledCount === 0) {
    const fallbackBtn = document.createElement('button');
    fallbackBtn.className = 'w-full text-left p-3.5 rounded-xl border border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 transition text-sm sm:text-base';
    if (state.phase === 'survival') {
      fallbackBtn.textContent = 'ตัวเลือกอื่นไม่พร้อม — กัดฟันประคองตัวผ่านสถานการณ์นี้ไป (-10% สุขภาพจิต)';
      fallbackBtn.onclick = () => handleChoice({
        effects: { sanity: -10 },
        log: 'ทรัพยากรไม่พร้อม ต้องกัดฟันอดทนประคองตัวผ่านไป (-10% สุขภาพจิต)'
      });
    } else {
      fallbackBtn.textContent = 'ตัวเลือกอื่นไม่พร้อม — ออกไปรับจ้าง/หาของเก่าขายแก้ขัด (+12,000 บาท)';
      fallbackBtn.onclick = () => handleChoice({
        effects: { money: 12000, sanity: -5 },
        log: 'ออกไปดิ้นรนหาเงินด่วนได้มา +12,000 บาท (-5% สุขภาพจิต)'
      });
    }
    choicesEl.appendChild(fallbackBtn);
  }
}

function applyEffects(effects) {
  if (!effects) return '';
  let extraMsg = '';

  if (effects.money) {
    const mult = effects.money < 0 ? getPriceMultiplier() : 1;
    state.money += Math.round(effects.money * mult);
  }
  if (effects.food) state.food += effects.food;
  if (effects.bunker) {
    let bDelta = effects.bunker;
    // ป้อมปืนอัตโนมัติช่วยลดความเสียหายต่อบังเกอร์ลง 30%
    if (bDelta < 0 && state.facilities && state.facilities.turret > 0) {
      bDelta = Math.ceil(bDelta * 0.7);
      extraMsg += ' (🤖 ป้อมปืนช่วยลดความเสียหายบังเกอร์!)';
    }
    state.bunker += bDelta;
  }
  if (effects.weapon) state.weapon += effects.weapon;
  if (effects.power) state.power += effects.power;
  if (effects.med) state.med += effects.med;
  if (effects.sanity) state.sanity = Math.min(100, state.sanity + effects.sanity);
  if (effects.karma) state.karma = (state.karma || 0) + effects.karma;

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

function processDailyUpkeep() {
  const notes = [];
  const f = state.facilities || {};
  const hasGoodTrust = name => state.trust[name] !== undefined && state.trust[name] >= 60;

  // รักษาอาการบาดเจ็บ/ติดเชื้ออัตโนมัติหากมีห้องพยาบาล หรือ หมอป่าน (Trust >= 60%)
  if ((f.infirmary >= 1 || hasGoodTrust('หมอป่าน')) &&
      (state.tags.has('สถานะ:บาดเจ็บ') || state.tags.has('สถานะ:ป่วยติดเชื้อ'))) {
    state.tags.delete('สถานะ:บาดเจ็บ');
    state.tags.delete('สถานะ:ป่วยติดเชื้อ');
    notes.push('🩺 ห้องพยาบาล/หมอป่านช่วยรักษาอาการเจ็บป่วยให้จนหายดี');
  }

  // ผลกระทบจากสถานะผิดปกติที่ยังค้างอยู่
  if (typeof AFFLICTION_CONFIG !== 'undefined') {
    Object.keys(AFFLICTION_CONFIG).forEach(aTag => {
      if (state.tags.has(aTag)) {
        const eff = AFFLICTION_CONFIG[aTag].dailyEffect || {};
        if (eff.sanity) state.sanity = Math.min(100, state.sanity + eff.sanity);
        if (eff.food) state.food += eff.food;
        if (eff.power) state.power += eff.power;
        notes.push(`${AFFLICTION_CONFIG[aTag].icon} ผลจาก${AFFLICTION_CONFIG[aTag].name}`);
      }
    });
  }

  if (state.phase === 'prep') {
    // ช่วงเตรียมการ: พี่จั่นช่วยจัดดวงลดความเพี้ยนวันละ 2%
    if (hasGoodTrust('พี่จั่น') && state.divergence > 0 && !state.tags.has('ผู้กลับชาติมาเกิดต่างโลก')) {
      state.divergence = Math.max(0, state.divergence - 2);
    }
    return;
  }

  // ช่วงวันสิ้นโลก: คำนวณการบริโภค + การผลิตจากโมดูลบังเกอร์ + Passive สมาชิกทีม
  const harshExtraPower = (state.day / state.maxSurvivalDays > 0.6) ? 1 : 0;
  const teamMembers = Object.keys(state.trust || {});
  const teamFoodCost = teamMembers.reduce((acc, name) => {
    const cfg = (typeof CHARACTER_CONFIG !== 'undefined' && CHARACTER_CONFIG[name]) ? CHARACTER_CONFIG[name] : null;
    return acc + (cfg && cfg.foodUpkeep ? cfg.foodUpkeep : 1);
  }, 0);

  const foodProd = (f.hydroponics || 0) * 2;
  const powerProd = (f.reactor || 0) * 2;
  const foodUse = 5 + teamFoodCost;
  const powerUse = 3 + harshExtraPower;

  state.food += (foodProd - foodUse);
  state.power += (powerProd - powerUse);

  if (f.turret >= 2) state.bunker += 2;
  if (f.infirmary >= 1) state.sanity = Math.min(100, state.sanity + f.infirmary * 3);
  if (f.infirmary >= 3) state.med += 1;

  // Companion Passives
  let teamSanityBonus = 0;
  if (hasGoodTrust('พี่จั่น')) teamSanityBonus += 3;
  if (hasGoodTrust('หมอโอม')) teamSanityBonus += 4;
  if (hasGoodTrust('หมาเฝ้ายาม')) teamSanityBonus += 3;
  if (hasGoodTrust('หมอป่าน')) state.med += 1;
  if (teamSanityBonus > 0) {
    state.sanity = Math.min(100, state.sanity + teamSanityBonus);
  }

  if (state.food < 0) {
    state.sanity -= 20;
    notes.push('⚠️ เสบียงขาดแคลน (-20% สติ)');
  }
  if (state.power < 0) {
    state.sanity -= 10;
    notes.push('⚠️ พลังงานหมด (-10% สติ)');
  }

  const netF = foodProd - foodUse;
  const netP = powerProd - powerUse;
  const fmt = n => (n >= 0 ? `+${n}` : `${n}`);
  const summary = `🌙 สรุปจบวันที่ ${state.day}: เสบียง ${fmt(netF)}, พลังงาน ${fmt(netP)}${notes.length ? ' | ' + notes.join(', ') : ''}`;
  state.logs.unshift(summary);
}

function advanceAfterAction() {
  if (state.actionsLeft > 0) {
    if (state.sanity <= 0) return endGame(false, 'สติแตกและยอมแพ้ต่อความสิ้นหวังในบังเกอร์');
    if (state.phase === 'survival' && state.food <= -10) return endGame(false, 'เสบียงหมดเกลี้ยง คุณอดอาหารตายอย่างโดดเดี่ยว');
    if (state.phase === 'survival' && state.bunker <= 0) return endGame(false, 'บังเกอร์พังทลาย ไม่สามารถต้านทานหายนะได้อีกต่อไป');

    updateUI();
    loadNextEvent();
    return;
  }

  processDailyUpkeep();

  if (state.sanity <= 0) return endGame(false, 'สติแตกและยอมแพ้ต่อความสิ้นหวังในบังเกอร์');
  if (state.phase === 'survival' && state.food <= -10) return endGame(false, 'เสบียงหมดเกลี้ยง คุณอดอาหารตายอย่างโดดเดี่ยว');
  if (state.phase === 'survival' && state.bunker <= 0) return endGame(false, 'บังเกอร์พังทลาย ไม่สามารถต้านทานหายนะได้อีกต่อไป');

  state.day++;
  state.actionsLeft = state.maxActions;
  if (state.phase === 'prep' && state.day > state.maxPrepDays) {
    state.phase = 'survival';
    state.day = 1;
    state.actionsLeft = state.maxActions;
    activePanelTab = 'locations';
    state.logs.unshift(`🚨 วันสิ้นโลก (${state.disaster.name}) เริ่มต้นขึ้นแล้ว! เงินสดกลายเป็นเศษกระดาษ`);
  } else if (state.phase === 'survival' && state.day > state.maxSurvivalDays) {
    return endGame(true, 'คุณฝ่าฟันบททดสอบสุดท้ายของวันสิ้นโลกมาได้สำเร็จ!');
  }

  updateUI();
  loadNextEvent();
}

function handleChoice(choice) {
  let outcome = choice;
  if (choice.risk) {
    const chance = getAdjustedRiskChance(choice.risk.chance);
    const won = Math.random() < chance;
    outcome = won ? choice.risk.success : choice.risk.fail;
  }

  const extraMsg = applyEffects(outcome.effects);
  const prefix = state.phase === 'prologue' ? 'บทนำ' : (state.phase === 'prep' ? `เตรียมการ วันที่ ${state.day}` : `สิ้นโลก วันที่ ${state.day}`);
  state.logs.unshift(`[${prefix}] ${outcome.log}${extraMsg}`);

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

  advanceAfterAction();
}

function calculateEndingReport(isWin, reason) {
  const f = state.facilities || {};
  const totalFacLv = (f.hydroponics || 0) + (f.reactor || 0) + (f.turret || 0) + (f.infirmary || 0);
  const teamCount = Object.keys(state.trust || {}).length;
  const daysSurvived = isWin ? state.maxSurvivalDays : (state.phase === 'survival' ? Math.max(0, state.day - 1) : 0);

  let score = daysSurvived * 25
    + Math.max(0, state.food) * 2
    + Math.max(0, state.bunker) * 3
    + Math.max(0, state.weapon) * 2
    + Math.max(0, state.power) * 2
    + Math.max(0, state.med) * 2
    + Math.max(0, state.sanity) * 3
    + totalFacLv * 45
    + teamCount * 80
    + (state.tvaSurvived ? 150 : 0)
    + (isWin ? 300 : 0);

  let rank = 'F';
  let rankColor = 'text-rose-400 border-rose-500/40 bg-rose-500/10';
  if (isWin) {
    if (score >= 1400) {
      rank = 'SSS';
      rankColor = 'text-amber-300 border-amber-400/60 bg-amber-500/20';
    } else if (score >= 1000) {
      rank = 'S';
      rankColor = 'text-emerald-300 border-emerald-400/60 bg-emerald-500/20';
    } else if (score >= 750) {
      rank = 'A';
      rankColor = 'text-cyan-300 border-cyan-400/50 bg-cyan-500/20';
    } else {
      rank = 'B';
      rankColor = 'text-indigo-300 border-indigo-400/50 bg-indigo-500/20';
    }
  } else if (score >= 300) {
    rank = 'C';
    rankColor = 'text-amber-400 border-amber-500/40 bg-amber-500/10';
  }

  if (!isWin) {
    return {
      icon: '💀',
      endingBadge: 'BAD ENDING — ลูปเวลาที่ล้มเหลว',
      title: 'คุณไม่รอด...',
      desc: reason,
      score,
      rank,
      rankColor,
      teamCount,
      totalFacLv
    };
  }

  // ตรวจสอบฉากจบพิเศษ (Multiple Victory Endings)
  if (state.tvaSurvived) {
    return {
      icon: '⏳',
      endingBadge: 'SECRET ENDING — ผู้เหนือกาลเวลา',
      title: 'ผู้พิชิตเส้นเวลาที่ TVA มิอาจลบเลือน!',
      desc: 'คุณไม่เพียงรอดพ้นวันสิ้นโลกและบททดสอบสุดท้ายมาได้ แต่ยังเอาตัวรอดจากการถูก Prune ของหน่วย TVA จนกลายเป็นตำนานแห่งพหุจักรวาล!',
      score, rank, rankColor, teamCount, totalFacLv
    };
  }
  if ((state.karma || 0) >= 2 && teamCount >= 2 && totalFacLv >= 3) {
    return {
      icon: '🌅',
      endingBadge: 'TRUE ENDING — แสงอรุณแห่งมนุษยชาติ',
      title: 'ผู้กอบกู้อารยธรรมใหม่!',
      desc: 'บังเกอร์ของคุณมีทั้งระบบผลิตทรัพยากรยั่งยืน พันธมิตรที่ไว้ใจกัน และหัวใจที่ไม่ทอดทิ้งเพื่อนมนุษย์ ที่นี่จึงกลายเป็นจุดเริ่มต้นของการฟื้นฟูโลกใบใหม่!',
      score, rank, rankColor, teamCount, totalFacLv
    };
  }
  if ((state.karma || 0) <= -2 || (state.weapon >= 40 && (f.turret || 0) >= 2)) {
    return {
      icon: '⚔️',
      endingBadge: 'WARLORD ENDING — ราชันย์ป้อมปราการเหล็ก',
      title: 'จอมราชันย์แห่งดินแดนรกร้าง!',
      desc: 'ด้วยคลังแสงและป้อมปืนสุดแกร่ง ไม่มีผู้บุกรุกหรือภัยพิบัติใดกล้าแตะต้องอาณาเขตของคุณ คุณปกครองดินแดนหลังวันสิ้นโลกด้วยอำนาจเด็ดขาด!',
      score, rank, rankColor, teamCount, totalFacLv
    };
  }
  if (state.tags.has('ผู้กลับชาติมาเกิดต่างโลก')) {
    return {
      icon: '🌌',
      endingBadge: 'ISEKAI ENDING — มหาปราชญ์ต่างโลก',
      title: 'ปรมาจารย์ผู้ปฏิวัติโลกหลังหายนะ!',
      desc: 'แม้ไม่รู้อนาคตแม้แต่วันเดียว แต่องค์ความรู้จากต่างโลกของคุณก็เปลี่ยนบังเกอร์ใต้ดินให้กลายเป็นศูนย์วิจัยล้ำยุคที่พามนุษยชาติก้าวข้ามวันสิ้นโลก!',
      score, rank, rankColor, teamCount, totalFacLv
    };
  }
  if (state.tags.has('ผู้ใช้เวทย์มนต์')) {
    return {
      icon: '🔮',
      endingBadge: 'ARCANE ENDING — ปราการมนตราอมตะ',
      title: 'จอมขมังเวทย์ผู้พิทักษ์วันสิ้นโลก!',
      desc: 'วงเวทย์และม่านพลังของคุณยืนหยัดต้านทานภัยพิบัติระดับทำลายล้างโลก ผู้รอดชีวิตต่างกล่าวขานถึงบังเกอร์ศักดิ์สิทธิ์ที่ไม่เคยสั่นคลอน!',
      score, rank, rankColor, teamCount, totalFacLv
    };
  }
  if (teamCount >= 3) {
    return {
      icon: '🤝',
      endingBadge: 'SQUAD ENDING — ครอบครัววันโลกแตก',
      title: 'รอดชีวิตพร้อมหน้าครบทีม!',
      desc: 'ท่ามกลางโลกที่ล่มสลาย เสียงหัวเราะและมิตรภาพในบังเกอร์ของคุณยังคงอบอุ่น คุณพาเพื่อนพ้องทุกคนฝ่าวิกฤตมาได้อย่างปลอดภัย!',
      score, rank, rankColor, teamCount, totalFacLv
    };
  }
  if (teamCount === 0) {
    return {
      icon: '🐺',
      endingBadge: 'LONE WOLF ENDING — หมาป่าเดียวดาย',
      title: 'ผู้รอดชีวิตเงาเดียวดาย!',
      desc: 'ไม่ไว้ใจใคร ไม่พึ่งพาใคร คุณบริหารทรัพยากรและยืนหยัดฝ่าคลื่นหายนะทั้งหมดด้วยตัวคนเดียวอย่างเยือกเย็นและสมบูรณ์แบบ!',
      score, rank, rankColor, teamCount, totalFacLv
    };
  }

  return {
    icon: '🏆',
    endingBadge: 'SURVIVOR ENDING — ผู้รอดชีวิตระดับตำนาน',
    title: 'คุณรอดชีวิตจากวันสิ้นโลก!',
    desc: reason,
    score, rank, rankColor, teamCount, totalFacLv
  };
}

function endGame(isWin, reason) {
  document.getElementById('screen-game').classList.add('hidden');
  document.getElementById('screen-end').classList.remove('hidden');

  const rep = calculateEndingReport(isWin, reason);

  document.getElementById('end-icon').textContent = rep.icon;
  const badgeEl = document.getElementById('end-badge');
  if (badgeEl) {
    badgeEl.textContent = rep.endingBadge;
    badgeEl.className = isWin
      ? 'inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
      : 'inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider bg-rose-500/15 text-rose-300 border border-rose-500/40';
  }
  const rankEl = document.getElementById('end-rank');
  if (rankEl) {
    rankEl.textContent = `RANK ${rep.rank} (${rep.score.toLocaleString()} คะแนน)`;
    rankEl.className = `inline-block px-4 py-1.5 rounded-xl text-sm sm:text-base font-extrabold border ${rep.rankColor}`;
  }

  document.getElementById('end-title').textContent = rep.title;
  document.getElementById('end-title').className = isWin ? 'text-2xl sm:text-3xl font-bold text-emerald-400' : 'text-2xl sm:text-3xl font-bold text-rose-400';
  document.getElementById('end-desc').textContent = rep.desc;
  document.getElementById('end-disaster').textContent = state.disaster.name;
  document.getElementById('end-days').textContent = isWin ? `ครบ ${state.maxSurvivalDays} วัน (รอดสมบูรณ์)` : `${state.phase === 'prep' ? 'ช่วงเตรียมการ' : 'วันสิ้นโลก'} วันที่ ${state.day}`;
  document.getElementById('end-div').textContent = `${state.divergence}%`;
  const teamEl = document.getElementById('end-team');
  if (teamEl) teamEl.textContent = `${rep.teamCount} คน / โมดูลรวม Lv.${rep.totalFacLv}`;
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
  const bossEntries = (typeof FINAL_BOSS_EVENTS !== 'undefined')
    ? Object.keys(FINAL_BOSS_EVENTS).map(key => ({ label: `[บอสวันสุดท้าย] ${FINAL_BOSS_EVENTS[key].title}`, pool: 'boss', key: key }))
    : [];

  const allEvents = [
    ...PREP_EVENTS.map((e, i) => ({ label: `[เตรียมการ] ${e.title}`, pool: 'prep', index: i })),
    ...chainEntries,
    ...ANOMALY_EVENTS.map((e, i) => ({ label: `[นอกบท] ${e.title}`, pool: 'anomaly', index: i })),
    ...SURVIVAL_EVENTS.map((e, i) => ({ label: `[วันสิ้นโลก] ${e.title}`, pool: 'survival', index: i })),
    ...bossEntries
  ];

  const eventOptions = allEvents.map((e, idx) => `<option value="${idx}">${e.label}</option>`).join('');
  const quickTags = [
    'พลัง:มิติเก็บของ', 'พลัง:เนตรพยากรณ์', 'พลัง:ระบบร้านค้า',
    'พลัง:กายาเหล็กกล้า', 'พลัง:พฤกษาชีวิต', 'พลัง:จิตสะกดใจ',
    'ผู้ใช้เวทย์มนต์', 'ผู้กลับชาติมาเกิดต่างโลก',
    'มีหมอโอมในทีม', 'มีพี่จั่นในทีม', 'มีหมอในทีม', 'มีหมาเฝ้ายาม',
    'ช่างDIY', 'มีปืน', 'บังเกอร์เหล็ก', 'มีป้อมปืนอัตโนมัติ',
    'สถานะ:บาดเจ็บ', 'สถานะ:ป่วยติดเชื้อ', 'สถานะ:ระบบไฟรั่ว'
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
        <div class="text-xs font-semibold text-slate-400 mb-2">3. เปิด/ปิด พลังระบบ, สถานะ & Tags</div>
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
        <div class="grid grid-cols-3 gap-2">
          <button onclick="warpDebugPhase('prep')" class="py-1.5 bg-amber-600/80 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold">เตรียมการ วันที่ 1</button>
          <button onclick="warpDebugPhase('survival')" class="py-1.5 bg-rose-600/80 hover:bg-rose-500 text-white rounded-lg text-xs font-semibold">วันสิ้นโลก วันที่ 1</button>
          <button onclick="warpDebugFinalDay()" class="py-1.5 bg-purple-600/80 hover:bg-purple-500 text-white rounded-lg text-xs font-semibold">วันสุดท้าย (บอส)</button>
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
  else if (item.pool === 'boss') { ev = FINAL_BOSS_EVENTS[item.key]; mode = 'boss'; }
  else ev = SURVIVAL_EVENTS[item.index];

  document.getElementById('debug-modal').remove();
  renderEvent(ev, mode);
}

function warpDebugPhase(targetPhase) {
  state.phase = targetPhase;
  state.day = 1;
  state.actionsLeft = state.maxActions;
  state.bossTriggered = false;
  state.logs.unshift(`🛠️ [DEBUG] วาร์ปข้ามไปยังเฟส: ${targetPhase}`);
  updateUI();
  loadNextEvent();
  document.getElementById('debug-modal').remove();
}

function warpDebugFinalDay() {
  state.phase = 'survival';
  state.day = state.maxSurvivalDays;
  state.actionsLeft = state.maxActions;
  state.bossTriggered = false;
  state.logs.unshift('🛠️ [DEBUG] วาร์ปเข้าสู่วันสุดท้ายของวันสิ้นโลก (Final Boss)!');
  document.getElementById('debug-modal').remove();
  updateUI();
  loadNextEvent();
}
