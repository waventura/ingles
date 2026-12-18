// ============================================================
// UTILIDADES Y ESTADO LOCAL (100% compatible con móvil/Vercel)
// ============================================================
const STORAGE_KEY = 'ingles_b1_b2_practicas_v4';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('ingles_b1_b2_practicas_v3');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        checkedTopics: parsed.checkedTopics || {},
        checkedClassroom: parsed.checkedClassroom || {},
        practicedQuestions: parsed.practicedQuestions || {},
        userAnswers: parsed.userAnswers || {},
        homeworkAudios: Array.isArray(parsed.homeworkAudios) && parsed.homeworkAudios.length === 5
          ? parsed.homeworkAudios
          : [false, false, false, false, false],
        customFlashcards: parsed.customFlashcards || [],
        customNotes: parsed.customNotes || [],
        xp: Number(parsed.xp) || 0,
        todayXp: Number(parsed.todayXp) || 0,
        lastPracticeDate: parsed.lastPracticeDate || '',
        streak: Number(parsed.streak) || 0,
        lessonsCompleted: Number(parsed.lessonsCompleted) || 0
      };
    }
  } catch (e) {
    console.warn('Storage load error:', e);
  }
  return {
    checkedTopics: {},
    checkedClassroom: {},
    practicedQuestions: {},
    userAnswers: {},
    homeworkAudios: [false, false, false, false, false],
    customFlashcards: [],
    customNotes: [],
    xp: 0,
    todayXp: 0,
    lastPracticeDate: '',
    streak: 0,
    lessonsCompleted: 0
  };
}

let state = loadState();
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Storage save error:', e);
  }
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function escapeAttr(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

function formatDateEs(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    }).format(new Date(iso));
  } catch (_) {
    return iso;
  }
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

// ============================================================
// SÍNTESIS DE VOZ (TTS en-US)
// ============================================================
let speechRate = 1.0;
function toggleSpeechRate() {
  speechRate = speechRate === 1.0 ? 0.75 : 1.0;
  document.getElementById('speed-label').textContent = speechRate === 1.0 ? '1.0x' : '0.75x';
  showToast(speechRate === 1.0 ? '🔊 Velocidad normal (1.0x)' : '🐢 Velocidad lenta para practicar (0.75x)');
}

function speak(text) {
  if (!('speechSynthesis' in window)) {
    showToast('Tu navegador no soporta audio TTS.');
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = speechRate;
    window.speechSynthesis.speak(utter);
  } catch (e) {
    console.error(e);
  }
}

// ============================================================
// DATOS CARGADOS DINÁMICAMENTE DESDE /data/*.json
// ============================================================
let BASE_DATA = {
  topics: [],
  connectors: [],
  pronouns: [],
  prepositions: [],
  extraIdioms: [],
  routineVerbs: [],
  songVocab: [],
  questionBank: [],
  baseFlashcards: [],
  quizBank: [],
  homework: { fullScript: '', keywordsScript: '' }
};

let CLASSROOM_DATA = {
  lastSync: null,
  courseName: 'Mi Curso de Inglés',
  courseId: '',
  items: [],
  generatedFlashcards: [],
  generatedQuiz: [],
  generatedQuestions: []
};

async function loadAllData() {
  const cacheBust = `?v=${Date.now()}`;
  const [baseRes, crRes] = await Promise.allSettled([
    fetch('/data/base-content.json' + cacheBust),
    fetch('/data/classroom.json' + cacheBust)
  ]);

  if (baseRes.status === 'fulfilled' && baseRes.value.ok) {
    BASE_DATA = await baseRes.value.json();
  } else {
    showToast('⚠️ Error cargando contenido base.');
  }

  if (crRes.status === 'fulfilled' && crRes.value.ok) {
    CLASSROOM_DATA = await crRes.value.json();
  }
}

async function refreshClassroomData() {
  try {
    const res = await fetch('/data/classroom.json?v=' + Date.now());
    if (!res.ok) throw new Error('HTTP ' + res.status);
    CLASSROOM_DATA = await res.json();
    renderAllDynamic();
    showToast('✅ Datos de Classroom actualizados');
  } catch (e) {
    showToast('⚠️ No se pudo recargar Classroom');
  }
}

// ============================================================
// NAVEGACIÓN PRINCIPAL Y SUB-PESTAÑAS
// ============================================================
function switchTab(tabId) {
  document.querySelectorAll('.tab-panel').forEach(el => el.classList.add('hidden'));
  const target = document.getElementById('tab-' + tabId);
  if (target) target.classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach(btn => {
    const active = btn.dataset.nav === tabId;
    if (btn.closest('header')) {
      btn.className = active
        ? 'nav-btn px-2.5 py-1.5 rounded-lg text-xs font-bold transition bg-white text-indigo-700 shadow-sm'
        : 'nav-btn px-2.5 py-1.5 rounded-lg text-xs font-bold transition text-slate-600 hover:text-slate-900';
    } else {
      btn.className = active
        ? 'nav-btn flex flex-col items-center justify-center gap-0.5 text-[10px] font-black text-indigo-600'
        : 'nav-btn flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-slate-400';
    }
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function switchPracticeSub(sub) {
  const views = {
    lesson: 'practice-lesson-view',
    cards: 'practice-cards-view',
    quiz: 'practice-quiz-view',
    pro: 'practice-pro-view',
    reinforce: 'practice-reinforce-view'
  };
  const btns = {
    lesson: 'subtab-lesson',
    cards: 'subtab-cards',
    quiz: 'subtab-quiz',
    pro: 'subtab-pro',
    reinforce: 'subtab-reinforce'
  };
  Object.keys(views).forEach(k => {
    const active = k === sub;
    const viewEl = document.getElementById(views[k]);
    const btnEl = document.getElementById(btns[k]);
    if (viewEl) viewEl.classList.toggle('hidden', !active);
    if (btnEl) {
      btnEl.className = active
        ? `flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 min-h-[48px] sm:min-h-[42px] px-1 rounded-xl font-extrabold transition bg-white ${k === 'lesson' ? 'text-emerald-700' : k === 'pro' ? 'text-teal-700' : 'text-indigo-700'} shadow-sm`
        : 'flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 min-h-[48px] sm:min-h-[42px] px-1 rounded-xl font-extrabold transition text-slate-600';
    }
  });
}

function switchB1Sub(sub) {
  const isBasic = sub === 'basic';
  document.getElementById('b1-basic-view')?.classList.toggle('hidden', !isBasic);
  document.getElementById('b1-cefr-view')?.classList.toggle('hidden', isBasic);
  const bBasic = document.getElementById('subtab-b1-basic');
  const bCefr = document.getElementById('subtab-b1-cefr');
  if (bBasic) bBasic.className = isBasic
    ? 'min-h-[44px] rounded-xl font-extrabold text-xs transition bg-white text-indigo-700 shadow-sm'
    : 'min-h-[44px] rounded-xl font-extrabold text-xs transition text-slate-600';
  if (bCefr) bCefr.className = !isBasic
    ? 'min-h-[44px] rounded-xl font-extrabold text-xs transition bg-white text-sky-700 shadow-sm'
    : 'min-h-[44px] rounded-xl font-extrabold text-xs transition text-slate-600';
}

function switchB2Sub(sub) {
  const isBasic = sub === 'basic';
  document.getElementById('b2-basic-view')?.classList.toggle('hidden', !isBasic);
  document.getElementById('b2-cefr-view')?.classList.toggle('hidden', isBasic);
  const bBasic = document.getElementById('subtab-b2-basic');
  const bCefr = document.getElementById('subtab-b2-cefr');
  if (bBasic) bBasic.className = isBasic
    ? 'min-h-[44px] rounded-xl font-extrabold text-xs transition bg-white text-purple-700 shadow-sm'
    : 'min-h-[44px] rounded-xl font-extrabold text-xs transition text-slate-600';
  if (bCefr) bCefr.className = !isBasic
    ? 'min-h-[44px] rounded-xl font-extrabold text-xs transition bg-white text-fuchsia-700 shadow-sm'
    : 'min-h-[44px] rounded-xl font-extrabold text-xs transition text-slate-600';
}

function switchB3Sub(sub) {
  const views = { time: 'b3-time-view', past: 'b3-past-view', lastago: 'b3-lastago-view', bank: 'b3-bank-view' };
  const btns = { time: 'subtab-b3-time', past: 'subtab-b3-past', lastago: 'subtab-b3-lastago', bank: 'subtab-b3-bank' };
  Object.keys(views).forEach(k => {
    const active = k === sub;
    document.getElementById(views[k])?.classList.toggle('hidden', !active);
    const btn = document.getElementById(btns[k]);
    if (btn) {
      const color = k === 'time' ? 'text-teal-700' : k === 'past' ? 'text-emerald-700' : k === 'lastago' ? 'text-amber-700' : 'text-indigo-700';
      btn.className = active
        ? `flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 min-h-[48px] sm:min-h-[42px] px-1 rounded-xl font-extrabold transition bg-white ${color} shadow-sm`
        : 'flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 min-h-[48px] sm:min-h-[42px] px-1 rounded-xl font-extrabold transition text-slate-600';
    }
  });
  if (sub === 'bank') renderB3VerbBank();
}

let currentB3BankFilter = 'all';

function setB3BankFilter(f) {
  currentB3BankFilter = f || 'all';
  b3BankLimit = 20;
  document.querySelectorAll('.b3bank-filter-btn').forEach(btn => {
    const active = btn.dataset.bankf === currentB3BankFilter;
    btn.className = active
      ? 'b3bank-filter-btn px-2.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white'
      : 'b3bank-filter-btn px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });
  renderB3VerbBank();
}

function renderB3VerbBank() {
  const el = document.getElementById('b3-verb-bank-list');
  const countEl = document.getElementById('b3-bank-count');
  if (!el) return;

  const regs = (BASE_DATA.b3RegularVerbs || []).map(v => ({
    kind: 'regular',
    base: v.base,
    past: v.past,
    part: v.past,
    es: v.es,
    sound: v.sound
  }));
  const irregs = (BASE_DATA.b3IrregularVerbs || []).map(v => ({
    kind: 'irregular',
    base: v.base,
    past: v.past,
    part: v.part,
    es: v.es,
    sound: ''
  }));

  let list = [];
  if (currentB3BankFilter === 'all') list = [...irregs, ...regs];
  else if (currentB3BankFilter === 'irregular') list = irregs;
  else if (currentB3BankFilter === '/id/') list = regs.filter(v => v.sound === '/id/');
  else if (currentB3BankFilter === '/t/') list = regs.filter(v => v.sound === '/t/');
  else if (currentB3BankFilter === '/d/') list = regs.filter(v => v.sound === '/d/');

  const q = (document.getElementById('b3-bank-search')?.value || '').trim().toLowerCase();
  if (q) {
    list = list.filter(v =>
      [v.base, v.past, v.part, v.es, v.sound].some(s => (s || '').toLowerCase().includes(q))
    );
  }

  if (countEl) countEl.textContent = `${list.length} verbos`;
  if (!list.length) {
    el.innerHTML = `<div class="sm:col-span-2 text-center py-6 text-xs text-slate-400 font-bold">No se encontraron verbos con "${escapeHtml(q)}".</div>`;
    return;
  }

  const visible = q ? list : list.slice(0, b3BankLimit);
  const remaining = list.length - visible.length;

  el.innerHTML = visible.map(v => {
    const isIrreg = v.kind === 'irregular';
    const speakText = isIrreg
      ? `${v.base.replace(/\([^)]*\)/g, '')}. ${v.past.replace(/\//g, ', ')}. ${v.part.replace(/\//g, ', ')}.`
      : `${v.base}. ${v.past}.`;
    const badge = isIrreg
      ? `<span class="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-black shrink-0">Irregular</span>`
      : `<span class="px-2 py-0.5 rounded-md ${v.sound === '/id/' ? 'bg-amber-100 text-amber-800' : v.sound === '/t/' ? 'bg-sky-100 text-sky-800' : 'bg-emerald-100 text-emerald-800'} text-[10px] font-black shrink-0">Reg ${escapeHtml(v.sound)}</span>`;
    return `
      <button type="button" onclick="speak('${escapeAttr(speakText)}')" class="text-left bg-slate-50 hover:bg-indigo-50/70 border border-slate-200 rounded-xl p-2.5 flex items-start justify-between gap-2 active:scale-[0.99] transition">
        <div class="min-w-0 space-y-0.5">
          <div class="font-black text-xs sm:text-sm text-slate-900">
            ${escapeHtml(v.base)} → <span class="text-indigo-700">${escapeHtml(v.past)}</span>${isIrreg ? ` <span class="text-slate-400 font-bold text-[11px]">/ ${escapeHtml(v.part)}</span>` : ''}
          </div>
          <div class="text-[11px] text-slate-500">${escapeHtml(v.es)}</div>
        </div>
        <div class="flex flex-col items-end gap-1 shrink-0">
          ${badge}
          <span class="text-xs">🔊</span>
        </div>
      </button>
    `;
  }).join('') + (remaining > 0 ? `
    <button type="button" onclick="loadMoreB3Bank()" class="sm:col-span-2 min-h-[44px] w-full rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-extrabold text-xs active:scale-[0.99] transition">
      Ver 20 verbos más (quedan ${remaining}) ↓
    </button>
  ` : '');
}

let b3BankLimit = 20;
function loadMoreB3Bank() {
  b3BankLimit += 20;
  renderB3VerbBank();
}

const B3_NUM_WORDS = {
  1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six',
  7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve',
  15: 'fifteen', 20: 'twenty', 25: 'twenty-five', 30: 'thirty', 35: 'thirty-five',
  40: 'forty', 45: 'forty-five', 50: 'fifty', 55: 'fifty-five'
};

function getB3ClockTexts_(h, m, p) {
  const hWord = B3_NUM_WORDS[h] || String(h);
  const nextH = h === 12 ? 1 : h + 1;
  const nextHWord = B3_NUM_WORDS[nextH] || String(nextH);

  let digital = '';
  let analog = '';

  if (m === 0) {
    if (h === 12 && p === 'PM') {
      digital = "It's twelve o'clock (Noon).";
      analog = "It's noon (mediodía).";
    } else if (h === 12 && p === 'AM') {
      digital = "It's twelve o'clock (Midnight).";
      analog = "It's midnight (medianoche).";
    } else {
      const part = p === 'AM' ? 'in the morning' : (h >= 6 ? 'in the evening' : 'in the afternoon');
      digital = `It's ${hWord} o'clock.`;
      analog = `It's ${hWord} o'clock ${part}.`;
    }
  } else {
    const mDig = m < 10 ? `oh-${B3_NUM_WORDS[m]}` : (B3_NUM_WORDS[m] || String(m));
    digital = `It's ${hWord} ${mDig}.`;

    if (m === 15) analog = `It's quarter past ${hWord}.`;
    else if (m === 30) analog = `It's half past ${hWord}.`;
    else if (m === 45) analog = `It's a quarter to ${nextHWord}.`;
    else if (m < 30) analog = `It's ${B3_NUM_WORDS[m]} past ${hWord}.`;
    else analog = `It's ${B3_NUM_WORDS[60 - m]} to ${nextHWord}.`;
  }
  return { digital, analog };
}

function updateB3Clock() {
  const hEl = document.getElementById('b3-clock-h');
  const mEl = document.getElementById('b3-clock-m');
  const pEl = document.getElementById('b3-clock-p');
  if (!hEl || !mEl || !pEl) return;
  const h = parseInt(hEl.value, 10) || 10;
  const m = parseInt(mEl.value, 10) || 0;
  const p = pEl.value || 'AM';
  const disp = document.getElementById('b3-clock-display');
  const digEl = document.getElementById('b3-clock-digital');
  const anaEl = document.getElementById('b3-clock-analog');
  if (disp) disp.textContent = `${h}:${String(m).padStart(2, '0')} ${p}`;
  const { digital, analog } = getB3ClockTexts_(h, m, p);
  if (digEl) digEl.textContent = digital;
  if (anaEl) anaEl.textContent = analog;
}

function setB3Clock(h, m, p) {
  const hEl = document.getElementById('b3-clock-h');
  const mEl = document.getElementById('b3-clock-m');
  const pEl = document.getElementById('b3-clock-p');
  if (hEl) hEl.value = String(h);
  if (mEl) mEl.value = String(m);
  if (pEl) pEl.value = p;
  updateB3Clock();
  speakB3Clock('analog');
}

function speakB3Clock(mode) {
  const el = document.getElementById(mode === 'digital' ? 'b3-clock-digital' : 'b3-clock-analog');
  if (!el) return;
  const clean = el.textContent.replace(/\s*\([^)]*\)/g, '').trim();
  speak(clean);
}

function speakB3Reading() {
  const el = document.getElementById('b3-reading-en');
  if (!el) return;
  speak(el.innerText.replace(/\s+/g, ' ').trim());
}

function toggleB3ReadingEs() {
  document.getElementById('b3-reading-es')?.classList.toggle('hidden');
}

function speakB3MyDay() {
  const el = document.getElementById('b3-myday-en');
  if (!el) return;
  speak(el.innerText.replace(/\s+/g, ' ').trim());
}

function toggleB3MyDayEs() {
  document.getElementById('b3-myday-es')?.classList.toggle('hidden');
}

function checkLastAgo(id, choice, answer, fullSentence) {
  const fb = document.getElementById('la-fb-' + id);
  if (!fb) return;
  const ok = choice === answer;
  fb.classList.remove('hidden');
  fb.className = `text-[11px] font-bold px-2.5 py-1.5 rounded-lg ${ok ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`;
  fb.textContent = ok
    ? `✅ ¡Correcto! "${fullSentence}"`
    : `❌ Usa ${answer.toUpperCase()} — recuerda: LAST antes de nombre, AGO después de número.`;
  if (ok) {
    if (typeof awardXp === 'function') awardXp(2);
    speak(fullSentence);
  }
}

let currentB3VerbFilter = 'all';
let b3PastLimit = 6;

function setB3VerbFilter(f) {
  currentB3VerbFilter = f || 'all';
  b3PastLimit = 6;
  document.querySelectorAll('.b3vfilter-btn').forEach(btn => {
    const active = btn.dataset.b3vfilter === currentB3VerbFilter;
    btn.className = active
      ? 'b3vfilter-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white'
      : 'b3vfilter-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });
  renderB3PastVerbs();
}

function loadMoreB3Past() {
  b3PastLimit += 6;
  renderB3PastVerbs();
}

function renderB3PastVerbs() {
  const el = document.getElementById('b3-past-verbs-list');
  if (!el) return;
  const verbs = BASE_DATA.b3PastVerbs || [];
  const q = (document.getElementById('b3-verb-search')?.value || '').trim().toLowerCase();
  const filtered = verbs.filter(v => {
    if (currentB3VerbFilter !== 'all' && v.type !== currentB3VerbFilter) return false;
    if (!q) return true;
    return [v.base, v.past, v.es, v.posEn, v.negEn].some(s => (s || '').toLowerCase().includes(q));
  });

  if (!filtered.length) {
    el.innerHTML = `<div class="sm:col-span-2 text-center py-4 text-xs text-slate-400 font-bold">No se encontraron verbos con "${escapeHtml(q)}".</div>`;
    return;
  }

  const visible = q ? filtered : filtered.slice(0, b3PastLimit);
  const remaining = filtered.length - visible.length;

  el.innerHTML = visible.map(v => {
    const isIrreg = v.type === 'irregular';
    const badge = isIrreg
      ? `<span class="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-black">Irregular</span>`
      : `<span class="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 text-[10px] font-black">Regular ${escapeHtml(v.edSound || '-ed')}</span>`;
    return `
      <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <button type="button" onclick="speak('${escapeAttr(v.base + '. ' + v.past + '.')}')" class="text-left min-w-0 active:scale-[0.99]">
            <div class="font-black text-sm text-slate-900">${escapeHtml(v.base)} → <span class="text-indigo-700">${escapeHtml(v.past)}</span> 🔊</div>
            <div class="text-[11px] text-slate-500"><span class="font-mono text-slate-400">${escapeHtml(v.pron || '')}</span> • ${escapeHtml(v.es)}</div>
          </button>
          <div class="shrink-0">${badge}</div>
        </div>
        <div class="space-y-1.5">
          <button type="button" onclick="speak('${escapeAttr(v.posEn)}')" class="w-full text-left bg-emerald-50 hover:bg-emerald-100/70 border border-emerald-200 rounded-xl px-2.5 py-2 flex items-start justify-between gap-2 active:scale-[0.99] transition">
            <div class="min-w-0">
              <div class="text-[11px] font-extrabold text-emerald-950">✅ ${escapeHtml(v.posEn)}</div>
              <div class="text-[10px] text-emerald-800/80">${escapeHtml(v.posEs)}</div>
            </div>
            <span class="shrink-0 text-xs">🔊</span>
          </button>
          <button type="button" onclick="speak('${escapeAttr(v.negEn)}')" class="w-full text-left bg-rose-50 hover:bg-rose-100/70 border border-rose-200 rounded-xl px-2.5 py-2 flex items-start justify-between gap-2 active:scale-[0.99] transition">
            <div class="min-w-0">
              <div class="text-[11px] font-extrabold text-rose-950">❌ ${escapeHtml(v.negEn)}</div>
              <div class="text-[10px] text-rose-800/80">${escapeHtml(v.negEs)}</div>
            </div>
            <span class="shrink-0 text-xs">🔊</span>
          </button>
          ${v.qEn ? `
          <button type="button" onclick="speak('${escapeAttr(v.qEn)}')" class="w-full text-left bg-indigo-50 hover:bg-indigo-100/70 border border-indigo-200 rounded-xl px-2.5 py-2 flex items-start justify-between gap-2 active:scale-[0.99] transition">
            <div class="min-w-0">
              <div class="text-[11px] font-extrabold text-indigo-950">❓ ${escapeHtml(v.qEn)}</div>
              <div class="text-[10px] text-indigo-800/80">${escapeHtml(v.qEs || '')}</div>
            </div>
            <span class="shrink-0 text-xs">🔊</span>
          </button>` : ''}
        </div>
      </div>
    `;
  }).join('') + (remaining > 0 ? `
    <button type="button" onclick="loadMoreB3Past()" class="sm:col-span-2 min-h-[44px] w-full rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-extrabold text-xs active:scale-[0.99] transition">
      Ver 6 verbos más (quedan ${remaining}) ↓
    </button>
  ` : '');
}

function switchReinforceSub(sub) {
  const views = {
    builder: 'ref-builder-view',
    fill: 'ref-fill-view',
    challenges: 'ref-challenges-view',
    mistakes: 'ref-mistakes-view'
  };
  const btns = {
    builder: 'refbtn-builder',
    fill: 'refbtn-fill',
    challenges: 'refbtn-challenges',
    mistakes: 'refbtn-mistakes'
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
}

// ============================================================
// RENDERIZADO: INICIO (CONECTORES, CHECKLIST, NOTAS, BANNER)
// ============================================================
function renderHomeSummary() {
  const totalQ = getAllQuestions().length;
  const totalQuiz = getAllQuizQuestions().length;
  const qbankBtn = document.getElementById('home-qbank-btn');
  const quizBtn = document.getElementById('home-quiz-btn');
  const subtabQuiz = document.getElementById('subtab-quiz');

  if (qbankBtn) qbankBtn.textContent = `🎙️ ${totalQ} Preguntas`;
  if (quizBtn) quizBtn.textContent = `🎯 Quiz (${totalQuiz})`;
  if (subtabQuiz) {
    subtabQuiz.innerHTML = `<span class="text-base sm:text-sm leading-none">🎯</span><span class="text-[11px] sm:text-xs leading-tight truncate">Quiz<span class="hidden sm:inline"> (${totalQuiz})</span></span>`;
  }

  const crItems = CLASSROOM_DATA.items || [];
  const crCards = CLASSROOM_DATA.generatedFlashcards || [];
  const crQuiz = CLASSROOM_DATA.generatedQuiz || [];

  const titleEl = document.getElementById('home-classroom-title');
  const badgeEl = document.getElementById('home-classroom-badge');
  const metaEl = document.getElementById('home-classroom-meta');

  if (titleEl) titleEl.textContent = CLASSROOM_DATA.courseName || 'Google Classroom Sync';
  if (CLASSROOM_DATA.lastSync) {
    if (badgeEl) {
      badgeEl.textContent = `${crItems.length} publicaciones`;
      badgeEl.className = 'px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black';
    }
    if (metaEl) {
      metaEl.textContent = `Última actualización: ${formatDateEs(CLASSROOM_DATA.lastSync)} • +${crCards.length} flashcards y +${crQuiz.length} preguntas de quiz con IA.`;
    }
  } else {
    if (badgeEl) {
      badgeEl.textContent = 'Listo para conectar';
      badgeEl.className = 'px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black';
    }
    if (metaEl) {
      metaEl.textContent = 'Configura scripts/Code.gs en Google Apps Script para sincronizar automáticamente tus clases.';
    }
  }
}

function renderConnectors() {
  const el = document.getElementById('connectors-grid');
  if (!el) return;
  el.innerHTML = BASE_DATA.connectors.map(c => `
    <button onclick="speak('${escapeAttr(c.en)}')" class="min-h-[54px] text-left bg-slate-50 hover:bg-indigo-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2 active:scale-95 transition">
      <div>
        <div class="font-extrabold text-xs text-indigo-700">${escapeHtml(c.en)}</div>
        <div class="text-[11px] text-slate-600">${escapeHtml(c.es)}</div>
        <div class="text-[10px] text-slate-400 font-medium">${escapeHtml(c.use)}</div>
      </div>
      <span class="shrink-0 text-sm">🔊</span>
    </button>
  `).join('');
}

function toggleTopic(id) {
  state.checkedTopics[id] = !state.checkedTopics[id];
  saveState();
  renderChecklists();
  updateProgressUI();
}

function renderChecklists() {
  const el = document.getElementById('checklist-container');
  if (!el) return;
  el.innerHTML = BASE_DATA.topics.map(t => {
    const checked = !!state.checkedTopics[t.id];
    return `
      <label class="flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition min-h-[46px] ${checked ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'}">
        <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleTopic('${t.id}')" class="w-4 h-4 accent-emerald-600 rounded" />
        <span class="px-1.5 py-0.5 rounded text-[10px] font-black ${t.level === 'B1' ? 'bg-indigo-100 text-indigo-700' : t.level === 'B3' ? 'bg-teal-100 text-teal-800' : 'bg-purple-100 text-purple-700'}">${t.level}</span>
        <span class="text-xs font-semibold ${checked ? 'line-through text-emerald-800' : 'text-slate-700'}">${escapeHtml(t.title)}</span>
      </label>
    `;
  }).join('');
}

function updateProgressUI() {
  const total = BASE_DATA.topics.length || 1;
  const done = BASE_DATA.topics.filter(t => state.checkedTopics[t.id]).length;
  const pct = Math.round((done / total) * 100);
  document.getElementById('progress-percent').textContent = pct + '%';
  document.getElementById('progress-count').textContent = `${done}/${BASE_DATA.topics.length} temas`;
  document.getElementById('progress-bar').style.width = pct + '%';
}

function renderCustomNotes() {
  const sec = document.getElementById('custom-notes-section');
  const list = document.getElementById('custom-notes-list');
  if (!state.customNotes || state.customNotes.length === 0) {
    sec.classList.add('hidden');
    return;
  }
  sec.classList.remove('hidden');
  list.innerHTML = state.customNotes.map((n, idx) => `
    <div class="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-start justify-between gap-2">
      <div class="space-y-0.5">
        <div class="font-extrabold text-xs text-slate-900">${escapeHtml(n.title)}</div>
        <p class="text-xs text-slate-600 whitespace-pre-line">${escapeHtml(n.body)}</p>
      </div>
      <button onclick="deleteCustomNote(${idx})" class="text-xs text-rose-500 font-bold px-2 py-1">✕</button>
    </div>
  `).join('');
}

function deleteCustomNote(idx) {
  state.customNotes.splice(idx, 1);
  saveState();
  renderCustomNotes();
  showToast('Nota eliminada');
}

// ============================================================
// RENDERIZADO: GOOGLE CLASSROOM
// ============================================================
let currentClassroomFilter = 'all';

function setClassroomFilter(filter) {
  currentClassroomFilter = filter;
  document.querySelectorAll('.crfilter-btn').forEach(btn => {
    const active = btn.dataset.crfilter === filter;
    btn.className = active
      ? 'crfilter-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white'
      : 'crfilter-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });
  renderClassroom();
}

function toggleClassroomItemDone(id) {
  if (!state.checkedClassroom) state.checkedClassroom = {};
  state.checkedClassroom[id] = !state.checkedClassroom[id];
  saveState();
  renderClassroom();
}

function getClassroomTypeMeta(type) {
  if (type === 'assignment') return { label: '📝 Tarea', cls: 'bg-amber-100 text-amber-800' };
  if (type === 'material') return { label: '📎 Material', cls: 'bg-indigo-100 text-indigo-800' };
  return { label: '📢 Anuncio', cls: 'bg-sky-100 text-sky-800' };
}

function getMaterialIcon(kind) {
  if (kind === 'youtube') return '▶️';
  if (kind === 'form') return '📋';
  if (kind === 'link') return '🔗';
  return '📄';
}

function renderClassroom() {
  const items = CLASSROOM_DATA.items || [];
  const cards = CLASSROOM_DATA.generatedFlashcards || [];
  const quiz = CLASSROOM_DATA.generatedQuiz || [];

  const titleEl = document.getElementById('classroom-course-title');
  const syncEl = document.getElementById('classroom-sync-time');
  if (titleEl) titleEl.textContent = '📚 ' + (CLASSROOM_DATA.courseName || 'Mi Google Classroom');
  if (syncEl) {
    syncEl.textContent = CLASSROOM_DATA.lastSync
      ? `Última sincronización: ${formatDateEs(CLASSROOM_DATA.lastSync)}`
      : 'Aún no sincronizado — sigue la guía en README.md para activar Google Apps Script.';
  }

  document.getElementById('stat-cr-items').textContent = items.length;
  document.getElementById('stat-cr-cards').textContent = cards.length;
  document.getElementById('stat-cr-quiz').textContent = quiz.length;

  const query = (document.getElementById('classroom-search')?.value || '').toLowerCase().trim();
  const filtered = items.filter(it => {
    const matchType = currentClassroomFilter === 'all' || it.type === currentClassroomFilter;
    if (!matchType) return false;
    if (!query) return true;
    const hay = [
      it.title,
      it.description,
      it.aiSummary?.topic,
      it.aiSummary?.summaryEs
    ].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(query);
  });

  const list = document.getElementById('classroom-list');
  if (!list) return;

  if (!filtered.length) {
    list.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
        <div class="text-3xl">📭</div>
        <p class="text-sm font-bold text-slate-700">No hay publicaciones que coincidan con tu filtro.</p>
      </div>
    `;
    return;
  }

  list.innerHTML = filtered.map(item => {
    const meta = getClassroomTypeMeta(item.type);
    const done = !!state.checkedClassroom?.[item.id];
    const ai = item.aiSummary;
    const mats = item.materials || [];

    return `
      <article class="bg-white rounded-2xl border ${done ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200'} shadow-sm p-4 space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div class="space-y-1 min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-md text-[10px] font-black ${meta.cls}">${meta.label}</span>
              ${ai?.level ? `<span class="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-black">${escapeHtml(ai.level)}</span>` : ''}
              ${item.dueDate ? `<span class="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-bold">⏰ Entrega: ${escapeHtml(formatDateEs(item.dueDate))}</span>` : ''}
              <span class="text-[10px] text-slate-400 font-semibold">${escapeHtml(formatDateEs(item.createdAt))}</span>
            </div>
            <h3 class="font-extrabold text-sm sm:text-base text-slate-900 leading-snug">${escapeHtml(item.title)}</h3>
          </div>
          <label class="flex items-center gap-1 text-[11px] font-bold text-slate-500 cursor-pointer shrink-0">
            <input type="checkbox" ${done ? 'checked' : ''} onchange="toggleClassroomItemDone('${escapeAttr(item.id)}')" class="w-4 h-4 accent-emerald-600 rounded" />
            <span class="hidden sm:inline">Visto</span>
          </label>
        </div>

        ${item.description ? `<p class="text-xs text-slate-600 whitespace-pre-line leading-relaxed">${escapeHtml(item.description)}</p>` : ''}

        ${mats.length ? `
          <div class="flex flex-wrap gap-1.5">
            ${mats.map(m => `
              <a href="${escapeAttr(m.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 border border-slate-200 text-[11px] font-bold text-slate-700 hover:text-indigo-700 transition">
                <span>${getMaterialIcon(m.kind)}</span>
                <span class="truncate max-w-[220px]">${escapeHtml(m.title)}</span>
              </a>
            `).join('')}
          </div>
        ` : ''}

        ${ai ? `
          <div class="bg-gradient-to-br from-indigo-50/80 to-purple-50/70 border border-indigo-100 rounded-xl p-3.5 space-y-2.5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="font-extrabold text-indigo-800">🤖 Guía de Estudio y Refuerzo IA ${ai.topic ? '• ' + escapeHtml(ai.topic) : ''}</span>
            </div>
            ${ai.summaryEs ? `<p class="text-slate-700 leading-relaxed">${escapeHtml(ai.summaryEs)}</p>` : ''}
            ${ai.grammarRule ? `
              <div class="bg-white/90 border border-indigo-200 rounded-lg p-2.5 text-slate-700">
                <strong class="text-indigo-800">📐 Regla / Estructura:</strong> ${escapeHtml(ai.grammarRule)}
              </div>
            ` : ''}
            ${Array.isArray(ai.keyPoints) && ai.keyPoints.length ? `
              <ul class="list-disc list-inside space-y-1 text-slate-700">
                ${ai.keyPoints.map(kp => `<li>${escapeHtml(kp)}</li>`).join('')}
              </ul>
            ` : ''}
            ${Array.isArray(ai.examples) && ai.examples.length ? `
              <div class="space-y-1.5">
                <div class="font-bold text-indigo-800">🎧 Ejemplos para escuchar y repetir:</div>
                ${ai.examples.map(ex => `
                  <button onclick="speak('${escapeAttr(ex.en)}')" class="w-full text-left bg-white hover:bg-indigo-50 px-3 py-2 rounded-lg border border-indigo-100 flex items-center justify-between gap-2 transition">
                    <div>
                      <div class="font-semibold text-indigo-950">"${escapeHtml(ex.en)}"</div>
                      ${ex.es ? `<div class="text-[11px] text-slate-500">🇪🇸 ${escapeHtml(ex.es)}</div>` : ''}
                    </div>
                    <span class="shrink-0">🔊</span>
                  </button>
                `).join('')}
              </div>
            ` : ''}
            ${Array.isArray(ai.commonMistakes) && ai.commonMistakes.length ? `
              <div class="space-y-1.5">
                <div class="font-bold text-rose-700">⚠️ Evita estos errores:</div>
                ${ai.commonMistakes.map(m => `
                  <div class="bg-white border border-rose-200 rounded-lg p-2.5 space-y-1">
                    <div class="text-rose-700 line-through font-semibold">❌ ${escapeHtml(m.wrong)}</div>
                    <button onclick="speak('${escapeAttr(m.right)}')" class="text-left text-emerald-700 font-bold hover:underline">✅ ${escapeHtml(m.right)} 🔊</button>
                    ${m.why ? `<div class="text-[11px] text-slate-600">${escapeHtml(m.why)}</div>` : ''}
                  </div>
                `).join('')}
              </div>
            ` : ''}
            ${ai.miniChallenge && ai.miniChallenge.promptEs && ai.miniChallenge.answerEn ? `
              <div class="bg-amber-50 border border-amber-200 rounded-lg p-2.5 space-y-1.5">
                <div class="font-extrabold text-amber-800">🧩 Mini Reto de Refuerzo:</div>
                <p class="text-slate-800 font-semibold">${escapeHtml(ai.miniChallenge.promptEs)}</p>
                ${ai.miniChallenge.hintEn ? `<p class="text-[11px] text-amber-800">💡 Pista: ${escapeHtml(ai.miniChallenge.hintEn)}</p>` : ''}
                <button onclick="togglePanel('cr-mc-${escapeAttr(String(item.id).replace(/[^a-zA-Z0-9_-]/g, '_'))}')" class="px-2.5 py-1 rounded-lg bg-amber-200/70 text-amber-950 font-bold text-[11px]">
                  👁️ Ver respuesta y escuchar
                </button>
                <div id="cr-mc-${escapeAttr(String(item.id).replace(/[^a-zA-Z0-9_-]/g, '_'))}" class="hidden pt-1">
                  <button onclick="speak('${escapeAttr(ai.miniChallenge.answerEn)}')" class="w-full text-left bg-white px-2.5 py-1.5 rounded-lg border border-amber-200 font-bold text-indigo-900 flex items-center justify-between gap-2">
                    <span>"${escapeHtml(ai.miniChallenge.answerEn)}"</span><span>🔊</span>
                  </button>
                </div>
              </div>
            ` : ''}
            ${ai.practiceSentenceEn && (!ai.examples || !ai.examples.length) ? `
              <button onclick="speak('${escapeAttr(ai.practiceSentenceEn)}')" class="w-full text-left bg-white hover:bg-indigo-50 px-3 py-2 rounded-lg border border-indigo-200 text-xs font-semibold text-indigo-900 flex items-center justify-between gap-2 active:scale-[0.99] transition">
                <span>🗣️ "${escapeHtml(ai.practiceSentenceEn)}"</span>
                <span class="shrink-0">🔊</span>
              </button>
            ` : ''}
          </div>
        ` : ''}

        ${item.alternateLink ? `
          <div class="flex justify-end">
            <a href="${escapeAttr(item.alternateLink)}" target="_blank" rel="noopener noreferrer" class="text-[11px] font-bold text-emerald-700 hover:underline">
              Abrir en Google Classroom ↗
            </a>
          </div>
        ` : ''}
      </article>
    `;
  }).join('');
}

// ============================================================
// RENDERIZADO: B1 & B2
// ============================================================
function renderPronounsTable() {
  const el = document.getElementById('pronouns-table-body');
  if (!el) return;
  el.innerHTML = BASE_DATA.pronouns.map(p => `
    <tr onclick="speak('${escapeAttr(p.ex)}')" class="hover:bg-indigo-50 cursor-pointer">
      <td class="p-2 font-black text-indigo-700">${escapeHtml(p.sub)}</td>
      <td class="p-2 font-semibold">${escapeHtml(p.pos)}</td>
      <td class="p-2 font-semibold">${escapeHtml(p.obj)}</td>
      <td class="p-2 font-semibold text-purple-700">${escapeHtml(p.ref)}</td>
      <td class="p-2 text-center">🔊</td>
    </tr>
  `).join('');
}

function updateAppSteps() {
  const sel = document.getElementById('app-select');
  const box = document.getElementById('app-steps-box');
  if (!sel || !box) return;
  const app = sel.value;
  const fullText = `First, unlock the screen of your cell phone and go to the app store. Next, look for ${app} and type its name in the search bar. Then, tap the Install button and wait for it to download. Finally, open ${app}, log in with your account, and catch up on new posts.`;
  box.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <strong class="text-indigo-800">Pasos para instalar ${escapeHtml(app)}:</strong>
      <button onclick="speak('${escapeAttr(fullText)}')" class="bg-indigo-600 text-white px-3 py-1.5 rounded-lg font-bold active:scale-95">🔊 Escuchar todo</button>
    </div>
    <ol class="list-decimal list-inside space-y-1.5 text-slate-700">
      <li><strong>First,</strong> unlock the screen and go to the Play Store / App Store. <span class="text-slate-400">(Primero, desbloquea la pantalla y ve a la tienda.)</span></li>
      <li><strong>Next,</strong> look for <strong>${escapeHtml(app)}</strong> and type its name. <span class="text-slate-400">(Luego, busca ${escapeHtml(app)} y escribe su nombre.)</span></li>
      <li><strong>Then,</strong> tap "Install" and download it. <span class="text-slate-400">(Después, toca "Instalar" y descárgala.)</span></li>
      <li><strong>Finally,</strong> open the app, log in, and catch up on new posts. <span class="text-slate-400">(Finalmente, ábrela, inicia sesión y ponte al día.)</span></li>
    </ol>
  `;
}

function renderPrepositions() {
  const el = document.getElementById('prepositions-grid');
  if (!el) return;
  el.innerHTML = BASE_DATA.prepositions.map(p => `
    <div class="bg-slate-50 rounded-xl border border-slate-200 p-3 space-y-2">
      <div class="flex items-center gap-3">
        <svg viewBox="0 0 80 64" class="w-16 h-14 bg-white rounded-lg border border-slate-200 shrink-0">${p.svg}</svg>
        <div>
          <div class="font-black text-indigo-700 text-xs">${escapeHtml(p.name)}</div>
          <div class="text-[11px] font-semibold text-slate-600">${escapeHtml(p.es)}</div>
        </div>
      </div>
      <div class="space-y-1">
        ${p.examples.map(ex => `
          <button onclick="speak('${escapeAttr(ex)}')" class="w-full text-left bg-white hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] text-slate-700 flex justify-between items-center gap-2">
            <span>"${escapeHtml(ex)}"</span><span class="shrink-0">🔊</span>
          </button>
        `).join('')}
      </div>
    </div>
  `).join('');
}

function renderExtraIdioms() {
  const el = document.getElementById('extra-idioms-grid');
  if (!el) return;
  el.innerHTML = BASE_DATA.extraIdioms.map(i => `
    <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
      <div class="flex items-center justify-between">
        <strong class="text-indigo-700 text-xs">${escapeHtml(i.idiom)}</strong>
        <button onclick="speak('${escapeAttr(i.ex)}')" class="text-indigo-600">🔊</button>
      </div>
      <p class="text-[11px] font-semibold text-slate-700">${escapeHtml(i.es)}</p>
      <p class="text-[11px] italic text-slate-500">"${escapeHtml(i.ex)}"</p>
    </div>
  `).join('');
}

function renderRoutineVerbsAndSongVocab() {
  const verbsEl = document.getElementById('routine-verbs-grid');
  if (verbsEl) {
    verbsEl.innerHTML = BASE_DATA.routineVerbs.map(v => `
      <button onclick="speak('${escapeAttr(v.en)}')" class="min-h-[48px] text-left bg-slate-50 hover:bg-indigo-50 px-3 py-2 rounded-xl border border-slate-200 flex items-center justify-between gap-2 active:scale-95 transition">
        <div>
          <div class="font-extrabold text-indigo-700">${escapeHtml(v.en)}</div>
          <div class="text-[11px] text-slate-500">${escapeHtml(v.es)}</div>
        </div>
        <span class="shrink-0">🔊</span>
      </button>
    `).join('');
  }
  const songEl = document.getElementById('song-vocab-grid');
  if (songEl) {
    songEl.innerHTML = BASE_DATA.songVocab.map(s => `
      <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
        <div class="flex items-center justify-between">
          <strong class="text-purple-700 text-xs sm:text-sm">${escapeHtml(s.word)}</strong>
          <span class="text-[11px] font-bold text-slate-500">${escapeHtml(s.es)}</span>
        </div>
        <button onclick="speak('${escapeAttr(s.word + '. ' + s.ex)}')" class="w-full min-h-[40px] text-left bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] text-slate-700 flex items-center justify-between gap-2">
          <span class="italic">"${escapeHtml(s.ex)}"</span><span class="shrink-0">🔊</span>
        </button>
      </div>
    `).join('');
  }
}

// ============================================================
// QUESTION BANK + TAREA 45 SEGUNDOS
// ============================================================
let keywordsMode = false;

function renderHomeworkScript() {
  document.getElementById('homework-script-text').textContent = keywordsMode
    ? BASE_DATA.homework.keywordsScript
    : BASE_DATA.homework.fullScript;
  document.getElementById('kw-mode-btn').textContent = keywordsMode ? '📄 Ver guion completo' : '🔑 Solo palabras clave';
}
function toggleKeywordsMode() {
  keywordsMode = !keywordsMode;
  renderHomeworkScript();
}
function speakHomeworkScript() {
  speak(BASE_DATA.homework.fullScript);
}

function renderHomeworkAudios() {
  const el = document.getElementById('homework-audios');
  if (!el) return;
  if (!Array.isArray(state.homeworkAudios) || state.homeworkAudios.length !== 5) {
    state.homeworkAudios = [false, false, false, false, false];
  }
  el.innerHTML = state.homeworkAudios.map((done, i) => `
    <button onclick="toggleHomeworkAudio(${i})" class="min-h-[42px] rounded-xl font-extrabold text-xs border transition active:scale-95 ${done ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-white/10 text-white border-white/20'}">
      ${done ? '✓' : '🎙️'} #${i + 1}
    </button>
  `).join('');
}
function toggleHomeworkAudio(idx) {
  state.homeworkAudios[idx] = !state.homeworkAudios[idx];
  saveState();
  renderHomeworkAudios();
}

// Cronómetro
let timerSeconds = 0;
let timerInterval = null;
function updateTimerDisplay() {
  const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
  const s = String(timerSeconds % 60).padStart(2, '0');
  const disp = document.getElementById('timer-display');
  const status = document.getElementById('timer-status');
  disp.textContent = `${m}:${s}`;
  if (timerSeconds >= 60) {
    disp.classList.remove('text-white');
    disp.classList.add('text-emerald-400');
    status.textContent = '🎉 ¡Meta de 1:00 min alcanzada! Sigue cerrando tu idea.';
  } else {
    disp.classList.add('text-white');
    disp.classList.remove('text-emerald-400');
    status.textContent = `Faltan ${60 - timerSeconds}s para la meta de 01:00`;
  }
}
function toggleTimer() {
  const btn = document.getElementById('timer-btn');
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    btn.textContent = '▶ Continuar';
    btn.className = 'flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs active:scale-95 transition';
  } else {
    btn.textContent = '⏸ Pausar';
    btn.className = 'flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs active:scale-95 transition';
    timerInterval = setInterval(() => {
      timerSeconds++;
      updateTimerDisplay();
      if (timerSeconds === 60 && navigator.vibrate) navigator.vibrate([120, 60, 120]);
    }, 1000);
  }
}
function resetTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  timerSeconds = 0;
  document.getElementById('timer-btn').textContent = '▶ Iniciar';
  document.getElementById('timer-btn').className = 'flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs active:scale-95 transition';
  updateTimerDisplay();
}

let currentQBankFilter = 'all';

function setQBankFilter(filter) {
  currentQBankFilter = filter;
  document.querySelectorAll('.qbfilter-btn').forEach(btn => {
    const active = btn.dataset.qbfilter === filter;
    btn.className = active
      ? 'qbfilter-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white'
      : 'qbfilter-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });
  renderQuestionBank();
}

function getAllQuestions() {
  const base = (BASE_DATA.questionBank || []).map(q => ({
    ...q,
    level: q.level || 'B2',
    id: String(q.num),
    fromClassroom: false
  }));
  const cr = (CLASSROOM_DATA.generatedQuestions || []).map((q, idx) => ({
    ...q,
    level: 'Classroom',
    num: base.length + idx + 1,
    id: `cr-${q.sourceId || idx}-${idx}`,
    fromClassroom: true
  }));
  return [...cr, ...base];
}

function renderQuestionBank() {
  const list = document.getElementById('qbank-list');
  if (!list) return;
  const all = getAllQuestions();
  const crCount = (CLASSROOM_DATA.generatedQuestions || []).length;
  const crBtn = document.getElementById('qbfilter-classroom-btn');
  if (crBtn) {
    crBtn.classList.toggle('hidden', crCount === 0);
    if (crCount > 0) crBtn.textContent = `📚 Classroom (${crCount})`;
  }

  const query = (document.getElementById('qbank-search')?.value || '').toLowerCase().trim();
  const filtered = all.filter(item => {
    const matchLevel = currentQBankFilter === 'all' || item.level === currentQBankFilter;
    if (!matchLevel) return false;
    return !query ||
      item.q.toLowerCase().includes(query) ||
      (item.qEs || '').toLowerCase().includes(query) ||
      (item.tense || '').toLowerCase().includes(query) ||
      (item.level || '').toLowerCase().includes(query);
  });

  const heading = document.getElementById('qbank-heading');
  if (heading) heading.textContent = `💬 Question Bank (${all.length} Preguntas)`;

  const practicedCount = all.filter(q => state.practicedQuestions[q.id] || state.practicedQuestions[q.num]).length;
  document.getElementById('qbank-progress-badge').textContent = `${practicedCount}/${all.length}`;

  const visible = query ? filtered : filtered.slice(0, qbankLimit);
  const remaining = filtered.length - visible.length;

  list.innerHTML = visible.map(item => {
    const key = item.id;
    const done = !!(state.practicedQuestions[key] || (!item.fromClassroom && state.practicedQuestions[item.num]));
    const myAns = state.userAnswers?.[key] ?? (!item.fromClassroom ? (state.userAnswers?.[item.num] || '') : '');
    const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '_');

    return `
      <div class="bg-white rounded-2xl border ${done ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200'} shadow-sm p-4 space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div class="space-y-1 min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-md ${item.fromClassroom ? 'bg-emerald-600' : item.level === 'B1' ? 'bg-blue-600' : item.level === 'B3' ? 'bg-teal-600' : 'bg-indigo-600'} text-white text-[10px] font-black">${item.fromClassroom ? '📚 Classroom' : item.level + ' #' + item.num}</span>
              <span class="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-bold">${escapeHtml(item.tense)}</span>
            </div>
            <h4 class="font-extrabold text-sm text-slate-900 leading-snug">${escapeHtml(item.q)}</h4>
            <p id="qes-${safeKey}" class="hidden text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-semibold">🇪🇸 ${escapeHtml(item.qEs)}</p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button onclick="togglePanel('qes-${safeKey}')" class="w-10 h-10 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center active:scale-95 transition" title="Ver significado en español" aria-label="Ver significado en español">🇪🇸</button>
            <button onclick="speak('${escapeAttr(item.q)}')" class="w-10 h-10 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 flex items-center justify-center active:scale-95 transition" title="Escuchar pregunta" aria-label="Escuchar pregunta">🔊</button>
          </div>
        </div>

        <div class="bg-amber-50/80 border border-amber-200 rounded-xl p-2.5 space-y-1.5">
          <div class="text-[11px] font-extrabold text-amber-800">🧩 Fórmula para armar tu respuesta:</div>
          <p class="text-xs text-slate-700 font-medium">${escapeHtml(item.formula)}</p>
          <div class="flex flex-wrap gap-1.5 pt-1">
            ${(item.keywords || []).map(kw => {
              const kwEn = typeof kw === 'string' ? kw : (kw.en || '');
              const kwEs = typeof kw === 'string' ? '' : (kw.es || '');
              return `
                <button onclick="speak('${escapeAttr(kwEn)}')" class="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-[11px] font-bold text-slate-800 hover:bg-amber-100 active:scale-95 transition text-left">
                  <span class="text-indigo-800">${escapeHtml(kwEn)}</span>${kwEs ? ` <span class="font-medium text-slate-500">(${escapeHtml(kwEs)})</span>` : ''} 🔊
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-2">
            <button onclick="togglePanel('ans-${safeKey}')" class="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 font-bold text-xs border border-indigo-100">
              👁️ Respuesta modelo
            </button>
            <button onclick="togglePanel('mine-${safeKey}')" class="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs border border-slate-200">
              ✍️ Mi respuesta ${myAns ? '✓' : ''}
            </button>
          </div>
          <label class="flex items-center gap-1.5 text-xs font-bold text-slate-600 cursor-pointer min-h-[38px]">
            <input type="checkbox" ${done ? 'checked' : ''} onchange="togglePracticedQuestion('${escapeAttr(key)}')" class="w-4 h-4 accent-emerald-600" />
            <span>Practicada</span>
          </label>
        </div>

        <div id="ans-${safeKey}" class="hidden bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="font-extrabold text-indigo-700">🇺🇸 Modelo en Inglés</span>
            <div class="flex items-center gap-1.5">
              <button onclick="togglePanel('ans-es-${safeKey}')" class="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold text-[11px] active:scale-95 transition" title="Ver traducción al español">🇪🇸 Traducir</button>
              <button onclick="speak('${escapeAttr(item.ansEn)}')" class="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold text-[11px] active:scale-95 transition">🔊 Escuchar</button>
            </div>
          </div>
          <p class="text-slate-800 leading-relaxed font-medium">"${escapeHtml(item.ansEn)}"</p>
          <div id="ans-es-${safeKey}" class="hidden bg-white border border-amber-200 rounded-lg p-2.5 text-slate-700">
            <strong class="text-amber-900">🇪🇸 Español:</strong> ${escapeHtml(item.ansEs)}
          </div>
          ${item.tip ? `<div class="text-[11px] text-emerald-700 font-semibold">💡 <strong>Tip:</strong> ${escapeHtml(item.tip)}</div>` : ''}
        </div>

        <div id="mine-${safeKey}" class="hidden bg-indigo-50/50 border border-indigo-200 rounded-xl p-3 space-y-2 text-xs">
          <div class="font-extrabold text-indigo-800">✍️ Escribe tu propia respuesta en inglés (se guarda sola):</div>
          <textarea oninput="saveUserAnswer('${escapeAttr(key)}', this.value)" rows="3" placeholder="Usa la fórmula de arriba para escribir tu propia respuesta..." class="w-full p-2.5 rounded-xl border border-indigo-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500">${escapeHtml(myAns)}</textarea>
          <div class="flex justify-end">
            <button onclick="speakUserAnswer('${escapeAttr(key)}')" class="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-bold text-xs">
              🔊 Escuchar mi respuesta
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('') + (remaining > 0 ? `
    <button type="button" onclick="loadMoreQBank()" class="min-h-[46px] w-full rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-extrabold text-xs active:scale-[0.99] transition">
      Ver 8 preguntas más (quedan ${remaining}) ↓
    </button>
  ` : '');
}

let qbankLimit = 8;
function loadMoreQBank() {
  qbankLimit += 8;
  renderQuestionBank();
}

function togglePanel(id) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('hidden');
}

function togglePracticedQuestion(key) {
  state.practicedQuestions[key] = !state.practicedQuestions[key];
  saveState();
  renderQuestionBank();
}

function saveUserAnswer(key, val) {
  if (!state.userAnswers) state.userAnswers = {};
  state.userAnswers[key] = val;
  saveState();
}

function speakUserAnswer(key) {
  const val = (state.userAnswers?.[key] || '').trim();
  if (!val) {
    showToast('Escribe primero tu respuesta en inglés para escucharla.');
    return;
  }
  speak(val);
}

// ============================================================
// FLASHCARDS (BASE + CLASSROOM IA + PERSONALIZADAS)
// ============================================================
let currentVocabCat = 'Todas';
let currentCardIndex = 0;
let isFlipped = false;

function getAllFlashcards() {
  return [
    ...(CLASSROOM_DATA.generatedFlashcards || []),
    ...(BASE_DATA.baseFlashcards || []),
    ...(state.customFlashcards || [])
  ];
}

function getFilteredFlashcards() {
  const all = getAllFlashcards();
  if (currentVocabCat === '__HARD__') {
    const hard = state.hardCards || {};
    const list = all.filter(c => hard[c.en]);
    return list.length ? list : all;
  }
  return currentVocabCat === 'Todas' ? all : all.filter(c => c.cat === currentVocabCat);
}

function renderVocabCategories() {
  const all = getAllFlashcards();
  const counts = {};
  all.forEach(c => { counts[c.cat] = (counts[c.cat] || 0) + 1; });
  const hardCount = Object.keys(state.hardCards || {}).length;
  const cats = ['Todas', ...Object.keys(counts)];
  const el = document.getElementById('vocab-categories');
  if (!el) return;
  el.innerHTML = `
    <label class="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm">
      <span class="text-xs font-extrabold text-slate-500 shrink-0">📂 Tema:</span>
      <select onchange="selectVocabCat(this.value)" class="flex-1 bg-transparent text-xs sm:text-sm font-extrabold text-slate-800 focus:outline-none cursor-pointer">
        ${hardCount > 0 ? `<option value="__HARD__" ${currentVocabCat === '__HARD__' ? 'selected' : ''}>🔥 Mis Difíciles (${hardCount})</option>` : ''}
        ${cats.map(c => {
          const count = c === 'Todas' ? all.length : counts[c];
          const label = c === 'Todas' ? `Todas las categorías (${count})` : `${c} (${count})`;
          return `<option value="${escapeAttr(c)}" ${currentVocabCat === c ? 'selected' : ''}>${escapeHtml(label)}</option>`;
        }).join('')}
      </select>
    </label>
  `;
}

function selectVocabCat(cat) {
  currentVocabCat = cat;
  currentCardIndex = 0;
  isFlipped = false;
  document.getElementById('flashcard-inner').classList.remove('rotate-y-180');
  renderVocabCategories();
  renderVocabContent();
}

function renderVocabContent() {
  const cards = getFilteredFlashcards();
  if (!cards.length) return;
  if (currentCardIndex >= cards.length) currentCardIndex = 0;
  const card = cards[currentCardIndex];
  const micRes = document.getElementById('fc-mic-result');
  if (micRes) { micRes.classList.add('hidden'); micRes.innerHTML = ''; }
  const micBtn = document.getElementById('fc-mic-btn');
  if (micBtn) micBtn.textContent = '🎙️ Pronunciar';
  document.getElementById('fc-cat').textContent = card.cat;
  document.getElementById('fc-en').textContent = card.en;
  document.getElementById('fc-pron').textContent = card.pron || '';
  document.getElementById('fc-es').textContent = card.es;
  document.getElementById('fc-ex').textContent = card.ex ? `"${card.ex}"` : '';
  const exEsEl = document.getElementById('fc-ex-es');
  if (exEsEl) {
    exEsEl.textContent = card.exEs ? `🇪🇸 ${card.exEs}` : '';
    exEsEl.classList.toggle('hidden', !card.exEs);
  }
  const usesBox = document.getElementById('fc-uses-box');
  const usesList = document.getElementById('fc-uses-list');
  if (usesBox && usesList) {
    const hasUses = Array.isArray(card.uses) && card.uses.length > 0;
    usesBox.classList.toggle('hidden', !hasUses);
    usesList.innerHTML = hasUses ? card.uses.map(u => {
      const colonIdx = u.indexOf(':');
      const labelEs = colonIdx > -1 ? u.slice(0, colonIdx).trim() : '';
      const exampleEn = colonIdx > -1 ? u.slice(colonIdx + 1).trim() : u;
      const speakText = exampleEn.replace(/\s*\([^)]*\)/g, '').replace(/\s*\/\s*/g, ', ');
      return `
        <button type="button" onclick="event.stopPropagation(); speak('${escapeAttr(speakText)}')" class="w-full text-left bg-white/10 hover:bg-white/20 px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 transition active:scale-[0.99]">
          <span class="text-[11px] leading-snug text-indigo-50">
            ${labelEs ? `<strong class="text-amber-200">${escapeHtml(labelEs)}:</strong> ` : ''}${escapeHtml(exampleEn)}
          </span>
          <span class="shrink-0 text-xs">🔊</span>
        </button>
      `;
    }).join('') : '';
  }
  document.getElementById('fc-counter').textContent = `${currentCardIndex + 1} / ${cards.length}`;
}

function flipCard() {
  isFlipped = !isFlipped;
  document.getElementById('flashcard-inner').classList.toggle('rotate-y-180', isFlipped);
}
function nextCard() {
  const cards = getFilteredFlashcards();
  if (!cards.length) return;
  currentCardIndex = (currentCardIndex + 1) % cards.length;
  isFlipped = false;
  document.getElementById('flashcard-inner').classList.remove('rotate-y-180');
  renderVocabContent();
}
function prevCard() {
  const cards = getFilteredFlashcards();
  if (!cards.length) return;
  currentCardIndex = (currentCardIndex - 1 + cards.length) % cards.length;
  isFlipped = false;
  document.getElementById('flashcard-inner').classList.remove('rotate-y-180');
  renderVocabContent();
}
function speakCurrentCard() {
  const card = getFilteredFlashcards()[currentCardIndex];
  if (card) speak(card.en);
}
function speakCurrentCardExample() {
  const card = getFilteredFlashcards()[currentCardIndex];
  if (card && card.ex) speak(card.ex);
}

// ============================================================
// QUIZ INTERACTIVO (BASE + CLASSROOM IA)
// ============================================================
let currentQuizFilter = 'all';
let quizList = [];
let quizIdx = 0;
let quizScore = 0;
let quizAnswered = false;

function getAllQuizQuestions() {
  return [
    ...(CLASSROOM_DATA.generatedQuiz || []),
    ...(BASE_DATA.quizBank || [])
  ];
}

function startQuiz(filter) {
  currentQuizFilter = filter;
  const all = getAllQuizQuestions();
  const crBtn = document.getElementById('qfilter-classroom-btn');
  if (crBtn) {
    const crCount = (CLASSROOM_DATA.generatedQuiz || []).length;
    crBtn.classList.toggle('hidden', crCount === 0);
    if (crCount > 0) crBtn.textContent = `📚 Classroom (${crCount})`;
  }

  quizList = filter === 'all' ? [...all] : all.filter(q => q.level === filter);
  if (!quizList.length) quizList = [...all];
  quizIdx = 0;
  quizScore = 0;

  document.querySelectorAll('.qfilter-btn').forEach(btn => {
    const active = btn.dataset.qfilter === filter;
    btn.className = active
      ? 'qfilter-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white'
      : 'qfilter-btn px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700';
  });

  document.getElementById('quiz-result').classList.add('hidden');
  document.getElementById('quiz-card').classList.remove('hidden');
  renderQuizQuestion();
}

function renderQuizQuestion() {
  if (!quizList.length) return;
  quizAnswered = false;
  const item = quizList[quizIdx];
  document.getElementById('quiz-progress-label').textContent = `Pregunta ${quizIdx + 1} de ${quizList.length}`;
  document.getElementById('quiz-level-badge').textContent = item.level;
  document.getElementById('quiz-score-live').textContent = `Aciertos: ${quizScore}`;
  document.getElementById('quiz-question').textContent = item.q;
  const meaningEl = document.getElementById('quiz-meaning');
  if (meaningEl) {
    meaningEl.textContent = item.es ? `🇪🇸 ${item.es}` : '';
    meaningEl.classList.toggle('hidden', !item.es);
  }
  document.getElementById('quiz-feedback').classList.add('hidden');
  document.getElementById('quiz-next-btn').classList.add('hidden');

  document.getElementById('quiz-options').innerHTML = item.opts.map((opt, idx) => `
    <button onclick="selectQuizOption(${idx})" id="qopt-${idx}" class="w-full min-h-[48px] text-left px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 text-xs sm:text-sm font-semibold text-slate-800 transition">
      ${escapeHtml(opt)}
    </button>
  `).join('');
}

function selectQuizOption(idx) {
  if (quizAnswered) return;
  quizAnswered = true;
  const item = quizList[quizIdx];
  const correct = idx === item.ans;
  if (correct) { quizScore++; awardXp(10); playDuoSound("ok"); } else { playDuoSound("err"); }

  item.opts.forEach((_, i) => {
    const btn = document.getElementById('qopt-' + i);
    btn.disabled = true;
    if (i === item.ans) {
      btn.className = 'w-full min-h-[48px] text-left px-4 py-3 rounded-xl border-2 border-emerald-500 bg-emerald-50 text-xs sm:text-sm font-bold text-emerald-900';
    } else if (i === idx && !correct) {
      btn.className = 'w-full min-h-[48px] text-left px-4 py-3 rounded-xl border-2 border-rose-400 bg-rose-50 text-xs sm:text-sm font-bold text-rose-900';
    }
  });

  const fb = document.getElementById('quiz-feedback');
  fb.className = correct
    ? 'rounded-xl p-3.5 text-xs bg-emerald-50 border border-emerald-200 text-emerald-900'
    : 'rounded-xl p-3.5 text-xs bg-rose-50 border border-rose-200 text-rose-900';
  fb.innerHTML = `<strong>${correct ? '✅ ¡Correcto!' : '❌ Casi...'}</strong> ${escapeHtml(item.exp)}`;
  fb.classList.remove('hidden');

  document.getElementById('quiz-score-live').textContent = `Aciertos: ${quizScore}`;
  document.getElementById('quiz-next-btn').classList.remove('hidden');
}

function nextQuizQuestion() {
  quizIdx++;
  if (quizIdx >= quizList.length) {
    document.getElementById('quiz-card').classList.add('hidden');
    document.getElementById('quiz-result').classList.remove('hidden');
    const pct = Math.round((quizScore / quizList.length) * 100);
    document.getElementById('result-score').textContent = `${quizScore} / ${quizList.length} (${pct}%)`;
    document.getElementById('result-emoji').textContent = pct >= 85 ? '🏆' : pct >= 60 ? '👍' : '📚';
    document.getElementById('result-msg').textContent = pct >= 85
      ? '¡Excelente dominio de Inglés B1 & B2 Prácticas!'
      : '¡Buen avance! Repasa las explicaciones e inténtalo de nuevo.';
  } else {
    renderQuizQuestion();
  }
}

// ============================================================
// MODAL: AGREGAR FLASHCARDS, NOTAS Y RESPALDO JSON
// ============================================================
function openModal() { document.getElementById('add-modal').classList.remove('hidden'); }
function closeModal() { document.getElementById('add-modal').classList.add('hidden'); }
function toggleImportBox() { document.getElementById('import-box').classList.toggle('hidden'); }

function saveCustomFlashcard() {
  const en = document.getElementById('new-fc-en').value.trim();
  const es = document.getElementById('new-fc-es').value.trim();
  const ex = document.getElementById('new-fc-ex').value.trim();
  if (!en || !es) { showToast('Completa la palabra en inglés y su significado.'); return; }
  state.customFlashcards.push({ cat: 'Mis Cards', en, es, pron: '', ex: ex || en });
  saveState();
  document.getElementById('new-fc-en').value = '';
  document.getElementById('new-fc-es').value = '';
  document.getElementById('new-fc-ex').value = '';
  renderVocabCategories();
  renderVocabContent();
  closeModal();
  showToast('🃏 Flashcard guardada en "Mis Cards"');
}

function saveCustomNote() {
  const title = document.getElementById('new-note-title').value.trim();
  const body = document.getElementById('new-note-body').value.trim();
  if (!title || !body) { showToast('Escribe un título y el contenido de la nota.'); return; }
  state.customNotes.unshift({ title, body });
  saveState();
  document.getElementById('new-note-title').value = '';
  document.getElementById('new-note-body').value = '';
  renderCustomNotes();
  closeModal();
  showToast('📝 Nota guardada en Inicio');
}

function exportData() {
  const text = JSON.stringify(state);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast('📋 Respaldo JSON copiado al portapapeles'))
      .catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('📋 Respaldo JSON copiado al portapapeles');
  } catch (e) {
    showToast('No se pudo copiar automáticamente.');
  }
  document.body.removeChild(ta);
}

function importData() {
  const raw = document.getElementById('import-json-input').value.trim();
  try {
    const parsed = JSON.parse(raw);
    state = { ...state, ...parsed };
    saveState();
    renderAllDynamic();
    closeModal();
    showToast('✅ Datos importados correctamente');
  } catch (e) {
    showToast('❌ JSON inválido. Revisa el texto pegado.');
  }
}

// ============================================================
// REFUERZO ACTIVO: COMPLETA EL ESPACIO + RETOS + ERRORES COMUNES
// ============================================================
let currentFbFilter = 'all';
let fbList = [];
let fbIdx = 0;
let fbAnswered = false;

function getAllFillBlanks() {
  const cr = CLASSROOM_DATA.generatedFillBlanks || [];
  const base = (BASE_DATA.reinforcement && BASE_DATA.reinforcement.fillBlanks) || [];
  return [...cr, ...base];
}

function startFillBlanks(filter) {
  currentFbFilter = filter;
  const all = getAllFillBlanks();
  const crCount = (CLASSROOM_DATA.generatedFillBlanks || []).length;
  const crBtn = document.getElementById('fbfilter-classroom-btn');
  if (crBtn) {
    crBtn.classList.toggle('hidden', crCount === 0);
    if (crCount > 0) crBtn.textContent = `📚 Classroom (${crCount})`;
  }

  fbList = filter === 'all' ? [...all] : all.filter(item => item.level === filter);
  if (!fbList.length) fbList = [...all];
  fbIdx = 0;

  document.querySelectorAll('.fbfilter-btn').forEach(btn => {
    const active = btn.dataset.fbfilter === filter;
    btn.className = active
      ? 'fbfilter-btn px-3 py-1 rounded-xl text-xs font-bold bg-indigo-600 text-white'
      : 'fbfilter-btn px-3 py-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });

  renderFillBlank();
}

function buildCompletedSentence(sentence, answer) {
  const parts = String(answer || '').split('/').map(s => s.trim());
  let idx = 0;
  return String(sentence || '').replace(/___/g, () => parts[idx++] || answer);
}

function renderFillBlank() {
  if (!fbList.length) return;
  fbAnswered = false;
  const item = fbList[fbIdx];
  document.getElementById('fb-progress-label').textContent = `${fbIdx + 1} / ${fbList.length}`;
  document.getElementById('fb-topic-badge').textContent = `${item.level} • ${item.topic}`;
  document.getElementById('fb-sentence').innerHTML = escapeHtml(item.sentence).replace(
    /___/g,
    '<span class="inline-block px-2 py-0.5 mx-0.5 rounded-md bg-indigo-100 text-indigo-700 font-black">___</span>'
  );
  const hintEl = document.getElementById('fb-hint');
  hintEl.textContent = item.hint ? `💡 ${item.hint}` : '💡 Piensa en el tiempo verbal o estructura clave.';
  hintEl.classList.add('hidden');
  document.getElementById('fb-feedback').classList.add('hidden');

  document.getElementById('fb-options').innerHTML = (item.options || []).map((opt, idx) => `
    <button onclick="selectFillBlankOption(${idx})" id="fbopt-${idx}" class="min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-indigo-50 text-xs font-extrabold text-slate-800 transition active:scale-95">
      ${escapeHtml(opt)}
    </button>
  `).join('');
}

function toggleFillBlankHint() {
  const el = document.getElementById('fb-hint');
  if (el) el.classList.toggle('hidden');
}

function selectFillBlankOption(idx) {
  if (fbAnswered || !fbList.length) return;
  fbAnswered = true;
  const item = fbList[fbIdx];
  const chosen = item.options[idx];
  const correct = chosen === item.answer;
  const fullSentence = buildCompletedSentence(item.sentence, item.answer);
  if (correct) { awardXp(10); playDuoSound("ok"); } else { playDuoSound("err"); }

  item.options.forEach((opt, i) => {
    const btn = document.getElementById('fbopt-' + i);
    if (!btn) return;
    btn.disabled = true;
    if (opt === item.answer) {
      btn.className = 'min-h-[44px] px-3 py-2.5 rounded-xl border-2 border-emerald-500 bg-emerald-50 text-xs font-black text-emerald-900';
    } else if (i === idx && !correct) {
      btn.className = 'min-h-[44px] px-3 py-2.5 rounded-xl border-2 border-rose-400 bg-rose-50 text-xs font-black text-rose-900';
    }
  });

  const fb = document.getElementById('fb-feedback');
  fb.className = correct
    ? 'rounded-xl p-3 text-xs space-y-2 bg-emerald-50 border border-emerald-200 text-emerald-900'
    : 'rounded-xl p-3 text-xs space-y-2 bg-rose-50 border border-rose-200 text-rose-900';
  fb.innerHTML = `
    <div><strong>${correct ? '✅ ¡Exacto!' : '❌ Respuesta correcta: ' + escapeHtml(item.answer)}</strong> — ${escapeHtml(item.exp)}</div>
    <button onclick="speak('${escapeAttr(fullSentence)}')" class="w-full text-left bg-white px-3 py-2 rounded-lg border border-slate-200 text-indigo-900 font-bold flex items-center justify-between gap-2">
      <span>"${escapeHtml(fullSentence)}"</span><span class="shrink-0">🔊</span>
    </button>
  `;
  fb.classList.remove('hidden');
}

function nextFillBlank() {
  if (!fbList.length) return;
  fbIdx = (fbIdx + 1) % fbList.length;
  renderFillBlank();
}

function prevFillBlank() {
  if (!fbList.length) return;
  fbIdx = (fbIdx - 1 + fbList.length) % fbList.length;
  renderFillBlank();
}

function renderChallenges() {
  const el = document.getElementById('challenges-list');
  if (!el) return;
  const cr = CLASSROOM_DATA.generatedChallenges || [];
  const base = (BASE_DATA.reinforcement && BASE_DATA.reinforcement.miniChallenges) || [];
  const all = [...cr, ...base];

  el.innerHTML = all.map((c, idx) => `
    <div class="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="px-2 py-0.5 rounded-md ${c.level === 'Classroom' ? 'bg-emerald-600 text-white' : c.level === 'B1' ? 'bg-indigo-100 text-indigo-800' : 'bg-purple-100 text-purple-800'} text-[10px] font-black">${escapeHtml(c.level)}</span>
        <span class="font-bold text-slate-500">${escapeHtml(c.topic)}</span>
      </div>
      <p class="font-extrabold text-slate-900 text-xs sm:text-sm">${escapeHtml(c.promptEs)}</p>
      ${c.hintEn ? `<p class="text-[11px] text-amber-800">💡 Pista: ${escapeHtml(c.hintEn)}</p>` : ''}
      <button onclick="togglePanel('chal-ans-${idx}')" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] border border-indigo-200">
        👁️ Revelar respuesta y escuchar
      </button>
      <div id="chal-ans-${idx}" class="hidden pt-1">
        <button onclick="speak('${escapeAttr(c.answerEn)}')" class="w-full text-left bg-white hover:bg-indigo-50 px-3 py-2 rounded-lg border border-indigo-200 font-bold text-indigo-900 flex items-center justify-between gap-2">
          <span>"${escapeHtml(c.answerEn)}"</span><span class="shrink-0">🔊</span>
        </button>
      </div>
    </div>
  `).join('');
}

function renderCommonMistakes() {
  const el = document.getElementById('mistakes-list');
  if (!el) return;
  const cr = CLASSROOM_DATA.generatedMistakes || [];
  const base = (BASE_DATA.reinforcement && BASE_DATA.reinforcement.commonMistakes) || [];
  const all = [...cr, ...base];

  el.innerHTML = all.map(m => `
    <div class="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
      <div class="flex items-center justify-between gap-2">
        <span class="font-extrabold text-slate-800">${escapeHtml(m.topic)}</span>
        <span class="px-1.5 py-0.5 rounded text-[10px] font-black ${m.level === 'Classroom' ? 'bg-emerald-100 text-emerald-800' : m.level === 'B1' ? 'bg-indigo-100 text-indigo-700' : 'bg-purple-100 text-purple-700'}">${escapeHtml(m.level)}</span>
      </div>
      <div class="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg px-2.5 py-1.5 line-through font-semibold">
        ❌ ${escapeHtml(m.wrong)}
      </div>
      <button onclick="speak('${escapeAttr(m.right)}')" class="w-full text-left bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 rounded-lg px-2.5 py-1.5 font-bold flex items-center justify-between gap-2 transition">
        <span>✅ ${escapeHtml(m.right)}</span><span class="shrink-0">🔊</span>
      </button>
      <p class="text-[11px] text-slate-600 leading-relaxed">${escapeHtml(m.why)}</p>
    </div>
  `).join('');
}

// ============================================================
// B1 EXTRA: PROFESIONES (24) Y TEMAS DE VOCABULARIO
// ============================================================
function renderProfessions() {
  const el = document.getElementById('professions-grid');
  if (!el) return;
  const q = (document.getElementById('professions-search')?.value || '').toLowerCase().trim();
  const list = (BASE_DATA.professions || []).filter(p =>
    !q || p.en.toLowerCase().includes(q) || p.es.toLowerCase().includes(q)
  );
  if (!list.length) {
    el.innerHTML = '<p class="col-span-full text-slate-400 text-xs py-2">No se encontraron profesiones.</p>';
    return;
  }
  el.innerHTML = list.map(p => `
    <button onclick="speak('${escapeAttr(p.en + '. ' + p.ex)}')" class="min-h-[54px] text-left bg-slate-50 hover:bg-indigo-50 px-3 py-2 rounded-xl border border-slate-200 flex items-center justify-between gap-2 active:scale-95 transition">
      <div class="min-w-0">
        <div class="font-extrabold text-indigo-700">${escapeHtml(p.en)}</div>
        <div class="text-[11px] text-slate-500">${escapeHtml(p.es)}</div>
      </div>
      <span class="shrink-0">🔊</span>
    </button>
  `).join('');
}

let currentVocabThemeId = 'weather';

function selectVocabTheme(id) {
  currentVocabThemeId = id;
  renderVocabThemes();
}

function renderVocabThemes() {
  const tabsEl = document.getElementById('vocab-themes-tabs');
  const gridEl = document.getElementById('vocab-themes-grid');
  const themes = BASE_DATA.vocabThemes || [];
  if (!tabsEl || !gridEl || !themes.length) return;

  if (!themes.some(t => t.id === currentVocabThemeId)) {
    currentVocabThemeId = themes[0].id;
  }

  tabsEl.innerHTML = themes.map(t => `
    <button onclick="selectVocabTheme('${escapeAttr(t.id)}')" class="shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition ${currentVocabThemeId === t.id ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700'}">
      ${escapeHtml(t.label)}
    </button>
  `).join('');

  const activeTheme = themes.find(t => t.id === currentVocabThemeId) || themes[0];
  gridEl.innerHTML = (activeTheme.items || []).map(item => `
    <button onclick="speak('${escapeAttr(item.en + '. ' + item.ex)}')" class="min-h-[56px] text-left bg-slate-50 hover:bg-indigo-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 active:scale-[0.99] transition">
      <div class="space-y-0.5 min-w-0">
        <div class="font-extrabold text-indigo-700">${escapeHtml(item.en)} <span class="font-semibold text-slate-500">— ${escapeHtml(item.es)}</span></div>
        <div class="text-[11px] italic text-slate-600">"${escapeHtml(item.ex)}"</div>
      </div>
      <span class="shrink-0">🔊</span>
    </button>
  `).join('');
}

// ============================================================
// CONSTRUCTOR INTERACTIVO DE ORACIONES (ORDENA LAS PALABRAS)
// ============================================================
let sbIdx = 0;
let sbBank = [];
let sbSelected = [];

function shuffleWords_(words) {
  const arr = words.map((w, i) => ({ id: i, text: w }));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (arr.every((item, idx) => item.id === idx) && arr.length > 1) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }
  return arr;
}

function loadSentenceBuilderItem() {
  const list = (BASE_DATA.reinforcement && BASE_DATA.reinforcement.sentenceBuilder) || [];
  if (!list.length) return;
  if (sbIdx >= list.length) sbIdx = 0;
  const item = list[sbIdx];
  sbBank = shuffleWords_(item.words);
  sbSelected = [];
  renderSentenceBuilder();
}

function renderSentenceBuilder() {
  const list = (BASE_DATA.reinforcement && BASE_DATA.reinforcement.sentenceBuilder) || [];
  if (!list.length) return;
  const item = list[sbIdx];

  const label = document.getElementById('sb-progress-label');
  const badge = document.getElementById('sb-topic-badge');
  const prompt = document.getElementById('sb-prompt');
  const ansZone = document.getElementById('sb-answer-zone');
  const bankEl = document.getElementById('sb-word-bank');
  const fb = document.getElementById('sb-feedback');
  if (!ansZone || !bankEl) return;

  if (label) label.textContent = `${sbIdx + 1} / ${list.length}`;
  if (badge) badge.textContent = `${item.level} • ${item.topic}`;
  if (prompt) prompt.textContent = item.promptEs;
  if (fb) fb.classList.add('hidden');

  if (!sbSelected.length) {
    ansZone.innerHTML = '<span class="text-xs text-slate-400">Toca las palabras de abajo en orden...</span>';
  } else {
    ansZone.innerHTML = sbSelected.map((w, pos) => `
      <button onclick="removeBuilderWord(${pos})" class="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold shadow-sm active:scale-95 transition">
        ${escapeHtml(w.text)}
      </button>
    `).join('');
  }

  const usedIds = new Set(sbSelected.map(w => w.id));
  bankEl.innerHTML = sbBank.map((w, idx) => {
    const used = usedIds.has(w.id);
    return `
      <button ${used ? 'disabled' : ''} onclick="pickBuilderWord(${idx})" class="min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-extrabold transition ${used ? 'bg-slate-200 text-slate-400 border-slate-200 opacity-50' : 'bg-white hover:bg-indigo-50 text-slate-800 border-slate-300 shadow-xs active:scale-95'}">
        ${escapeHtml(w.text)}
      </button>
    `;
  }).join('');
}

function pickBuilderWord(bankIdx) {
  const word = sbBank[bankIdx];
  if (!word || sbSelected.some(w => w.id === word.id)) return;
  sbSelected.push(word);
  renderSentenceBuilder();
}

function removeBuilderWord(pos) {
  sbSelected.splice(pos, 1);
  renderSentenceBuilder();
}

function resetSentenceBuilder() {
  sbSelected = [];
  renderSentenceBuilder();
}

function checkSentenceBuilder() {
  const list = (BASE_DATA.reinforcement && BASE_DATA.reinforcement.sentenceBuilder) || [];
  if (!list.length) return;
  const item = list[sbIdx];
  const fb = document.getElementById('sb-feedback');
  if (!fb) return;

  if (sbSelected.length < item.words.length) {
    showToast('Coloca todas las palabras antes de comprobar.');
    return;
  }

  const userSentence = sbSelected.map(w => w.text).join(' ');
  const correctSentence = item.words.join(' ');
  const ok = userSentence === correctSentence;

  fb.className = ok
    ? 'rounded-xl p-3 text-xs space-y-2 bg-emerald-50 border border-emerald-200 text-emerald-900'
    : 'rounded-xl p-3 text-xs space-y-2 bg-rose-50 border border-rose-200 text-rose-900';
  fb.innerHTML = `
    <div><strong>${ok ? '✅ ¡Perfecto!' : '❌ Orden correcto:'}</strong> ${ok ? escapeHtml(item.exp) : ''}</div>
    <button onclick="speak('${escapeAttr(correctSentence)}')" class="w-full text-left bg-white px-3 py-2 rounded-lg border border-slate-200 text-indigo-900 font-bold flex items-center justify-between gap-2">
      <span>"${escapeHtml(correctSentence)}"</span><span class="shrink-0">🔊</span>
    </button>
    ${!ok ? `<div class="text-[11px] text-slate-700">💡 ${escapeHtml(item.exp)}</div>` : ''}
  `;
  fb.classList.remove('hidden');
  if (ok) { awardXp(15); playDuoSound("ok"); speak(correctSentence); } else { playDuoSound("err"); }
}

function nextSentenceBuilder() {
  const list = (BASE_DATA.reinforcement && BASE_DATA.reinforcement.sentenceBuilder) || [];
  if (!list.length) return;
  sbIdx = (sbIdx + 1) % list.length;
  loadSentenceBuilderItem();
}

function prevSentenceBuilder() {
  const list = (BASE_DATA.reinforcement && BASE_DATA.reinforcement.sentenceBuilder) || [];
  if (!list.length) return;
  sbIdx = (sbIdx - 1 + list.length) % list.length;
  loadSentenceBuilderItem();
}

// ============================================================
// B2 EXTRA: WH-QUESTIONS, FRECUENCIA, IRREGULARES, MODALES, COMPARATIVOS
// ============================================================
function renderIrregularVerbs() {
  const el = document.getElementById('b2-irregular-grid');
  if (!el) return;
  const q = (document.getElementById('irregular-search')?.value || '').toLowerCase().trim();
  const list = ((BASE_DATA.b2Extra && BASE_DATA.b2Extra.irregularVerbs) || []).filter(v =>
    !q ||
    v.base.toLowerCase().includes(q) ||
    v.past.toLowerCase().includes(q) ||
    v.es.toLowerCase().includes(q)
  );
  if (!list.length) {
    el.innerHTML = '<p class="col-span-full text-slate-400 text-xs py-2">No se encontraron verbos.</p>';
    return;
  }
  el.innerHTML = list.map(v => `
    <button onclick="speak('${escapeAttr(v.base + '. ' + v.past.replace(/\s*\(.*?\)/g, '') + '. ' + v.ex)}')" class="min-h-[64px] text-left bg-slate-50 hover:bg-purple-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 active:scale-[0.99] transition">
      <div class="space-y-0.5 min-w-0">
        <div class="font-extrabold text-purple-800">${escapeHtml(v.base)} → <span class="text-indigo-700">${escapeHtml(v.past)}</span> <span class="font-semibold text-slate-500">(${escapeHtml(v.es)})</span></div>
        ${v.pron ? `<div class="text-[10px] font-mono text-purple-700">🗣️ ${escapeHtml(v.pron)}</div>` : ''}
        <div class="text-[11px] italic text-slate-700">"${escapeHtml(v.ex)}"</div>
        ${v.exEs ? `<div class="text-[10px] text-slate-500">🇪🇸 ${escapeHtml(v.exEs)}</div>` : ''}
      </div>
      <span class="shrink-0">🔊</span>
    </button>
  `).join('');
}

function updateB2Simulator() {
  const sub = document.getElementById('b2-sim-sub')?.value || 'I';
  const tense = document.getElementById('b2-sim-tense')?.value || 'simple';
  const form = document.getElementById('b2-sim-form')?.value || 'aff';
  const out = document.getElementById('b2-sim-result');
  if (!out) return;

  const is3rd = sub === 'He' || sub === 'She';
  const esSubj = { I: 'Yo', She: 'Ella', He: 'Él', We: 'Nosotros', They: 'Ellos' }[sub];
  const lowSub = sub === 'I' ? 'I' : sub.toLowerCase();
  let en = '';
  let es = '';
  let why = '';

  if (tense === 'simple') {
    const esV = { I: 'estudio', She: 'estudia', He: 'estudia', We: 'estudiamos', They: 'estudian' }[sub];
    if (form === 'aff') {
      en = `${sub} ${is3rd ? 'studies' : 'study'} English every day.`;
      es = `${esSubj} ${esV} inglés todos los días.`;
      why = is3rd ? 'Con He/She/It en afirmativa: consonante + y → -ies (studies).' : 'Con I/We/They el verbo queda en forma base (study).';
    } else if (form === 'neg') {
      en = `${sub} ${is3rd ? "doesn't" : "don't"} study English on Sundays.`;
      es = `${esSubj} no ${esV} inglés los domingos.`;
      why = is3rd ? 'Con doesn\'t el verbo principal vuelve limpio (study, sin -ies).' : 'Usamos don\'t + verbo base.';
    } else {
      en = `${is3rd ? 'Does' : 'Do'} ${lowSub} study English every day?`;
      es = `¿${esSubj} ${esV} inglés todos los días?`;
      why = is3rd ? 'Pregunta en 3.ª persona: Does + sujeto + verbo base limpio.' : 'Pregunta con I/We/They: Do + sujeto + verbo base.';
    }
  } else if (tense === 'cont') {
    const be = sub === 'I' ? 'am' : is3rd ? 'is' : 'are';
    const beNeg = sub === 'I' ? 'am not' : is3rd ? "isn't" : "aren't";
    const esBe = { I: 'estoy', She: 'está', He: 'está', We: 'estamos', They: 'están' }[sub];
    if (form === 'aff') {
      en = `${sub} ${be} studying English right now.`;
      es = `${esSubj} ${esBe} estudiando inglés ahora mismo.`;
      why = 'Acción ocurriendo en este instante: To Be (am/is/are) + verbo-ing.';
    } else if (form === 'neg') {
      en = `${sub} ${beNeg} studying right now.`;
      es = `${esSubj} no ${esBe} estudiando ahora mismo.`;
      why = 'Solo niega el verbo To Be (am not / isn\'t / aren\'t) + verbo-ing.';
    } else {
      en = `${be[0].toUpperCase() + be.slice(1)} ${lowSub} studying English right now?`;
      es = `¿${esSubj} ${esBe} estudiando inglés ahora mismo?`;
      why = 'Solo mueve To Be al inicio: Am/Is/Are + sujeto + verbo-ing?';
    }
  } else {
    const esV = { I: 'estudié', She: 'estudió', He: 'estudió', We: 'estudiamos', They: 'estudiaron' }[sub];
    if (form === 'aff') {
      en = `${sub} studied English yesterday.`;
      es = `${esSubj} ${esV} inglés ayer.`;
      why = 'En Pasado Simple afirmativo, el verbo va en pasado (studied) igual para TODAS las personas.';
    } else if (form === 'neg') {
      en = `${sub} didn't study English yesterday.`;
      es = `${esSubj} no ${esV} inglés ayer.`;
      why = 'Con didn\'t el verbo vuelve a su forma base (study, ¡nunca didn\'t studied!).';
    } else {
      en = `Did ${lowSub} study English yesterday?`;
      es = `¿${esSubj} ${esV} inglés ayer?`;
      why = 'Pregunta en pasado: Did + sujeto + verbo en forma base.';
    }
  }

  out.innerHTML = `
    <button onclick="speak('${escapeAttr(en)}')" class="w-full text-left bg-purple-50/70 hover:bg-purple-100/70 border border-purple-200 rounded-xl p-3 flex items-center justify-between gap-2 active:scale-[0.99] transition">
      <div class="space-y-0.5 min-w-0">
        <div class="font-black text-purple-950 text-sm">"${escapeHtml(en)}"</div>
        <div class="text-[11px] text-slate-600">🇪🇸 ${escapeHtml(es)}</div>
        <div class="text-[10px] font-semibold text-indigo-800">💡 ${escapeHtml(why)}</div>
      </div>
      <span class="text-base shrink-0">🔊</span>
    </button>
  `;
}

function renderB2Extra() {
  const extra = BASE_DATA.b2Extra || {};
  updateB2Simulator();

  const whEl = document.getElementById('b2-wh-grid');
  if (whEl && Array.isArray(extra.whQuestions)) {
    whEl.innerHTML = extra.whQuestions.map(w => `
      <button onclick="speak('${escapeAttr(w.q + ' ' + w.a)}')" class="text-left bg-slate-50 hover:bg-indigo-50 p-3 rounded-xl border border-slate-200 space-y-1 active:scale-[0.99] transition">
        <div class="flex items-center justify-between gap-2">
          <span class="font-black text-indigo-700 text-xs">${escapeHtml(w.wh)} <span class="font-semibold text-slate-500">(${escapeHtml(w.es)})</span></span>
          <span>🔊</span>
        </div>
        <div class="text-[11px] text-slate-500">${escapeHtml(w.use)}</div>
        <div class="text-xs font-bold text-slate-900">"${escapeHtml(w.q)}"</div>
        ${w.pron ? `<div class="text-[10px] font-mono text-purple-700 break-words">🗣️ ${escapeHtml(w.pron)}</div>` : ''}
        <div class="text-[11px] text-emerald-700 font-semibold">→ ${escapeHtml(w.a)}</div>
        ${w.aEs ? `<div class="text-[10px] text-slate-500">🇪🇸 ${escapeHtml(w.aEs)}</div>` : ''}
      </button>
    `).join('');
  }

  const freqEl = document.getElementById('b2-freq-list');
  if (freqEl && Array.isArray(extra.frequencyAdverbs)) {
    freqEl.innerHTML = extra.frequencyAdverbs.map(f => `
      <button onclick="speak('${escapeAttr(f.word + '. ' + f.ex)}')" class="w-full text-left bg-slate-50 hover:bg-purple-50 p-3 rounded-xl border border-slate-200 space-y-1.5 active:scale-[0.99] transition">
        <div class="flex items-center justify-between gap-2">
          <div>
            <span class="font-black text-purple-700">${escapeHtml(f.word)}</span>
            <span class="text-slate-500 font-semibold"> — ${escapeHtml(f.es)}</span>
          </div>
          <span class="text-[11px] font-black text-indigo-700">${f.pct}% 🔊</span>
        </div>
        <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
          <div class="h-full bg-gradient-to-r from-indigo-500 to-purple-600 rounded-full" style="width: ${f.pct}%"></div>
        </div>
        <div class="text-[11px] italic text-slate-700">"${escapeHtml(f.ex)}"</div>
        ${f.pron ? `<div class="text-[10px] font-mono text-purple-700 break-words">🗣️ ${escapeHtml(f.pron)}</div>` : ''}
        ${f.exEs ? `<div class="text-[10px] text-slate-500">🇪🇸 ${escapeHtml(f.exEs)}</div>` : ''}
      </button>
    `).join('');
  }

  renderIrregularVerbs();

  const modalsEl = document.getElementById('b2-modals-list');
  if (modalsEl && Array.isArray(extra.modals)) {
    modalsEl.innerHTML = extra.modals.map(m => `
      <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1">
          <strong class="text-indigo-700 text-xs">${escapeHtml(m.modal)}</strong>
          <span class="text-[11px] font-bold text-slate-500">${escapeHtml(m.es)}</span>
        </div>
        <div class="text-[11px] text-slate-600">📐 ${escapeHtml(m.rule)}</div>
        <button onclick="speak('${escapeAttr(m.ex)}')" class="w-full text-left bg-white hover:bg-indigo-50 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-indigo-900 flex items-center justify-between gap-2">
          <div class="space-y-0.5 min-w-0">
            <div>"${escapeHtml(m.ex)}"</div>
            ${m.pron ? `<div class="text-[10px] font-mono text-purple-700/90 break-words">🗣️ ${escapeHtml(m.pron)}</div>` : ''}
            ${m.exEs ? `<div class="text-[11px] font-normal text-slate-500">🇪🇸 ${escapeHtml(m.exEs)}</div>` : ''}
          </div>
          <span class="shrink-0">🔊</span>
        </button>
      </div>
    `).join('');
  }

  const compEl = document.getElementById('b2-comp-list');
  if (compEl && Array.isArray(extra.comparatives)) {
    compEl.innerHTML = extra.comparatives.map(c => `
      <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5">
        <div class="font-extrabold text-purple-800">${escapeHtml(c.rule)}</div>
        <div class="flex flex-wrap gap-1.5 text-[11px]">
          <span class="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 font-bold">Comp: ${escapeHtml(c.comp)}</span>
          <span class="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 font-bold">Sup: ${escapeHtml(c.sup)}</span>
        </div>
        <button onclick="speak('${escapeAttr(c.ex)}')" class="w-full text-left bg-white hover:bg-purple-50 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 flex items-center justify-between gap-2">
          <div class="space-y-0.5 min-w-0">
            <div>"${escapeHtml(c.ex)}"</div>
            ${c.pron ? `<div class="text-[10px] font-mono text-purple-700/90 break-words">🗣️ ${escapeHtml(c.pron)}</div>` : ''}
            ${c.exEs ? `<div class="text-[11px] font-normal text-slate-500">🇪🇸 ${escapeHtml(c.exEs)}</div>` : ''}
          </div>
          <span class="shrink-0">🔊</span>
        </button>
      </div>
    `).join('');
  }
}

// ============================================================
// B1 EXTRA: ABECEDARIO (A-Z), DELETREADOR Y NÚMEROS
// ============================================================
const LETTER_TTS = {
  A: 'ay', B: 'bee', C: 'see', D: 'dee', E: 'ee', F: 'ef', G: 'jee',
  H: 'aych', I: 'eye', J: 'jay', K: 'kay', L: 'el', M: 'em', N: 'en',
  O: 'oh', P: 'pee', Q: 'cue', R: 'are', S: 'ess', T: 'tee', U: 'you',
  V: 'vee', W: 'double you', X: 'ex', Y: 'why', Z: 'zee'
};

function speakLetter(letter) {
  const up = String(letter || '').trim().toUpperCase();
  speak(LETTER_TTS[up] || up.toLowerCase());
}

function speakLetterPair(l1, l2) {
  const a = LETTER_TTS[String(l1).toUpperCase()] || l1;
  const b = LETTER_TTS[String(l2).toUpperCase()] || l2;
  speak(`${a}. ${b}.`);
}

function renderAlphabet() {
  const el = document.getElementById('alphabet-grid');
  if (!el) return;
  const letters = BASE_DATA.alphabet || [];
  el.innerHTML = letters.map(item => `
    <button onclick="speakLetter('${escapeAttr(item.l)}')" class="min-h-[54px] rounded-xl border p-2 text-center flex flex-col items-center justify-center active:scale-95 transition ${item.v ? 'bg-amber-50 border-amber-300 hover:bg-amber-100' : 'bg-slate-50 border-slate-200 hover:bg-indigo-50'}">
      <span class="text-base font-black ${item.v ? 'text-amber-800' : 'text-indigo-700'} leading-none">${escapeHtml(item.l)}</span>
      <span class="text-[10px] font-mono text-slate-500 mt-1">${escapeHtml(item.p)}</span>
    </button>
  `).join('');
}

function spellOutWord() {
  const input = document.getElementById('spell-input');
  const out = document.getElementById('spell-output');
  const raw = (input?.value || '').trim();
  if (!raw) {
    showToast('Escribe un nombre, palabra o correo para deletrear.');
    return;
  }
  const map = {};
  (BASE_DATA.alphabet || []).forEach(a => { map[a.l] = a.p; });
  const symbols = { '@': 'at', '.': 'dot', '_': 'underscore', '-': 'hyphen', '/': 'slash', ' ': 'space' };

  const chars = Array.from(raw);
  const spokenParts = [];
  const displayParts = [];

  chars.forEach(ch => {
    const up = ch.toUpperCase();
    if (symbols[ch]) {
      spokenParts.push(symbols[ch]);
      displayParts.push(`${ch === ' ' ? '␣' : ch}(${symbols[ch]})`);
    } else if (map[up]) {
      spokenParts.push(LETTER_TTS[up] || up.toLowerCase());
      displayParts.push(`${up} ${map[up]}`);
    } else {
      spokenParts.push(ch);
      displayParts.push(ch);
    }
  });

  if (out) {
    out.textContent = displayParts.join(' • ');
    out.classList.remove('hidden');
  }
  speak(spokenParts.join(', '));
}

let currentNumbersTab = 'basic';

function selectNumbersTab(tab) {
  currentNumbersTab = tab;
  document.querySelectorAll('.numtab-btn').forEach(btn => {
    const active = btn.dataset.numtab === tab;
    btn.className = active
      ? 'numtab-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-600 text-white'
      : 'numtab-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });
  renderNumbers();
}

function renderNumbers() {
  const el = document.getElementById('numbers-container');
  const nums = BASE_DATA.numbers;
  if (!el || !nums) return;

  if (currentNumbersTab === 'basic') {
    el.innerHTML = `
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        ${(nums.basic || []).map(item => `
          <button onclick="speak('${escapeAttr(item.n === '0' ? 'zero' : item.w)}')" class="min-h-[50px] bg-slate-50 hover:bg-purple-50 border border-slate-200 rounded-xl p-2 text-left flex items-center justify-between gap-1 active:scale-95 transition">
            <div class="min-w-0">
              <div class="font-black text-purple-700 text-sm leading-none">${escapeHtml(item.n)}</div>
              <div class="text-[11px] font-semibold text-slate-600 mt-0.5">${escapeHtml(item.w)}</div>
            </div>
            <span class="text-xs shrink-0">🔊</span>
          </button>
        `).join('')}
      </div>
    `;
  } else if (currentNumbersTab === 'tens') {
    el.innerHTML = `
      <div class="space-y-2.5">
        <div class="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-[11px] text-amber-900 space-y-1">
          <div><strong>⚠️ Truco de oro:</strong> <em>Hundred, Thousand y Million</em> <strong>NUNCA llevan "s"</strong> con un número delante (✅ <em>two hundred, ten thousand</em> • ❌ <em>two hundreds</em>).</div>
          <div><strong>Ojo con 40:</strong> Se escribe <strong>Forty</strong> (sin "u").</div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
          ${(nums.tensAndBig || []).map(item => `
            <button onclick="speak('${escapeAttr(item.w)}')" class="min-h-[58px] bg-slate-50 hover:bg-purple-50 border border-slate-200 rounded-xl px-3 py-2 text-left flex items-center justify-between gap-2 active:scale-95 transition">
              <div class="min-w-0">
                <div class="font-black text-purple-700 text-sm leading-none">${escapeHtml(item.n)}</div>
                <div class="text-[11px] font-bold text-slate-700 mt-0.5">${escapeHtml(item.w)}</div>
                ${item.p ? `<div class="text-[10px] font-mono text-slate-500">${escapeHtml(item.p)}</div>` : ''}
              </div>
              <span class="shrink-0">🔊</span>
            </button>
          `).join('')}
        </div>
        ${Array.isArray(nums.bigExamples) && nums.bigExamples.length ? `
          <div class="space-y-1.5 pt-1">
            <div class="font-extrabold text-indigo-800 text-xs">🧩 Ejemplos combinados (toca para escuchar):</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${nums.bigExamples.map(ex => `
                <button onclick="speak('${escapeAttr(ex.w)}')" class="min-h-[56px] bg-indigo-50/60 hover:bg-indigo-100/70 border border-indigo-200 rounded-xl px-3 py-2 text-left flex items-center justify-between gap-2 active:scale-[0.99] transition">
                  <div class="min-w-0">
                    <div class="font-black text-indigo-800 text-xs">${escapeHtml(ex.n)} <span class="font-bold text-slate-800">→ ${escapeHtml(ex.w)}</span></div>
                    <div class="text-[10px] font-mono text-indigo-700/80">${escapeHtml(ex.p)}</div>
                    <div class="text-[10px] text-slate-500">${escapeHtml(ex.tip)}</div>
                  </div>
                  <span class="shrink-0">🔊</span>
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  } else if (currentNumbersTab === 'teenty') {
    el.innerHTML = `
      <div class="space-y-2">
        <div class="bg-rose-50 border border-rose-200 rounded-xl p-2 text-[11px] text-rose-900">
          <strong>🎧 Entrena el oído:</strong> En <strong>-teen</strong> (13–19) la fuerza va al final (<em>fif-<strong>TEEN</strong></em>). En <strong>-ty</strong> (30–90) la fuerza va al inicio (<em><strong>FIF</strong>-ty</em>).
        </div>
        <div class="space-y-1.5">
          ${(nums.teenVsTy || []).map(pair => `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button onclick="speak('${escapeAttr(pair.teenW)}')" class="min-h-[46px] bg-indigo-50/70 hover:bg-indigo-100 border border-indigo-200 rounded-xl px-3 py-2 flex items-center justify-between gap-1 active:scale-95 transition">
                <span><strong class="text-indigo-800">${escapeHtml(pair.teenN)}</strong> ${escapeHtml(pair.teenW)}</span><span>🔊</span>
              </button>
              <button onclick="speak('${escapeAttr(pair.tyW)}')" class="min-h-[46px] bg-purple-50/70 hover:bg-purple-100 border border-purple-200 rounded-xl px-3 py-2 flex items-center justify-between gap-1 active:scale-95 transition">
                <span><strong class="text-purple-800">${escapeHtml(pair.tyN)}</strong> ${escapeHtml(pair.tyW)}</span><span>🔊</span>
              </button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  } else if (currentNumbersTab === 'ordinals') {
    el.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
        ${(nums.ordinals || []).map(item => `
          <button onclick="speak('${escapeAttr(item.w)}')" class="min-h-[50px] bg-slate-50 hover:bg-indigo-50 border border-slate-200 rounded-xl px-3 py-2 text-left flex items-center justify-between gap-1 active:scale-95 transition">
            <div>
              <div class="font-black text-indigo-700 text-sm leading-none">${escapeHtml(item.n)}</div>
              <div class="text-[11px] font-semibold text-slate-600 mt-0.5">${escapeHtml(item.w)}</div>
            </div>
            <span class="shrink-0">🔊</span>
          </button>
        `).join('')}
      </div>
    `;
  }
}

function speakCustomNumber() {
  const input = document.getElementById('number-speak-input');
  const val = (input?.value || '').trim();
  if (!val) {
    showToast('Escribe un número primero.');
    return;
  }
  speak(val);
}

function speakRandomNumber() {
  const n = Math.floor(Math.random() * 1000);
  const input = document.getElementById('number-speak-input');
  if (input) input.value = String(n);
  speak(String(n));
  showToast(`🎲 Escuchando: ${n}`);
}

// ============================================================
// B1 EXTRA: VERBO TO BE A FONDO (TIEMPOS, ESTADOS Y SIMULADOR)
// ============================================================
let currentToBeTense = 'present';

function selectToBeTense(tense) {
  currentToBeTense = tense;
  document.querySelectorAll('.tobetense-btn').forEach(btn => {
    const active = btn.dataset.tobetense === tense;
    btn.className = active
      ? 'tobetense-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white'
      : 'tobetense-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });
  renderToBeTenseBox();
}

function renderToBeTenseBox() {
  const el = document.getElementById('tobe-tense-box');
  const guide = BASE_DATA.toBeGuide;
  if (!el || !guide || !guide.tenses) return;
  const t = guide.tenses[currentToBeTense] || guide.tenses.present;

  el.innerHTML = `
    <div class="bg-indigo-50/70 border border-indigo-200 rounded-xl p-2.5 text-[11px] text-indigo-900">
      <strong>${escapeHtml(t.label)}:</strong> ${escapeHtml(t.note)}
    </div>
    <div class="overflow-x-auto rounded-xl border border-slate-200">
      <table class="w-full text-left border-collapse text-xs">
        <thead class="bg-slate-100 text-slate-600">
          <tr>
            <th class="p-2">Sujeto</th>
            <th class="p-2">✅ Afirm.</th>
            <th class="p-2">❌ Neg.</th>
            <th class="p-2">❓ Preg.</th>
            <th class="p-2 text-center">🔊</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-200 bg-white">
          ${(t.rows || []).map(r => `
            <tr onclick="speak('${escapeAttr(r.ex)}')" class="hover:bg-indigo-50 cursor-pointer">
              <td class="p-2 font-black text-indigo-700">${escapeHtml(r.sub)}</td>
              <td class="p-2 font-semibold text-emerald-800">${escapeHtml(r.aff)}</td>
              <td class="p-2 font-semibold text-rose-700">${escapeHtml(r.neg)}</td>
              <td class="p-2 font-semibold text-blue-700">${escapeHtml(r.q)}</td>
              <td class="p-2 text-center">🔊</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderToBeStates() {
  const el = document.getElementById('tobe-states-grid');
  const states = (BASE_DATA.toBeGuide && BASE_DATA.toBeGuide.states) || [];
  if (!el || !states.length) return;

  el.innerHTML = states.map(s => `
    <button onclick="speak('${escapeAttr(s.en)}')" class="text-left bg-slate-50 hover:bg-indigo-50 border border-slate-200 rounded-xl p-3 space-y-1 active:scale-[0.99] transition">
      <div class="flex items-center justify-between gap-2">
        <span class="font-extrabold text-indigo-800">${s.icon} ${escapeHtml(s.title)}</span>
        <span class="shrink-0">🔊</span>
      </div>
      <div class="text-[11px] text-slate-500">${escapeHtml(s.rule)}</div>
      <div class="text-xs font-bold text-slate-900">"${escapeHtml(s.en)}"</div>
      <div class="text-[11px] text-slate-500">🇪🇸 ${escapeHtml(s.es)}</div>
    </button>
  `).join('');
}

function updateToBeSimulator() {
  const sub = document.getElementById('tobe-sim-sub')?.value || 'I';
  const tense = document.getElementById('tobe-sim-tense')?.value || 'present';
  const form = document.getElementById('tobe-sim-form')?.value || 'aff';
  const out = document.getElementById('tobe-sim-result');
  if (!out) return;

  const isSing3 = sub === 'He' || sub === 'She' || sub === 'It';
  const complementEn = sub === 'It' ? 'sunny today' : 'ready for the class';
  const complementEs = {
    I: { present: 'listo para la clase', past: 'listo para la clase', future: 'listo para la clase' },
    You: { present: 'listo para la clase', past: 'listo para la clase', future: 'listo para la clase' },
    He: { present: 'listo para la clase', past: 'listo para la clase', future: 'listo para la clase' },
    She: { present: 'lista para la clase', past: 'lista para la clase', future: 'lista para la clase' },
    It: { present: 'soleado hoy', past: 'soleado ayer', future: 'soleado mañana' },
    We: { present: 'listos para la clase', past: 'listos para la clase', future: 'listos para la clase' },
    They: { present: 'listos para la clase', past: 'listos para la clase', future: 'listos para la clase' }
  }[sub][tense];

  const compTimeEn = sub === 'It'
    ? (tense === 'past' ? 'sunny yesterday' : tense === 'future' ? 'sunny tomorrow' : 'sunny today')
    : complementEn;

  let en = '';
  let es = '';
  const esSubj = { I: 'Yo', You: 'Tú', He: 'Él', She: 'Ella', It: 'El día', We: 'Nosotros', They: 'Ellos' }[sub];

  if (tense === 'present') {
    const v = sub === 'I' ? 'am' : isSing3 ? 'is' : 'are';
    const neg = sub === 'I' ? "am not (I'm not)" : isSing3 ? "isn't" : "aren't";
    const esV = { I: 'estoy', You: 'estás', He: 'está', She: 'está', It: 'está', We: 'estamos', They: 'están' }[sub];
    if (form === 'aff') { en = `${sub} ${v} ${compTimeEn}.`; es = `${esSubj} ${esV} ${complementEs}.`; }
    else if (form === 'neg') { en = `${sub} ${sub === 'I' ? 'am not' : neg} ${compTimeEn}.`; es = `${esSubj} no ${esV} ${complementEs}.`; }
    else { en = `${v[0].toUpperCase() + v.slice(1)} ${sub === 'I' ? 'I' : sub.toLowerCase()} ${compTimeEn}?`; es = `¿${esSubj} ${esV} ${complementEs}?`; }
  } else if (tense === 'past') {
    const v = (sub === 'I' || isSing3) ? 'was' : 'were';
    const neg = v === 'was' ? "wasn't" : "weren't";
    const esV = { I: 'estaba', You: 'estabas', He: 'estaba', She: 'estaba', It: 'estaba', We: 'estábamos', They: 'estaban' }[sub];
    if (form === 'aff') { en = `${sub} ${v} ${compTimeEn}.`; es = `${esSubj} ${esV} ${complementEs}.`; }
    else if (form === 'neg') { en = `${sub} ${neg} ${compTimeEn}.`; es = `${esSubj} no ${esV} ${complementEs}.`; }
    else { en = `${v[0].toUpperCase() + v.slice(1)} ${sub === 'I' ? 'I' : sub.toLowerCase()} ${compTimeEn}?`; es = `¿${esSubj} ${esV} ${complementEs}?`; }
  } else {
    const esV = { I: 'estaré', You: 'estarás', He: 'estará', She: 'estará', It: 'estará', We: 'estaremos', They: 'estarán' }[sub];
    if (form === 'aff') { en = `${sub} will be ${compTimeEn}.`; es = `${esSubj} ${esV} ${complementEs}.`; }
    else if (form === 'neg') { en = `${sub} won't be ${compTimeEn}.`; es = `${esSubj} no ${esV} ${complementEs}.`; }
    else { en = `Will ${sub === 'I' ? 'I' : sub.toLowerCase()} be ${compTimeEn}?`; es = `¿${esSubj} ${esV} ${complementEs}?`; }
  }

  out.innerHTML = `
    <button onclick="speak('${escapeAttr(en)}')" class="w-full text-left bg-white hover:bg-indigo-50 border border-indigo-200 rounded-xl p-3 flex items-center justify-between gap-2 active:scale-[0.99] transition">
      <div>
        <div class="font-black text-indigo-900 text-sm">"${escapeHtml(en)}"</div>
        <div class="text-[11px] text-slate-500 mt-0.5">🇪🇸 ${escapeHtml(es)}</div>
      </div>
      <span class="text-base shrink-0">🔊</span>
    </button>
  `;
}

// ============================================================
// RUTA CEFR B1 (INTERMEDIO) & B2 (INTERMEDIO ALTO)
// ============================================================
let currentCefrB1Vocab = 'travel';

function selectCefrB1Vocab(id) {
  currentCefrB1Vocab = id;
  renderCefrB1Vocab();
}

function renderCefrCardList_(elId, items, accentCls) {
  const el = document.getElementById(elId);
  if (!el || !Array.isArray(items)) return;
  el.innerHTML = items.map(it => `
    <div class="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
      <div class="font-extrabold ${accentCls}">${escapeHtml(it.title || it.name)}</div>
      ${it.formula ? `<div class="text-[11px] font-bold text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-slate-200">📐 ${escapeHtml(it.formula)}</div>` : ''}
      ${it.use ? `<p class="text-[11px] text-slate-600">${escapeHtml(it.use)}</p>` : ''}
      ${it.ex ? `
        <button onclick="speak('${escapeAttr(it.ex)}')" class="w-full text-left bg-white hover:bg-indigo-50 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-indigo-900 flex items-center justify-between gap-2 active:scale-[0.99] transition">
          <div class="space-y-0.5 min-w-0">
            <div>"${escapeHtml(it.ex)}"</div>
            ${it.pron ? `<div class="text-[10px] font-mono text-purple-700/90 break-words">🗣️ ${escapeHtml(it.pron)}</div>` : ''}
            ${it.exEs ? `<div class="text-[11px] font-normal text-slate-600">🇪🇸 ${escapeHtml(it.exEs)}</div>` : ''}
          </div>
          <span class="shrink-0">🔊</span>
        </button>
      ` : ''}
    </div>
  `).join('');
}

function renderCefrB1Vocab() {
  const tabsEl = document.getElementById('cefr-b1-vocab-tabs');
  const gridEl = document.getElementById('cefr-b1-vocab-grid');
  const themes = (BASE_DATA.cefrB1 && BASE_DATA.cefrB1.vocabThemes) || [];
  if (!tabsEl || !gridEl || !themes.length) return;

  if (!themes.some(t => t.id === currentCefrB1Vocab)) currentCefrB1Vocab = themes[0].id;
  tabsEl.innerHTML = themes.map(t => `
    <button onclick="selectCefrB1Vocab('${escapeAttr(t.id)}')" class="shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition ${currentCefrB1Vocab === t.id ? 'bg-sky-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700'}">
      ${escapeHtml(t.label)}
    </button>
  `).join('');

  const active = themes.find(t => t.id === currentCefrB1Vocab) || themes[0];
  gridEl.innerHTML = (active.items || []).map(it => `
    <button onclick="speak('${escapeAttr(it.en + '. ' + it.ex)}')" class="min-h-[60px] text-left bg-slate-50 hover:bg-sky-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 active:scale-[0.99] transition">
      <div class="space-y-0.5 min-w-0">
        <div class="font-extrabold text-sky-800">${escapeHtml(it.en)} <span class="font-semibold text-slate-500">— ${escapeHtml(it.es)}</span></div>
        ${it.pron ? `<div class="text-[10px] font-mono text-purple-700">🗣️ ${escapeHtml(it.pron)}</div>` : ''}
        <div class="text-[11px] italic text-slate-600">"${escapeHtml(it.ex)}"</div>
      </div>
      <span class="shrink-0">🔊</span>
    </button>
  `).join('');
}

function renderCefrModules() {
  const b1 = BASE_DATA.cefrB1 || {};
  renderCefrCardList_('cefr-b1-tenses', b1.tenses, 'text-sky-800');
  renderCefrCardList_('cefr-b1-conditionals', b1.conditionals, 'text-indigo-800');
  renderCefrCardList_('cefr-b1-passive', b1.passiveAndReported, 'text-purple-800');
  renderCefrCardList_('cefr-b1-extras', b1.grammarExtras, 'text-emerald-800');
  renderCefrB1Vocab();

  const b2 = BASE_DATA.cefrB2 || {};
  renderCefrCardList_('cefr-b2-tenses', b2.advancedTenses, 'text-fuchsia-800');
  renderCefrCardList_('cefr-b2-conditionals', b2.conditionalsAndWishes, 'text-purple-800');
  renderCefrCardList_('cefr-b2-modals', b2.modalsAndCausative, 'text-indigo-800');

  const connEl = document.getElementById('cefr-b2-connectors');
  if (connEl && b2.connectorsAndPhrasals) {
    const conns = b2.connectorsAndPhrasals.connectors || [];
    const pvs = b2.connectorsAndPhrasals.phrasalVerbs || [];
    connEl.innerHTML = `
      <div class="space-y-2">
        <div class="font-extrabold text-purple-800">🔗 Conectores Avanzados y Preguntas Indirectas:</div>
        ${conns.map(c => `
          <button onclick="speak('${escapeAttr(c.ex)}')" class="w-full text-left bg-slate-50 hover:bg-purple-50 p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
            <div class="space-y-0.5 min-w-0">
              <div><strong class="text-purple-800">${escapeHtml(c.word)}</strong> <span class="text-slate-500 font-semibold">— ${escapeHtml(c.es)}</span></div>
              <div class="text-[11px] italic text-slate-700">"${escapeHtml(c.ex)}"</div>
              ${c.pron ? `<div class="text-[10px] font-mono text-purple-700/90 break-words">🗣️ ${escapeHtml(c.pron)}</div>` : ''}
              ${c.exEs ? `<div class="text-[11px] text-slate-600">🇪🇸 ${escapeHtml(c.exEs)}</div>` : ''}
            </div>
            <span class="shrink-0">🔊</span>
          </button>
        `).join('')}
      </div>
      <div class="space-y-2 pt-2 border-t border-slate-100">
        <div class="font-extrabold text-fuchsia-800">🚀 Phrasal Verbs Clave de B2:</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${pvs.map(p => `
            <button onclick="speak('${escapeAttr(p.pv + '. ' + p.ex)}')" class="text-left bg-fuchsia-50/50 hover:bg-fuchsia-50 p-2.5 rounded-xl border border-fuchsia-200 flex items-center justify-between gap-2">
              <div class="space-y-0.5 min-w-0">
                <div class="font-extrabold text-fuchsia-800">${escapeHtml(p.pv)} <span class="font-semibold text-slate-500">(${escapeHtml(p.es)})</span></div>
                ${p.pron ? `<div class="text-[10px] font-mono text-purple-700">🗣️ ${escapeHtml(p.pron)}</div>` : ''}
                <div class="text-[11px] italic text-slate-600">"${escapeHtml(p.ex)}"</div>
              </div>
              <span class="shrink-0">🔊</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  const workEl = document.getElementById('cefr-b2-work');
  if (workEl && Array.isArray(b2.workAndDebate)) {
    workEl.innerHTML = b2.workAndDebate.map(w => `
      <button onclick="speak('${escapeAttr(w.ex)}')" class="w-full text-left bg-slate-50 hover:bg-indigo-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
        <div class="space-y-0.5 min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-black">${escapeHtml(w.cat)}</span>
            <strong class="text-indigo-800">${escapeHtml(w.en)}</strong>
          </div>
          ${w.pron ? `<div class="text-[10px] font-mono text-purple-700">🗣️ ${escapeHtml(w.pron)}</div>` : ''}
          <div class="text-[11px] text-slate-500 font-semibold">🇪🇸 ${escapeHtml(w.es)}</div>
          <div class="text-[11px] italic text-slate-700">"${escapeHtml(w.ex)}"</div>
        </div>
        <span class="shrink-0">🔊</span>
      </button>
    `).join('');
  }
}

// ============================================================
// 40 VERBOS MÁS COTIDIANOS (BUSCABLE Y POR CATEGORÍA)
// ============================================================
let currentEverydayVerbCat = 'all';

function setEverydayVerbCat(cat) {
  currentEverydayVerbCat = cat;
  document.querySelectorAll('.evcat-btn').forEach(btn => {
    const active = btn.dataset.evcat === cat;
    btn.className = active
      ? 'evcat-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white'
      : 'evcat-btn shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });
  renderEverydayVerbs();
}

function renderEverydayVerbs() {
  const el = document.getElementById('everyday-verbs-grid');
  if (!el) return;
  const q = (document.getElementById('everyday-verbs-search')?.value || '').toLowerCase().trim();
  const list = (BASE_DATA.everydayVerbs || []).filter(v => {
    const matchCat = currentEverydayVerbCat === 'all' || v.cat === currentEverydayVerbCat;
    if (!matchCat) return false;
    return !q ||
      v.base.toLowerCase().includes(q) ||
      v.past.toLowerCase().includes(q) ||
      v.es.toLowerCase().includes(q);
  });
  if (!list.length) {
    el.innerHTML = '<p class="col-span-full text-slate-400 text-xs py-2">No se encontraron verbos.</p>';
    return;
  }
  el.innerHTML = list.map(v => `
    <button onclick="speak('${escapeAttr(v.base.replace(/\s*\(.*?\)/g, '') + '. ' + v.ex)}')" class="min-h-[66px] text-left bg-slate-50 hover:bg-indigo-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 active:scale-[0.99] transition">
      <div class="space-y-0.5 min-w-0">
        <div class="font-extrabold text-indigo-800">${escapeHtml(v.base)} → <span class="text-purple-700">${escapeHtml(v.past)}</span> <span class="font-semibold text-slate-500">(${escapeHtml(v.es)})</span></div>
        <div class="text-[10px] font-mono text-purple-700">🗣️ ${escapeHtml(v.pron)}</div>
        <div class="text-[11px] italic text-slate-700">"${escapeHtml(v.ex)}"</div>
        <div class="text-[10px] text-slate-500">🇪🇸 ${escapeHtml(v.exEs)}</div>
      </div>
      <span class="shrink-0">🔊</span>
    </button>
  `).join('');
}

// ============================================================
// LECCIÓN DIARIA INTERACTIVA: RACHA, XP, SONIDOS Y 8 RETOS
// ============================================================
const DAILY_XP_GOAL = 50;

function getTodayKey_() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getYesterdayKey_() {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function playDuoSound(type) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playNote = (freq, start, dur, wave = 'sine', gainVal = 0.08) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(gainVal, now + start);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur);
    };
    if (type === 'ok') {
      playNote(523.25, 0, 0.12);
      playNote(659.25, 0.09, 0.18);
    } else if (type === 'err') {
      playNote(220, 0, 0.14, 'triangle', 0.09);
      playNote(185, 0.12, 0.2, 'triangle', 0.09);
    } else if (type === 'win') {
      playNote(523.25, 0, 0.12);
      playNote(659.25, 0.1, 0.12);
      playNote(783.99, 0.2, 0.14);
      playNote(1046.5, 0.32, 0.28);
    }
  } catch (_) {}
}

function awardXp(amount) {
  const today = getTodayKey_();
  const yesterday = getYesterdayKey_();
  if (state.lastPracticeDate !== today) {
    state.todayXp = 0;
    state.streak = state.lastPracticeDate === yesterday ? (state.streak || 0) + 1 : Math.max(1, state.streak ? 1 : 1);
    state.lastPracticeDate = today;
  }
  state.xp = (state.xp || 0) + amount;
  state.todayXp = (state.todayXp || 0) + amount;
  saveState();
  updateStreakAndXpUI();
}

function updateStreakAndXpUI() {
  const today = getTodayKey_();
  const yesterday = getYesterdayKey_();
  const todayXp = state.lastPracticeDate === today ? (state.todayXp || 0) : 0;
  const activeStreak = (state.lastPracticeDate === today || state.lastPracticeDate === yesterday) ? (state.streak || 0) : 0;

  const hdrStreak = document.getElementById('hdr-streak');
  const hdrXp = document.getElementById('hdr-xp');
  const homeStreak = document.getElementById('home-streak');
  const homeXp = document.getElementById('home-xp');
  const dailyLabel = document.getElementById('daily-xp-label');
  const dailyBar = document.getElementById('daily-xp-bar');

  if (hdrStreak) hdrStreak.textContent = String(activeStreak);
  if (hdrXp) hdrXp.textContent = String(state.xp || 0);
  if (homeStreak) homeStreak.textContent = `${activeStreak} ${activeStreak === 1 ? 'día' : 'días'}`;
  if (homeXp) homeXp.textContent = `${state.xp || 0} XP`;
  if (dailyLabel) dailyLabel.textContent = `${todayXp} / ${DAILY_XP_GOAL} XP hoy`;
  if (dailyBar) dailyBar.style.width = `${Math.min(100, Math.round((todayXp / DAILY_XP_GOAL) * 100))}%`;
}

let currentDuoFilter = 'all';
let duoSteps = [];
let duoIdx = 0;
let duoHearts = 3;
let duoSessionXp = 0;
let duoCorrectCount = 0;
let duoChecked = false;
let duoSelectedChoice = null;
let duoBank = [];
let duoPickedWords = [];

function shuffleArr_(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function openDuoLesson(filter) {
  switchTab('practice');
  switchPracticeSub('lesson');
  startDuoLesson(filter || 'all');
}

function buildDuoSteps_(filter) {
  const steps = [];
  const allCards = (BASE_DATA.baseFlashcards || []).filter(c => c.en && c.es && !c.en.includes('→') && !c.en.includes('vs.'));
  const filteredCards = filter === 'B3'
    ? allCards.filter(c => c.cat && c.cat.includes('(B3)'))
    : allCards;
  const allBuilders = ((BASE_DATA.reinforcement && BASE_DATA.reinforcement.sentenceBuilder) || []).filter(s => filter === 'all' || s.level === filter);
  const allFills = getAllFillBlanks().filter(f => filter === 'all' || f.level === filter);
  const allQuiz = getAllQuizQuestions().filter(q => filter === 'all' || q.level === filter);

  // 2 Listening exercises
  const listenPool = shuffleArr_(filteredCards.length >= 3 ? filteredCards : allCards);
  listenPool.slice(0, 2).forEach(card => {
    const distractors = shuffleArr_(allCards.filter(c => c.es !== card.es)).slice(0, 2).map(c => c.es);
    const opts = shuffleArr_([card.es, ...distractors]);
    steps.push({
      kind: 'listen',
      level: filter === 'all' ? 'B1/B2' : filter,
      instruction: 'Escucha y elige el significado correcto:',
      audioText: card.ex || card.en,
      context: card.ex ? `Frase: "${card.ex}"` : '',
      options: opts,
      correctIdx: opts.indexOf(card.es),
      explanation: `"${card.en}" significa "${card.es}". ${card.exEs ? 'Ejemplo: ' + card.exEs : ''}`
    });
  });

  // 2 Sentence Builder exercises
  shuffleArr_(allBuilders).slice(0, 2).forEach(sb => {
    steps.push({
      kind: 'builder',
      level: sb.level || 'B1',
      instruction: sb.promptEs,
      words: sb.words,
      correctText: sb.words.join(' '),
      explanation: sb.exp || ''
    });
  });

  // 2 Fill-in-the-blank exercises
  shuffleArr_(allFills).slice(0, 2).forEach(fb => {
    const opts = shuffleArr_(fb.options || []);
    steps.push({
      kind: 'fill',
      level: fb.level || 'B1',
      instruction: fb.sentence,
      context: fb.hint ? `💡 Pista: ${fb.hint}` : '',
      options: opts,
      correctIdx: opts.indexOf(fb.answer),
      fullSentence: buildCompletedSentence(fb.sentence, fb.answer),
      explanation: fb.exp || ''
    });
  });

  // 2 Quiz exercises
  shuffleArr_(allQuiz).slice(0, 2).forEach(qz => {
    steps.push({
      kind: 'quiz',
      level: qz.level || 'B1',
      instruction: qz.q,
      context: qz.es ? `🇪🇸 ${qz.es}` : '',
      options: qz.opts,
      correctIdx: qz.ans,
      explanation: qz.exp || ''
    });
  });

  return shuffleArr_(steps).slice(0, 8);
}

function startDuoLesson(filter) {
  currentDuoFilter = filter || 'all';
  document.querySelectorAll('.duofilter-btn').forEach(btn => {
    const active = btn.dataset.duofilter === currentDuoFilter;
    btn.className = active
      ? 'duofilter-btn px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white'
      : 'duofilter-btn px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-700';
  });

  duoSteps = buildDuoSteps_(currentDuoFilter);
  duoIdx = 0;
  duoHearts = 3;
  duoSessionXp = 0;
  duoCorrectCount = 0;
  duoChecked = false;

  document.getElementById('duo-complete')?.classList.add('hidden');
  document.getElementById('duo-stage')?.classList.remove('hidden');
  renderDuoStep();
}

function speakDuoAudio(rateOverride) {
  const step = duoSteps[duoIdx];
  if (!step || !step.audioText) return;
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(step.audioText);
    u.lang = 'en-US';
    u.rate = rateOverride || speechRate;
    window.speechSynthesis.speak(u);
  } catch (_) {}
}

function renderDuoStep() {
  if (!duoSteps.length) return;
  const step = duoSteps[duoIdx];
  duoChecked = false;
  duoSelectedChoice = null;

  const pct = Math.round((duoIdx / duoSteps.length) * 100);
  document.getElementById('duo-progress-bar').style.width = `${pct}%`;
  document.getElementById('duo-step-label').textContent = `${duoIdx + 1} / ${duoSteps.length}`;
  document.getElementById('duo-hearts').textContent = '❤️'.repeat(Math.max(0, duoHearts)) + '🤍'.repeat(Math.max(0, 3 - duoHearts));
  document.getElementById('duo-xp-badge').textContent = `+${duoSessionXp} XP`;
  document.getElementById('duo-level-badge').textContent = step.level;

  const typeMeta = {
    listen: { label: '🎧 Escucha y elige', cls: 'bg-indigo-100 text-indigo-800' },
    builder: { label: '🧩 Arma la oración', cls: 'bg-purple-100 text-purple-800' },
    fill: { label: '✍️ Completa el espacio', cls: 'bg-amber-100 text-amber-800' },
    quiz: { label: '🎯 Elige la correcta', cls: 'bg-emerald-100 text-emerald-800' }
  }[step.kind];

  const typeBadge = document.getElementById('duo-type-badge');
  typeBadge.textContent = typeMeta.label;
  typeBadge.className = `px-2.5 py-1 rounded-full text-[11px] font-black uppercase ${typeMeta.cls}`;

  const instrEl = document.getElementById('duo-instruction');
  if (step.kind === 'fill') {
    instrEl.innerHTML = escapeHtml(step.instruction).replace(
      /___/g,
      '<span class="inline-block px-2 py-0.5 mx-0.5 rounded-md bg-indigo-100 text-indigo-700 font-black">___</span>'
    );
  } else {
    instrEl.textContent = step.instruction;
  }

  const audioRow = document.getElementById('duo-audio-row');
  audioRow.classList.toggle('hidden', step.kind !== 'listen');

  const ctxEl = document.getElementById('duo-context');
  if (step.context && step.kind !== 'listen') {
    ctxEl.textContent = step.context;
    ctxEl.classList.remove('hidden');
  } else {
    ctxEl.classList.add('hidden');
  }

  const fb = document.getElementById('duo-feedback');
  fb.classList.add('hidden');

  const actionBtn = document.getElementById('duo-action-btn');
  actionBtn.textContent = 'COMPROBAR';
  actionBtn.className = 'w-full min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-sm active:scale-[0.99] transition';

  if (step.kind === 'builder') {
    duoBank = shuffleWords_(step.words);
    duoPickedWords = [];
    renderDuoBuilderBody();
  } else {
    renderDuoChoiceBody(step);
  }
}

function renderDuoChoiceBody(step) {
  const body = document.getElementById('duo-body');
  body.innerHTML = (step.options || []).map((opt, idx) => `
    <button onclick="selectDuoChoice(${idx})" id="duo-opt-${idx}" class="w-full min-h-[50px] text-left px-4 py-3 rounded-2xl border-2 border-slate-200 bg-slate-50 hover:bg-indigo-50 text-xs sm:text-sm font-bold text-slate-800 transition active:scale-[0.99]">
      ${escapeHtml(opt)}
    </button>
  `).join('');
}

function selectDuoChoice(idx) {
  if (duoChecked) return;
  duoSelectedChoice = idx;
  const step = duoSteps[duoIdx];
  (step.options || []).forEach((_, i) => {
    const btn = document.getElementById(`duo-opt-${i}`);
    if (!btn) return;
    btn.className = i === idx
      ? 'w-full min-h-[50px] text-left px-4 py-3 rounded-2xl border-2 border-indigo-600 bg-indigo-50 text-xs sm:text-sm font-black text-indigo-900 transition'
      : 'w-full min-h-[50px] text-left px-4 py-3 rounded-2xl border-2 border-slate-200 bg-slate-50 hover:bg-indigo-50 text-xs sm:text-sm font-bold text-slate-800 transition';
  });
}

function renderDuoBuilderBody() {
  const body = document.getElementById('duo-body');
  const usedIds = new Set(duoPickedWords.map(w => w.id));
  body.innerHTML = `
    <div class="min-h-[60px] p-3 rounded-2xl bg-slate-50 border-2 border-dashed border-indigo-200 flex flex-wrap gap-1.5 items-center">
      ${duoPickedWords.length === 0
        ? '<span class="text-xs text-slate-400">Toca las palabras de abajo en orden...</span>'
        : duoPickedWords.map((w, pos) => `
            <button ${duoChecked ? 'disabled' : ''} onclick="removeDuoWord(${pos})" class="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold shadow-sm active:scale-95 transition">
              ${escapeHtml(w.text)}
            </button>
          `).join('')}
    </div>
    <div class="flex flex-wrap gap-2">
      ${duoBank.map((w, idx) => {
        const used = usedIds.has(w.id);
        return `
          <button ${used || duoChecked ? 'disabled' : ''} onclick="pickDuoWord(${idx})" class="min-h-[42px] px-3.5 py-2 rounded-xl border-2 text-xs font-extrabold transition ${used ? 'bg-slate-200 text-slate-400 border-slate-200 opacity-50' : 'bg-white hover:bg-indigo-50 text-slate-800 border-slate-300 shadow-xs active:scale-95'}">
            ${escapeHtml(w.text)}
          </button>
        `;
      }).join('')}
    </div>
  `;
}

function pickDuoWord(idx) {
  if (duoChecked) return;
  const word = duoBank[idx];
  if (!word || duoPickedWords.some(w => w.id === word.id)) return;
  duoPickedWords.push(word);
  renderDuoBuilderBody();
}

function removeDuoWord(pos) {
  if (duoChecked) return;
  duoPickedWords.splice(pos, 1);
  renderDuoBuilderBody();
}

function handleDuoPrimaryAction() {
  if (!duoSteps.length) return;
  if (duoChecked) {
    duoIdx++;
    if (duoIdx >= duoSteps.length) {
      finishDuoLesson();
    } else {
      renderDuoStep();
    }
    return;
  }

  const step = duoSteps[duoIdx];
  let isCorrect = false;
  let correctDisplay = '';

  if (step.kind === 'builder') {
    if (duoPickedWords.length < step.words.length) {
      showToast('Coloca todas las palabras antes de comprobar.');
      return;
    }
    const userText = duoPickedWords.map(w => w.text).join(' ');
    isCorrect = userText === step.correctText;
    correctDisplay = step.correctText;
  } else {
    if (duoSelectedChoice === null) {
      showToast('Elige una opción primero.');
      return;
    }
    isCorrect = duoSelectedChoice === step.correctIdx;
    correctDisplay = step.options[step.correctIdx];

    (step.options || []).forEach((_, i) => {
      const btn = document.getElementById(`duo-opt-${i}`);
      if (!btn) return;
      btn.disabled = true;
      if (i === step.correctIdx) {
        btn.className = 'w-full min-h-[50px] text-left px-4 py-3 rounded-2xl border-2 border-emerald-500 bg-emerald-50 text-xs sm:text-sm font-black text-emerald-900';
      } else if (i === duoSelectedChoice && !isCorrect) {
        btn.className = 'w-full min-h-[50px] text-left px-4 py-3 rounded-2xl border-2 border-rose-400 bg-rose-50 text-xs sm:text-sm font-black text-rose-900';
      }
    });
  }

  duoChecked = true;
  if (step.kind === 'builder') renderDuoBuilderBody();

  const fb = document.getElementById('duo-feedback');
  const actionBtn = document.getElementById('duo-action-btn');

  if (isCorrect) {
    duoCorrectCount++;
    duoSessionXp += 10;
    awardXp(10);
    playDuoSound('ok');
    if (step.kind === 'builder') speak(step.correctText);
    else if (step.fullSentence) speak(step.fullSentence);

    fb.className = 'rounded-2xl p-3.5 text-xs space-y-1.5 bg-emerald-50 border-2 border-emerald-300 text-emerald-900';
    fb.innerHTML = `
      <div class="font-black text-sm">🎉 ¡Excelente! +10 XP</div>
      <div>${escapeHtml(step.explanation)}</div>
    `;
    actionBtn.textContent = duoIdx + 1 >= duoSteps.length ? 'VER RESULTADO 🏆' : 'CONTINUAR →';
    actionBtn.className = 'w-full min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-sm active:scale-[0.99] transition';
  } else {
    duoHearts = Math.max(0, duoHearts - 1);
    playDuoSound('err');
    document.getElementById('duo-hearts').textContent = '❤️'.repeat(duoHearts) + '🤍'.repeat(3 - duoHearts);

    fb.className = 'rounded-2xl p-3.5 text-xs space-y-1.5 bg-rose-50 border-2 border-rose-300 text-rose-900';
    fb.innerHTML = `
      <div class="font-black text-sm">💡 Casi — Respuesta correcta:</div>
      <div class="font-bold text-slate-900 bg-white px-3 py-1.5 rounded-xl border border-rose-200">${escapeHtml(correctDisplay)}</div>
      <div>${escapeHtml(step.explanation)}</div>
    `;
    actionBtn.textContent = duoIdx + 1 >= duoSteps.length ? 'VER RESULTADO 🏆' : 'ENTENDIDO, SEGUIR →';
    actionBtn.className = 'w-full min-h-[48px] px-4 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-black text-sm shadow-sm active:scale-[0.99] transition';
  }

  document.getElementById('duo-xp-badge').textContent = `+${duoSessionXp} XP`;
  fb.classList.remove('hidden');
}

function finishDuoLesson() {
  const bonus = 20;
  duoSessionXp += bonus;
  state.lessonsCompleted = (state.lessonsCompleted || 0) + 1;
  awardXp(bonus);
  playDuoSound('win');

  const acc = Math.round((duoCorrectCount / Math.max(1, duoSteps.length)) * 100);
  document.getElementById('duo-progress-bar').style.width = '100%';
  document.getElementById('duo-stage')?.classList.add('hidden');
  document.getElementById('duo-complete')?.classList.remove('hidden');

  document.getElementById('duo-complete-emoji').textContent = acc >= 80 ? '🏆' : acc >= 50 ? '⚡' : '💪';
  document.getElementById('duo-complete-title').textContent = acc >= 80 ? '¡Lección Perfecta!' : '¡Lección Completada!';
  document.getElementById('duo-res-xp').textContent = `+${duoSessionXp}`;
  document.getElementById('duo-res-acc').textContent = `${acc}%`;
  document.getElementById('duo-res-streak').textContent = `🔥 ${state.streak || 1}`;
}

// ============================================================
// ARRANQUE INICIAL
// ============================================================
function renderAllDynamic() {
  updateStreakAndXpUI();
  renderHomeSummary();
  renderConnectors();
  renderChecklists();
  updateProgressUI();
  renderCustomNotes();
  renderClassroom();
  renderAlphabet();
  renderNumbers();
  renderToBeTenseBox();
  renderToBeStates();
  updateToBeSimulator();
  renderPronounsTable();
  renderProfessions();
  renderVocabThemes();
  renderEverydayVerbs();
  updateAppSteps();
  renderPrepositions();
  renderExtraIdioms();
  renderRoutineVerbsAndSongVocab();
  renderB2Extra();
  renderCefrModules();
  renderB3PastVerbs();
  renderB3VerbBank();
  renderHomeworkScript();
  renderHomeworkAudios();
  updateTimerDisplay();
  renderQuestionBank();
  renderVocabCategories();
  renderVocabContent();
  startQuiz(currentQuizFilter);
  startDuoLesson(currentDuoFilter);
  loadSentenceBuilderItem();
  startFillBlanks(currentFbFilter);
  renderChallenges();
  renderCommonMistakes();
}

function initFlashcardSwipe() {
  const card = document.getElementById('flashcard-inner');
  if (!card) return;
  let startX = 0;
  let startY = 0;
  let swiped = false;

  card.addEventListener('touchstart', e => {
    const t = e.changedTouches[0];
    startX = t.clientX;
    startY = t.clientY;
    swiped = false;
  }, { passive: true });

  card.addEventListener('touchend', e => {
    const t = e.changedTouches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      swiped = true;
      if (dx < 0) nextCard();
      else prevCard();
    }
  }, { passive: true });

  card.addEventListener('click', e => {
    if (swiped) {
      e.stopImmediatePropagation();
      swiped = false;
    }
  }, true);
}

function initThemeUI() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const icon = document.getElementById('theme-icon');
  if (icon) icon.textContent = isDark ? '☀️' : '🌙';
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#121824' : '#4f46e5');
}

function toggleTheme() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const next = isDark ? 'light' : 'dark';
  if (next === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  try { localStorage.setItem('ingles_theme', next); } catch (e) {}
  initThemeUI();
}

function initCleanAccordions() {
  document.addEventListener('toggle', e => {
    const el = e.target;
    if (!el || el.tagName !== 'DETAILS' || !el.open) return;
    const parent = el.parentElement;
    if (!parent || !el.closest('main')) return;
    Array.from(parent.children).forEach(sib => {
      if (sib !== el && sib.tagName === 'DETAILS' && sib.open) {
        sib.open = false;
      }
    });
  }, true);
}

async function initAll() {
  initThemeUI();
  initCleanAccordions();
  await loadAllData();
  renderAllDynamic();
  initFlashcardSwipe();
  switchTab('home');
}

window.addEventListener('DOMContentLoaded', initAll);
