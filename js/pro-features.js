/* ==========================================================================
   PRO FEATURES: Smart Flashcards, Live Speaking, 60s Blitz, Roleplays,
   Dictation Trainer & Offline PWA Registration
   ========================================================================== */

// ------------------------------------------------------------
// 0. AUDIO TONE HELPER (Web Audio API — zero external files)
// ------------------------------------------------------------
function proTone_(type) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    if (type === 'ok') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === 'bad') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.setValueAtTime(165, now + 0.1);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.12);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  } catch (e) {}
}

function speakAtRate_(text, rate) {
  if (!('speechSynthesis' in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = rate || 1.0;
    window.speechSynthesis.speak(u);
  } catch (e) {
    speak(text);
  }
}

// ------------------------------------------------------------
// 1. SUB-NAVEGACIÓN DE RETOS PRO (⚡ 60s | 🎙️ Voz | 🗣️ Diálogo | 🎧 Dictado)
// ------------------------------------------------------------
function switchProSub(sub) {
  const views = {
    blitz: 'pro-blitz-view',
    speak: 'pro-speak-view',
    roleplay: 'pro-roleplay-view',
    dictation: 'pro-dictation-view'
  };
  const btns = {
    blitz: 'probtn-blitz',
    speak: 'probtn-speak',
    roleplay: 'probtn-roleplay',
    dictation: 'probtn-dictation'
  };
  Object.keys(views).forEach(k => {
    const active = k === sub;
    document.getElementById(views[k])?.classList.toggle('hidden', !active);
    const btn = document.getElementById(btns[k]);
    if (btn) {
      btn.className = active
        ? 'flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 min-h-[44px] sm:min-h-[40px] px-1 rounded-xl font-extrabold transition bg-white text-indigo-700 shadow-sm'
        : 'flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 min-h-[44px] sm:min-h-[40px] px-1 rounded-xl font-extrabold transition text-slate-600';
    }
  });
  if (sub === 'speak' && !proSpeakInitialized) initSpeakingTrainer();
  if (sub === 'roleplay' && !proRoleplayInitialized) initRoleplayView();
  if (sub === 'dictation' && !proDictInitialized) initDictationTrainer('all');
}

// ------------------------------------------------------------
// 2. REPASO INTELIGENTE EN FLASHCARDS (😅 Me costó / ✅ Ya me la sé)
// ------------------------------------------------------------
function getHardCardsMap_() {
  if (!state.hardCards || typeof state.hardCards !== 'object') state.hardCards = {};
  return state.hardCards;
}

function getHardCardCount() {
  return Object.keys(getHardCardsMap_()).length;
}

function isCardHard(card) {
  return !!(card && getHardCardsMap_()[card.en]);
}

function markCurrentCardHard() {
  const cards = getFilteredFlashcards();
  if (!cards.length) return;
  const card = cards[currentCardIndex];
  if (!card) return;
  const map = getHardCardsMap_();
  map[card.en] = true;
  saveState();
  renderVocabCategories();
  showToast('😅 Guardada en "Mis Difíciles"');
  nextCard();
}

function markCurrentCardEasy() {
  const cards = getFilteredFlashcards();
  if (!cards.length) return;
  const card = cards[currentCardIndex];
  if (!card) return;
  const map = getHardCardsMap_();
  const wasHard = !!map[card.en];
  if (wasHard) delete map[card.en];
  saveState();
  awardXp(3);
  proTone_('ok');
  renderVocabCategories();
  showToast(wasHard ? '✅ ¡Dominada! Quitada de Difíciles (+3 XP)' : '✅ ¡Dominada! (+3 XP)');
  if (currentVocabCat === '__HARD__' && getHardCardCount() === 0) {
    currentVocabCat = 'Todas';
    currentCardIndex = 0;
    renderVocabCategories();
    renderVocabContent();
    return;
  }
  nextCard();
}

// ------------------------------------------------------------
// 3. RECONOCIMIENTO DE VOZ EN VIVO (Web Speech API)
// ------------------------------------------------------------
const SPEAK_PHRASES = [
  { level: 'B3', en: 'I woke up at half past six and drank a cup of coffee.', es: 'Me desperté a las 6:30 y tomé una taza de café.' },
  { level: 'B3', en: 'She did not buy the tickets at noon.', es: 'Ella no compró los boletos al mediodía.' },
  { level: 'B3', en: 'They arrived at the station at quarter past seven.', es: 'Ellos llegaron a la estación a las 7:15.' },
  { level: 'B3', en: 'Yesterday I visited my grandmother and watched a movie.', es: 'Ayer visité a mi abuela y vi una película.' },
  { level: 'B3', en: 'Excuse me, what time is it? It is a quarter to eight.', es: 'Disculpa, ¿qué hora es? Falta un cuarto para las ocho.' },
  { level: 'B1', en: 'Next year I am going to study English every day.', es: 'El próximo año voy a estudiar inglés todos los días.' },
  { level: 'B1', en: 'I have been living in my city for many years.', es: 'He estado viviendo en mi ciudad por muchos años.' },
  { level: 'B1', en: 'If I practice every day, I will speak with confidence.', es: 'Si practico todos los días, hablaré con confianza.' },
  { level: 'B2', en: 'Although it was raining, we decided to go for a walk.', es: 'Aunque estaba lloviendo, decidimos salir a caminar.' },
  { level: 'B2', en: 'If I had known earlier, I would have helped you.', es: 'Si lo hubiera sabido antes, te habría ayudado.' }
];

let proSpeakInitialized = false;
let proSpeakIdx = 0;
let activeRecognition = null;

function normalizeWords_(str) {
  return (str || '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

function compareSpokenText_(target, spoken) {
  const targetWords = normalizeWords_(target);
  const spokenSet = new Set(normalizeWords_(spoken));
  let matched = 0;
  const chips = targetWords.map(w => {
    const ok = spokenSet.has(w);
    if (ok) matched++;
    return `<span class="inline-block px-2 py-0.5 rounded-lg text-xs font-extrabold ${ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">${escapeHtml(w)}</span>`;
  });
  const pct = targetWords.length ? Math.round((matched / targetWords.length) * 100) : 0;
  return { pct, chipsHtml: chips.join(' ') };
}

function runSpeechCheck_(targetText, statusEl, resultEl, onDone) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    if (resultEl) {
      resultEl.classList.remove('hidden');
      resultEl.innerHTML = `<div class="text-amber-800 font-bold">⚠️ Tu navegador no soporta reconocimiento de voz directo. Usa Chrome o Edge en Android/PC para hablar con micrófono.</div>`;
    }
    return;
  }
  try { if (activeRecognition) activeRecognition.stop(); } catch (e) {}
  const rec = new SR();
  activeRecognition = rec;
  rec.lang = 'en-US';
  rec.interimResults = false;
  rec.maxAlternatives = 1;

  if (statusEl) statusEl.textContent = '🔴 Escuchando... habla ahora en inglés';

  rec.onresult = event => {
    const transcript = event.results[0][0].transcript || '';
    const { pct, chipsHtml } = compareSpokenText_(targetText, transcript);
    if (statusEl) statusEl.textContent = '🎙️ Hablar de nuevo';
    if (resultEl) {
      resultEl.classList.remove('hidden');
      const good = pct >= 75;
      if (good) { awardXp(10); proTone_('ok'); }
      else proTone_('bad');
      resultEl.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="font-black ${good ? 'text-emerald-700' : 'text-amber-700'}">${good ? '🎉 ¡Muy bien!' : '💪 Casi — intenta otra vez'} (${pct}%)</span>
          ${good ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">+10 XP</span>' : ''}
        </div>
        <div class="text-[11px] text-slate-600">Escuché: <em>"${escapeHtml(transcript)}"</em></div>
        <div class="flex flex-wrap gap-1 pt-1">${chipsHtml}</div>
      `;
    }
    if (onDone) onDone(pct, transcript);
  };

  rec.onerror = err => {
    if (statusEl) statusEl.textContent = '🎙️ Hablar en inglés';
    if (resultEl) {
      resultEl.classList.remove('hidden');
      const msg = err.error === 'not-allowed'
        ? 'Permiso de micrófono denegado. Actívalo en el candado de la barra de dirección.'
        : 'No pude escucharte claro. Intenta hablar un poco más cerca del micrófono.';
      resultEl.innerHTML = `<div class="text-rose-700 font-bold">⚠️ ${msg}</div>`;
    }
  };

  rec.onend = () => {
    if (statusEl && statusEl.textContent.includes('Escuchando')) {
      statusEl.textContent = '🎙️ Hablar en inglés';
    }
  };

  rec.start();
}

function initSpeakingTrainer() {
  proSpeakInitialized = true;
  renderSpeakingCard();
}

function renderSpeakingCard() {
  const item = SPEAK_PHRASES[proSpeakIdx];
  if (!item) return;
  const lvl = document.getElementById('speak-level-badge');
  const cnt = document.getElementById('speak-counter');
  const en = document.getElementById('speak-target-en');
  const es = document.getElementById('speak-target-es');
  const res = document.getElementById('speak-result-box');
  if (lvl) lvl.textContent = item.level;
  if (cnt) cnt.textContent = `${proSpeakIdx + 1} / ${SPEAK_PHRASES.length}`;
  if (en) en.textContent = item.en;
  if (es) es.textContent = `🇪🇸 ${item.es}`;
  if (res) { res.classList.add('hidden'); res.innerHTML = ''; }
}

function nextSpeakingPhrase() {
  proSpeakIdx = (proSpeakIdx + 1) % SPEAK_PHRASES.length;
  renderSpeakingCard();
}

function prevSpeakingPhrase() {
  proSpeakIdx = (proSpeakIdx - 1 + SPEAK_PHRASES.length) % SPEAK_PHRASES.length;
  renderSpeakingCard();
}

function speakCurrentTarget(rate) {
  const custom = (document.getElementById('speak-custom-input')?.value || '').trim();
  const target = custom || (SPEAK_PHRASES[proSpeakIdx] && SPEAK_PHRASES[proSpeakIdx].en) || '';
  speakAtRate_(target, rate || 1.0);
}

function startSpeakingPractice() {
  const custom = (document.getElementById('speak-custom-input')?.value || '').trim();
  const target = custom || (SPEAK_PHRASES[proSpeakIdx] && SPEAK_PHRASES[proSpeakIdx].en) || '';
  runSpeechCheck_(
    target,
    document.getElementById('speak-mic-btn'),
    document.getElementById('speak-result-box')
  );
}

function startQuickCardSpeak() {
  const cards = getFilteredFlashcards();
  if (!cards.length) return;
  const card = cards[currentCardIndex];
  if (!card) return;
  runSpeechCheck_(
    card.en,
    document.getElementById('fc-mic-btn'),
    document.getElementById('fc-mic-result')
  );
}

// ------------------------------------------------------------
// 4. RETO RELÁMPAGO 60s (IRREGULARES Y SONIDOS -ED)
// ------------------------------------------------------------
const BLITZ_IRREGULAR = [
  ['Wake', 'Woke'], ['Come', 'Came'], ['Give', 'Gave'], ['Feed', 'Fed'],
  ['Have', 'Had'], ['Do', 'Did'], ['Drink', 'Drank'], ['Catch', 'Caught'],
  ['Eat', 'Ate'], ['Write', 'Wrote'], ['Feel', 'Felt'], ['Go', 'Went'],
  ['Buy', 'Bought'], ['Sleep', 'Slept'], ['Make', 'Made'], ['Take', 'Took'],
  ['See', 'Saw'], ['Say', 'Said'], ['Tell', 'Told'], ['Speak', 'Spoke'],
  ['Leave', 'Left'], ['Meet', 'Met'], ['Drive', 'Drove'], ['Spend', 'Spent'],
  ['Think', 'Thought'], ['Know', 'Knew'], ['Get', 'Got']
];

const BLITZ_ED = [
  ['Helped', '/t/'], ['Worked', '/t/'], ['Walked', '/t/'], ['Looked', '/t/'],
  ['Cooked', '/t/'], ['Watched', '/t/'], ['Kissed', '/t/'], ['Finished', '/t/'], ['Brushed', '/t/'],
  ['Called', '/d/'], ['Cleaned', '/d/'], ['Filled', '/d/'], ['Followed', '/d/'],
  ['Offered', '/d/'], ['Loved', '/d/'], ['Played', '/d/'], ['Arrived', '/d/'],
  ['Accepted', '/id/'], ['Needed', '/id/'], ['Wanted', '/id/'], ['Repeated', '/id/'],
  ['Dated', '/id/'], ['Ended', '/id/'], ['Expected', '/id/'], ['Visited', '/id/'],
  ['Started', '/id/'], ['Completed', '/id/']
];

let blitzMode = 'mixed';
let blitzTimer = null;
let blitzTimeLeft = 60;
let blitzScore = 0;
let blitzCombo = 0;
let blitzCurrent = null;

function setBlitzMode(mode) {
  blitzMode = mode || 'mixed';
  document.querySelectorAll('.blitz-mode-btn').forEach(btn => {
    const active = btn.dataset.bmode === blitzMode;
    btn.className = active
      ? 'blitz-mode-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 text-slate-950'
      : 'blitz-mode-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });
}

function getBlitzBest_() {
  try { return parseInt(localStorage.getItem('ingles_blitz_best') || '0', 10) || 0; } catch (e) { return 0; }
}

function saveBlitzBest_(val) {
  try {
    if (val > getBlitzBest_()) localStorage.setItem('ingles_blitz_best', String(val));
  } catch (e) {}
}

function startBlitzGame() {
  clearInterval(blitzTimer);
  blitzTimeLeft = 60;
  blitzScore = 0;
  blitzCombo = 0;
  document.getElementById('blitz-idle')?.classList.add('hidden');
  document.getElementById('blitz-over')?.classList.add('hidden');
  document.getElementById('blitz-play')?.classList.remove('hidden');
  updateBlitzHud_();
  nextBlitzQuestion_();
  blitzTimer = setInterval(() => {
    blitzTimeLeft--;
    updateBlitzHud_();
    if (blitzTimeLeft <= 0) finishBlitzGame_();
  }, 1000);
}

function updateBlitzHud_() {
  const t = document.getElementById('blitz-time');
  const s = document.getElementById('blitz-score');
  const c = document.getElementById('blitz-combo');
  const b = document.getElementById('blitz-best');
  if (t) t.textContent = `${blitzTimeLeft}s`;
  if (s) s.textContent = String(blitzScore);
  if (c) c.textContent = `🔥 x${blitzCombo}`;
  if (b) b.textContent = String(getBlitzBest_());
}

function nextBlitzQuestion_() {
  const pickIrreg = blitzMode === 'irregular' || (blitzMode === 'mixed' && Math.random() < 0.55);
  const promptEl = document.getElementById('blitz-prompt');
  const wordEl = document.getElementById('blitz-word');
  const optsEl = document.getElementById('blitz-options');
  if (!promptEl || !wordEl || !optsEl) return;

  if (pickIrreg) {
    const pair = BLITZ_IRREGULAR[Math.floor(Math.random() * BLITZ_IRREGULAR.length)];
    const distractors = shuffleArr_(BLITZ_IRREGULAR.filter(p => p[1] !== pair[1])).slice(0, 2).map(p => p[1]);
    const opts = shuffleArr_([pair[1], ...distractors]);
    blitzCurrent = { kind: 'irreg', word: pair[0], answer: pair[1], speakWord: pair[1] };
    promptEl.textContent = '¿Cuál es el pasado irregular de...';
    wordEl.textContent = pair[0];
    optsEl.innerHTML = opts.map(o => `
      <button type="button" onclick="answerBlitz('${escapeAttr(o)}')" class="min-h-[48px] px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 font-black text-sm text-slate-900 active:scale-95 transition">
        ${escapeHtml(o)}
      </button>
    `).join('');
  } else {
    const pair = BLITZ_ED[Math.floor(Math.random() * BLITZ_ED.length)];
    const opts = ['/t/', '/d/', '/id/'];
    blitzCurrent = { kind: 'ed', word: pair[0], answer: pair[1], speakWord: pair[0] };
    promptEl.textContent = '¿Cómo suena la terminación -ed de...';
    wordEl.textContent = pair[0];
    optsEl.innerHTML = opts.map(o => `
      <button type="button" onclick="answerBlitz('${escapeAttr(o)}')" class="min-h-[48px] px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-amber-50 border border-slate-200 font-mono font-black text-base text-slate-900 active:scale-95 transition">
        ${escapeHtml(o)}
      </button>
    `).join('');
  }
}

function answerBlitz(choice) {
  if (!blitzCurrent) return;
  const fb = document.getElementById('blitz-feedback');
  const ok = choice === blitzCurrent.answer;
  if (ok) {
    blitzCombo++;
    blitzScore += 10 + Math.min(blitzCombo * 2, 10);
    proTone_('ok');
    if (fb) {
      fb.className = 'text-xs font-extrabold text-emerald-700 text-center min-h-[20px]';
      fb.textContent = `✅ ¡Correcto! ${blitzCurrent.word} → ${blitzCurrent.answer}`;
    }
  } else {
    blitzCombo = 0;
    proTone_('bad');
    if (fb) {
      fb.className = 'text-xs font-extrabold text-rose-700 text-center min-h-[20px]';
      fb.textContent = `❌ Era ${blitzCurrent.answer} (${blitzCurrent.word})`;
    }
  }
  updateBlitzHud_();
  nextBlitzQuestion_();
}

function finishBlitzGame_() {
  clearInterval(blitzTimer);
  saveBlitzBest_(blitzScore);
  const xpGain = Math.max(5, Math.round(blitzScore / 8));
  awardXp(xpGain);
  proTone_('finish');
  document.getElementById('blitz-play')?.classList.add('hidden');
  document.getElementById('blitz-over')?.classList.remove('hidden');
  const finalScore = document.getElementById('blitz-final-score');
  const finalBest = document.getElementById('blitz-final-best');
  const finalXp = document.getElementById('blitz-final-xp');
  if (finalScore) finalScore.textContent = String(blitzScore);
  if (finalBest) finalBest.textContent = String(getBlitzBest_());
  if (finalXp) finalXp.textContent = `+${xpGain} XP`;
  updateBlitzHud_();
}

// ------------------------------------------------------------
// 5. MINI-DIÁLOGOS INTERACTIVOS (ROLEPLAY)
// ------------------------------------------------------------
const ROLEPLAYS = [
  {
    id: 'time',
    title: '🕐 Preguntar la Hora (B3)',
    partner: 'Alex',
    turns: [
      {
        partnerEn: 'Excuse me! Do you have the time? My phone battery died.',
        partnerEs: '¡Disculpa! ¿Tienes la hora? Se murió la batería de mi teléfono.',
        options: [
          { en: 'Sure! It is quarter past eight.', es: '¡Claro! Son las ocho y cuarto.', ok: true },
          { en: 'Sure! It is 20:15 PM at night.', es: 'Error: no se usa 24h ni PM + at night.', ok: false }
        ]
      },
      {
        partnerEn: 'Oh, thank you! What time does the next bus arrive?',
        partnerEs: '¡Oh, gracias! ¿A qué hora llega el próximo autobús?',
        options: [
          { en: 'It arrives at half past eight.', es: 'Llega a las ocho y media.', ok: true },
          { en: 'It arrives in eight thirty.', es: 'Error: con horas exactas se usa "at", no "in".', ok: false }
        ]
      },
      {
        partnerEn: 'Great, I still have fifteen minutes! Thanks a lot.',
        partnerEs: '¡Genial, todavía tengo quince minutos! Muchas gracias.',
        options: [
          { en: 'You are welcome! Have a great day.', es: '¡De nada! Que tengas un excelente día.', ok: true },
          { en: 'Yes, I did not have time.', es: 'No corresponde a la despedida.', ok: false }
        ]
      }
    ]
  },
  {
    id: 'yesterday',
    title: '⏪ ¿Qué hiciste ayer? (B3)',
    partner: 'Sofia',
    turns: [
      {
        partnerEn: 'Hi! Did you have a busy day yesterday?',
        partnerEs: '¡Hola! ¿Tuviste un día ocupado ayer?',
        options: [
          { en: 'Yes, I did! I woke up at six thirty and worked all morning.', es: '¡Sí! Me desperté a las 6:30 y trabajé toda la mañana.', ok: true },
          { en: 'Yes, I wake up yesterday and work.', es: 'Error: falta conjugar los verbos en pasado (woke up / worked).', ok: false }
        ]
      },
      {
        partnerEn: 'Wow! Did you eat breakfast at home?',
        partnerEs: '¡Guau! ¿Desayunaste en casa?',
        options: [
          { en: "No, I didn't eat at home. I bought a sandwich on the way.", es: 'No, no comí en casa. Compré un sándwich en el camino.', ok: true },
          { en: "No, I didn't ate at home. I buyed a sandwich.", es: 'Error: después de didn\'t va verbo base (eat), y pasado de buy es bought.', ok: false }
        ]
      },
      {
        partnerEn: 'And what did you do last night?',
        partnerEs: '¿Y qué hiciste anoche?',
        options: [
          { en: 'I watched a movie and went to bed at ten o\'clock.', es: 'Vi una película y me acosté a las diez en punto.', ok: true },
          { en: 'I watching a movie and go to bed.', es: 'Error: en pasado simple usamos watched y went.', ok: false }
        ]
      }
    ]
  },
  {
    id: 'restaurant',
    title: '🍽️ En el Restaurante (B1)',
    partner: 'Waiter',
    turns: [
      {
        partnerEn: 'Good evening! Welcome. Are you ready to order?',
        partnerEs: '¡Buenas noches! Bienvenido. ¿Está listo para ordenar?',
        options: [
          { en: 'Yes, I would like the grilled chicken and a glass of water, please.', es: 'Sí, me gustaría el pollo a la plancha y un vaso de agua, por favor.', ok: true },
          { en: 'Give me chicken now.', es: 'Demasiado brusco; en inglés se usa "I would like... please".', ok: false }
        ]
      },
      {
        partnerEn: 'Excellent choice. Would you like anything for dessert later?',
        partnerEs: 'Excelente elección. ¿Le gustaría algo de postre después?',
        options: [
          { en: 'No, thank you. Just the main dish for now.', es: 'No, gracias. Solo el plato principal por ahora.', ok: true },
          { en: 'I am going to eat yesterday.', es: 'Mezcla futuro (going to) con pasado (yesterday).', ok: false }
        ]
      }
    ]
  },
  {
    id: 'interview',
    title: '💼 Entrevista Laboral (B2)',
    partner: 'Interviewer',
    turns: [
      {
        partnerEn: 'Thank you for coming. Could you tell me about your recent experience?',
        partnerEs: 'Gracias por venir. ¿Podrías contarme sobre tu experiencia reciente?',
        options: [
          { en: 'I have been working in customer support for three years, and I really enjoy solving problems.', es: 'He estado trabajando en soporte al cliente por 3 años y disfruto resolver problemas.', ok: true },
          { en: 'I work three years ago and I am enjoy.', es: 'Estructura incorrecta para experiencia continua.', ok: false }
        ]
      },
      {
        partnerEn: 'What would you do if a client was upset about a delay?',
        partnerEs: '¿Qué harías si un cliente estuviera molesto por un retraso?',
        options: [
          { en: 'If a client were upset, I would listen calmly and offer a clear solution.', es: 'Si un cliente estuviera molesto, escucharía con calma y ofrecería una solución clara.', ok: true },
          { en: 'If a client was upset, I will leave.', es: 'Error de 2° condicional (usa would + verbo base).', ok: false }
        ]
      }
    ]
  }
];

let proRoleplayInitialized = false;
let currentRoleplay = ROLEPLAYS[0];
let rpTurnIdx = 0;
let rpShowEs = false;

function initRoleplayView() {
  proRoleplayInitialized = true;
  const sel = document.getElementById('rp-scenario-select');
  if (sel) {
    sel.innerHTML = ROLEPLAYS.map(r => `<option value="${r.id}">${escapeHtml(r.title)}</option>`).join('');
  }
  startRoleplay(ROLEPLAYS[0].id);
}

function startRoleplay(id) {
  currentRoleplay = ROLEPLAYS.find(r => r.id === id) || ROLEPLAYS[0];
  rpTurnIdx = 0;
  const log = document.getElementById('rp-chat-log');
  if (log) log.innerHTML = '';
  renderRoleplayTurn_();
}

function toggleRoleplayEs() {
  rpShowEs = !rpShowEs;
  document.querySelectorAll('.rp-es-line').forEach(el => el.classList.toggle('hidden', !rpShowEs));
}

function renderRoleplayTurn_() {
  const log = document.getElementById('rp-chat-log');
  const optsBox = document.getElementById('rp-options-box');
  if (!log || !optsBox) return;

  if (rpTurnIdx >= currentRoleplay.turns.length) {
    awardXp(15);
    proTone_('finish');
    optsBox.innerHTML = `
      <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center space-y-2">
        <div class="font-black text-emerald-800 text-sm">🏆 ¡Diálogo Completado! (+15 XP)</div>
        <button type="button" onclick="startRoleplay('${currentRoleplay.id}')" class="px-4 py-2 rounded-xl bg-emerald-600 text-white font-extrabold text-xs active:scale-95">↺ Practicar de nuevo</button>
      </div>
    `;
    return;
  }

  const turn = currentRoleplay.turns[rpTurnIdx];
  log.insertAdjacentHTML('beforeend', `
    <div class="flex items-start gap-2">
      <div class="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-black shrink-0">${escapeHtml(currentRoleplay.partner[0])}</div>
      <button type="button" onclick="speak('${escapeAttr(turn.partnerEn)}')" class="text-left bg-slate-100 hover:bg-indigo-50 border border-slate-200 rounded-2xl rounded-tl-sm px-3.5 py-2.5 max-w-[85%] space-y-1">
        <div class="text-xs font-bold text-slate-900">${escapeHtml(turn.partnerEn)} <span class="ml-1">🔊</span></div>
        <div class="rp-es-line ${rpShowEs ? '' : 'hidden'} text-[11px] text-slate-500">🇪🇸 ${escapeHtml(turn.partnerEs)}</div>
      </button>
    </div>
  `);
  speak(turn.partnerEn);

  const shuffled = shuffleArr_(turn.options);
  optsBox.innerHTML = `
    <div class="text-[11px] font-black text-slate-500 uppercase">Elige tu respuesta natural:</div>
    ${shuffled.map((o, i) => `
      <button type="button" onclick="chooseRoleplayOption(${o.ok}, '${escapeAttr(o.en)}', '${escapeAttr(o.es)}')" class="w-full text-left bg-white hover:bg-indigo-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 active:scale-[0.99] transition">
        ${escapeHtml(o.en)}
      </button>
    `).join('')}
  `;
}

function chooseRoleplayOption(isOk, enText, esText) {
  const fb = document.getElementById('rp-feedback');
  if (!isOk) {
    proTone_('bad');
    if (fb) {
      fb.className = 'rounded-xl p-2.5 text-xs font-bold bg-rose-50 border border-rose-200 text-rose-800';
      fb.textContent = `❌ ${esText}`;
    }
    return;
  }
  proTone_('ok');
  if (fb) { fb.className = 'hidden'; fb.textContent = ''; }
  const log = document.getElementById('rp-chat-log');
  if (log) {
    log.insertAdjacentHTML('beforeend', `
      <div class="flex justify-end">
        <button type="button" onclick="speak('${escapeAttr(enText)}')" class="text-left bg-indigo-600 text-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 max-w-[85%] space-y-1">
          <div class="text-xs font-bold">${escapeHtml(enText)} <span class="ml-1">🔊</span></div>
          <div class="rp-es-line ${rpShowEs ? '' : 'hidden'} text-[11px] text-indigo-100">🇪🇸 ${escapeHtml(esText)}</div>
        </button>
      </div>
    `);
  }
  rpTurnIdx++;
  setTimeout(renderRoleplayTurn_, 450);
}

// ------------------------------------------------------------
// 6. ENTRENADOR DE OÍDO / DICTADO
// ------------------------------------------------------------
const DICTATION_ITEMS = [
  { cat: 'time', en: 'It is quarter past seven.', es: 'Son las siete y cuarto (7:15).' },
  { cat: 'time', en: 'It is half past eight.', es: 'Son las ocho y media (8:30).' },
  { cat: 'time', en: 'It is a quarter to eight.', es: 'Falta un cuarto para las ocho (7:45).' },
  { cat: 'time', en: 'The class starts at seven oh five.', es: 'La clase empieza a las siete y cinco (7:05).' },
  { cat: 'past', en: 'I visited my grandmother yesterday.', es: 'Visité a mi abuela ayer.' },
  { cat: 'past', en: 'She drank a cup of coffee before class.', es: 'Ella tomó una taza de café antes de clase.' },
  { cat: 'past', en: 'She did not buy the tickets at noon.', es: 'Ella no compró los boletos al mediodía.' },
  { cat: 'past', en: 'Did you wake up early yesterday?', es: '¿Te despertaste temprano ayer?' },
  { cat: 'past', en: 'We watched a movie last night.', es: 'Vimos una película anoche.' },
  { cat: 'b1b2', en: 'I am going to study English tomorrow.', es: 'Voy a estudiar inglés mañana.' },
  { cat: 'b1b2', en: 'She has lived here for five years.', es: 'Ella ha vivido aquí por cinco años.' },
  { cat: 'b1b2', en: 'If I study hard, I will pass the exam.', es: 'Si estudio duro, pasaré el examen.' }
];

let proDictInitialized = false;
let dictPool = [];
let dictIdx = 0;

function initDictationTrainer(cat) {
  proDictInitialized = true;
  const f = cat || 'all';
  document.querySelectorAll('.dict-filter-btn').forEach(btn => {
    const active = btn.dataset.dfilter === f;
    btn.className = active
      ? 'dict-filter-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white'
      : 'dict-filter-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });
  dictPool = shuffleArr_(f === 'all' ? [...DICTATION_ITEMS] : DICTATION_ITEMS.filter(x => x.cat === f));
  dictIdx = 0;
  renderDictationItem_();
}

function renderDictationItem_() {
  const item = dictPool[dictIdx];
  if (!item) return;
  const cnt = document.getElementById('dict-counter');
  const inp = document.getElementById('dict-input');
  const fb = document.getElementById('dict-feedback');
  if (cnt) cnt.textContent = `${dictIdx + 1} / ${dictPool.length}`;
  if (inp) inp.value = '';
  if (fb) { fb.classList.add('hidden'); fb.innerHTML = ''; }
}

function playDictationAudio(rate) {
  const item = dictPool[dictIdx];
  if (item) speakAtRate_(item.en, rate || 1.0);
}

function checkDictationAnswer() {
  const item = dictPool[dictIdx];
  const inp = document.getElementById('dict-input');
  const fb = document.getElementById('dict-feedback');
  if (!item || !inp || !fb) return;
  const typed = inp.value.trim();
  if (!typed) {
    showToast('✍️ Escribe lo que escuchaste primero');
    return;
  }
  const { pct, chipsHtml } = compareSpokenText_(item.en, typed);
  const good = pct >= 80;
  if (good) { awardXp(8); proTone_('ok'); }
  else proTone_('bad');
  fb.classList.remove('hidden');
  fb.className = `rounded-2xl p-3.5 text-xs space-y-2 border ${good ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`;
  fb.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <strong class="${good ? 'text-emerald-800' : 'text-amber-900'}">${good ? '✅ ¡Excelente oído!' : '🎧 Casi — revisa las palabras'} (${pct}%)</strong>
      ${good ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">+8 XP</span>' : ''}
    </div>
    <div class="font-bold text-slate-900">Frase correcta: "${escapeHtml(item.en)}"</div>
    <div class="text-[11px] text-slate-600">🇪🇸 ${escapeHtml(item.es)}</div>
    <div class="flex flex-wrap gap-1 pt-0.5">${chipsHtml}</div>
  `;
}

function nextDictationItem() {
  if (!dictPool.length) return;
  dictIdx = (dictIdx + 1) % dictPool.length;
  renderDictationItem_();
  playDictationAudio(1.0);
}

// ------------------------------------------------------------
// 7. REGISTRO OFFLINE + AUTO-ACTUALIZACIÓN PWA
// ------------------------------------------------------------
if ('serviceWorker' in navigator) {
  let swReloading = false;
  let hadController = !!navigator.serviceWorker.controller;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || swReloading) return;
    swReloading = true;
    showToast('🔄 Nueva actualización lista — recargando...');
    setTimeout(() => window.location.reload(), 650);
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(reg => {
      const triggerUpdate = () => {
        if (navigator.onLine) reg.update().catch(() => {});
      };

      // Si ya hay un worker esperando, activarlo de inmediato
      if (reg.waiting) reg.waiting.postMessage('SKIP_WAITING');

      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            nw.postMessage('SKIP_WAITING');
          }
        });
      });

      // Revisar cambios al abrir la PWA, volver a primer plano o recuperar conexión
      triggerUpdate();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') triggerUpdate();
      });
      window.addEventListener('focus', triggerUpdate);
      window.addEventListener('online', triggerUpdate);
    }).catch(() => {});
  });
}
window.addEventListener('offline', () => showToast('📴 Modo sin conexión activo — puedes seguir estudiando'));
window.addEventListener('online', () => showToast('🌐 Conexión restaurada'));
