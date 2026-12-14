let state = {};

function startGame() {
  const disaster = DISASTERS[Math.floor(Math.random() * DISASTERS.length)];
  state = {
    phase: 'prologue', // 'prologue' | 'prep' | 'survival'
    prologueIndex: 0,
    day: 1,
    maxPrepDays: 10,
    maxSurvivalDays: 10,
    money: 0,
    food: 0,
    bunker: 0,
    tech: 0,
    sanity: 100,
    divergence: 0,
    disaster: disaster,
    tags: new Set(),
    logs: ['คุณสะดุ้งตื่นขึ้นมาจากความตาย...']
  };

  document.getElementById('screen-start').classList.add('hidden');
  document.getElementById('screen-end').classList.add('hidden');
  document.getElementById('screen-game').classList.remove('hidden');

  updateUI();
  loadNextEvent();
}

function updateUI() {
  const badge = document.getElementById('phase-badge');
  const dayTitle = document.getElementById('day-title');

  if (state.phase === 'prologue') {
    badge.textContent = 'บทนำ (Prologue)';
    badge.className = 'text-xs font-bold px-2.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30';
    dayTitle.textContent = `ความทรงจำและจุดเริ่มต้น (${state.prologueIndex + 1}/${PROLOGUE_STEPS.length})`;
  } else if (state.phase === 'prep') {
    badge.textContent = 'ช่วงเตรียมการ (Preparation)';
    badge.className = 'text-xs font-bold px-2.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30';
    const left = state.maxPrepDays - state.day + 1;
    dayTitle.textContent = `วันที่ ${state.day} / ${state.maxPrepDays} (อีก ${left} วันโลกแตก)`;
  } else {
    badge.textContent = `วันสิ้นโลก: ${state.disaster.name}`;
    badge.className = 'text-xs font-bold px-2.5 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30';
    dayTitle.textContent = `เอาชีวิตรอดวันที่ ${state.day} / ${state.maxSurvivalDays}`;
  }

  const fText = document.getElementById('foresight-text');
  if (state.divergence >= 50) {
    fText.innerHTML = `<span class="text-rose-400 font-semibold">[ความทรงจำเริ่มพร่ามัวจากความเพี้ยนไทม์ไลน์!]</span> ${state.disaster.name} — ระวังเหตุการณ์นอกบท!`;
  } else {
    fText.textContent = `${state.disaster.name} — ${state.disaster.hint}`;
  }

  document.getElementById('stat-money').textContent = state.phase === 'survival' ? 'ไร้ค่า' : state.money.toLocaleString();
  document.getElementById('stat-food').textContent = state.food;
  document.getElementById('stat-bunker').textContent = state.bunker;
  document.getElementById('stat-tech').textContent = state.tech;
  document.getElementById('stat-sanity').textContent = `${state.sanity}%`;
  document.getElementById('stat-divergence').textContent = `${state.divergence}%`;

  const tagsEl = document.getElementById('tags-container');
  tagsEl.innerHTML = '';
  state.tags.forEach(tag => {
    const span = document.createElement('span');
    span.className = 'text-[11px] px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-cyan-300';
    span.textContent = `#${tag}`;
    tagsEl.appendChild(span);
  });

  const logEl = document.getElementById('log-container');
  logEl.innerHTML = state.logs.slice(0, 6).map(l => `<div class="border-l-2 border-slate-700 pl-2">${l}</div>`).join('');
}

function loadNextEvent() {
  let ev;
  let isAnomaly = false;

  if (state.phase === 'prologue') {
    ev = PROLOGUE_STEPS[state.prologueIndex];
  } else if (state.phase === 'prep') {
    if (state.divergence > 0 && Math.random() * 100 < state.divergence) {
      ev = ANOMALY_EVENTS[Math.floor(Math.random() * ANOMALY_EVENTS.length)];
      isAnomaly = true;
    } else {
      ev = PREP_EVENTS[Math.floor(Math.random() * PREP_EVENTS.length)];
    }
  } else {
    ev = SURVIVAL_EVENTS[Math.floor(Math.random() * SURVIVAL_EVENTS.length)];
  }

  const typeEl = document.getElementById('event-type');
  if (state.phase === 'prologue') {
    typeEl.textContent = '📖 บทนำก่อนเริ่มนับถอยหลัง';
    typeEl.className = 'text-xs font-bold uppercase tracking-wider text-indigo-400';
  } else if (isAnomaly) {
    typeEl.textContent = '🚨 เหตุการณ์นอกบท (ANOMALY)';
    typeEl.className = 'text-xs font-bold uppercase tracking-wider text-rose-400';
  } else {
    typeEl.textContent = state.phase === 'prep' ? 'เหตุการณ์ช่วงเตรียมการ' : 'บททดสอบเอาชีวิตรอด';
    typeEl.className = 'text-xs font-semibold uppercase tracking-wider text-cyan-400';
  }

  document.getElementById('event-title').textContent = ev.title;
  const rawDesc = ev.descTemplate ? ev.descTemplate.replace('{pastDeath}', state.disaster.pastDeath) : ev.desc;
  document.getElementById('event-desc').textContent = rawDesc;

  const choicesEl = document.getElementById('choices-container');
  choicesEl.innerHTML = '';

  let enabledCount = 0;

  ev.choices.forEach(choice => {
    const btn = document.createElement('button');
    const lackMoney = choice.reqMoney && state.money < choice.reqMoney;
    const lackTag = choice.reqTag && !state.tags.has(choice.reqTag);
    const disabled = lackMoney || lackTag;

    if (!disabled) enabledCount++;

    btn.disabled = disabled;
    btn.className = disabled
      ? 'w-full text-left p-3.5 rounded-xl border border-slate-800 bg-slate-950/40 text-slate-600 cursor-not-allowed text-sm'
      : 'w-full text-left p-3.5 rounded-xl border border-slate-700 bg-slate-800/60 hover:bg-slate-800 hover:border-emerald-500/60 text-slate-100 transition text-sm sm:text-base active:scale-[0.99]';

    btn.innerHTML = choice.text
      + (lackMoney ? ' <span class="text-xs text-rose-500">(เงินไม่พอ)</span>' : '')
      + (lackTag ? ' <span class="text-xs text-rose-500">(ขาดเงื่อนไข)</span>' : '');
    btn.onclick = () => handleChoice(choice);
    choicesEl.appendChild(btn);
  });

  // Safety Net: ป้องกัน Softlock 100% หากทุกตัวเลือกถูกปิด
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
  if (effects.tech) state.tech += effects.tech;
  if (effects.sanity) state.sanity = Math.min(100, state.sanity + effects.sanity);
  if (effects.divergence) state.divergence = Math.min(100, state.divergence + effects.divergence);
  if (effects.addTag) state.tags.add(effects.addTag);
  if (effects.skipDays) state.day = Math.min(state.day + effects.skipDays, state.maxPrepDays);

  if (effects.checkDisasterPriority) {
    if (state.disaster.priority === 'tech') {
      state.tech -= 15;
      if (state.tech < 0) {
        state.sanity -= 25;
        extraMsg = ' (พลังงานไม่พอ! -25% สุขภาพจิต)';
      }
    } else {
      state.bunker -= 15;
      if (state.bunker < 0) {
        state.sanity -= 25;
        extraMsg = ' (บังเกอร์ร้าวหนัก! -25% สุขภาพจิต)';
      }
    }
  }
  return extraMsg;
}

function handleChoice(choice) {
  const extraMsg = applyEffects(choice.effects);
  const prefix = state.phase === 'prologue' ? 'บทนำ' : (state.phase === 'prep' ? `เตรียมการ วันที่ ${state.day}` : `สิ้นโลก วันที่ ${state.day}`);
  state.logs.unshift(`[${prefix}] ${choice.log}${extraMsg}`);

  // เปลี่ยนเฟสจาก Prologue -> Prep
  if (state.phase === 'prologue') {
    state.prologueIndex++;
    if (state.prologueIndex >= PROLOGUE_STEPS.length) {
      state.phase = 'prep';
      state.day = 1;
      state.logs.unshift('⏳ นับถอยหลัง 10 วันก่อนวันสิ้นโลกเริ่มต้นขึ้นแล้ว!');
    }
    updateUI();
    loadNextEvent();
    return;
  }

  // หักทรัพยากรรายวันในช่วงวันสิ้นโลก
  if (state.phase === 'survival') {
    state.food -= 5;
    state.tech -= 3;
    if (state.food < 0) state.sanity -= 20;
  }

  // เช็กเงื่อนไขตาย
  if (state.sanity <= 0) return endGame(false, 'สติแตกและยอมแพ้ต่อความสิ้นหวังในบังเกอร์');
  if (state.phase === 'survival' && state.food <= -10) return endGame(false, 'เสบียงหมดเกลี้ยง คุณอดอาหารตายอย่างโดดเดี่ยว');
  if (state.phase === 'survival' && state.bunker <= 0) return endGame(false, 'บังเกอร์พังทลาย ไม่สามารถต้านทานหายนะได้อีกต่อไป');

  // เดินวันถัดไป
  state.day++;
  if (state.phase === 'prep' && state.day > state.maxPrepDays) {
    state.phase = 'survival';
    state.day = 1;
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
  document.getElementById('end-days').textContent = isWin ? 'ครบ 10 วัน (รอดสมบูรณ์)' : `${state.phase === 'prep' ? 'ช่วงเตรียมการ' : 'วันสิ้นโลก'} วันที่ ${state.day}`;
  document.getElementById('end-div').textContent = `${state.divergence}%`;
}
