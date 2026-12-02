const FALLBACK_QUESTIONS = [
  {
    id: 1,
    type: 'spelling',
    badge: '拼字練習',
    subHint: '動詞 · /ɪkˈsplɔːr/',
    cn: '探索；探險',
    answerText: 'EXPLORE',
    tokens: ['E', 'X', 'P', 'L', 'O', 'R', 'E'],
    scrambled: ['L', 'E', 'R', 'O', 'X', 'E', 'P'],
    kbHint: '⌨️ 鍵盤：直接輸入 A–Z 填入 · Backspace 退回 · Enter 檢查/下一題'
  },
  {
    id: 2,
    type: 'sentence',
    badge: '句子重組',
    subHint: '點擊字卡或用鍵盤選取單字',
    cn: '每天一小步，終會帶來巨大的改變。',
    answerText: 'Small steps every day lead to big changes.',
    tokens: ['Small', 'steps', 'every', 'day', 'lead', 'to', 'big', 'changes.'],
    scrambled: ['day', 'big', 'Small', 'lead', 'changes.', 'every', 'to', 'steps'],
    kbHint: '⌨️ 鍵盤：按數字 1–8 或打字配對單字 · Backspace 退回 · Enter 檢查'
  },
  {
    id: 3,
    type: 'fill',
    badge: '句子填空',
    subHint: '直接輸入單字或點擊下方字卡填入空格',
    cn: '你幾歲？',
    answerText: 'How old are you?',
    prefix: 'How',
    suffix: 'are you?',
    blankAnswer: 'old',
    options: ['old', 'tall', 'many', 'much'],
    kbHint: '⌨️ 鍵盤：直接輸入英文單字或按 1–4 選字卡 · Enter 檢查/下一題'
  },
  {
    id: 4,
    type: 'dictation',
    badge: '聽寫測驗',
    subHint: '點擊「播放題目」聆聽句子並用鍵盤輸入',
    cn: '🎧 聽音輸入完整英文（提示：你幾歲？）',
    answerText: 'How old are you?',
    kbHint: '⌨️ 鍵盤：輸入完整英文句子（大小寫與標點皆可）· Enter 檢查'
  }
];

const STATE_STORAGE_KEY = 'elg_unit_states_v1';
let unitStates = loadAllUnitStates();

let UNITS = [];
let currentUnitId = '';
let studioOpen = false;
let editingQuestionIdx = null;

function loadAllUnitStates() {
  try {
    const raw = localStorage.getItem(STATE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function persistAllUnitStates() {
  try {
    localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(unitStates));
  } catch (_) {}
}

function getUnitState(unitId) {
  if (!unitStates[unitId]) {
    unitStates[unitId] = {
      currentIdx: 0,
      score: 0,
      streak: 0,
      maxStreak: 0,
      completed: [],
      questionDrafts: {}
    };
  }
  return unitStates[unitId];
}

function hasDraftContent(draft) {
  if (!draft) return false;
  if (draft.isSolved) return false;
  if (typeof draft.textInputValue === 'string' && draft.textInputValue.trim().length > 0) return true;
  if (Array.isArray(draft.placedIds) && draft.placedIds.some(id => id !== null)) return true;
  return false;
}

function updateTabStyles() {
  const drafts = currentUnitId ? getUnitState(currentUnitId).questionDrafts || {} : {};
  QUESTIONS.forEach((_, i) => {
    const tab = document.getElementById(`tab-${i}`);
    if (!tab) return;
    const cls = ['tab-btn'];
    if (i === currentIdx) cls.push('active');
    if (completed[i]) cls.push('done');
    else if (hasDraftContent(drafts[i])) cls.push('draft');
    tab.className = cls.join(' ');
  });
}

function saveCurrentProgress() {
  if (!currentUnitId || QUESTIONS.length === 0) return;
  const st = getUnitState(currentUnitId);
  st.currentIdx = currentIdx;
  st.score = score;
  st.streak = streak;
  st.maxStreak = maxStreak;
  st.completed = [...completed];
  if (!st.questionDrafts) st.questionDrafts = {};
  st.questionDrafts[currentIdx] = {
    isSolved: isSolvedCurrent,
    placedIds: [...placedIds],
    textInputValue
  };
  persistAllUnitStates();
  updateTabStyles();
}

let QUESTIONS = [];
let currentIdx = 0;
let score = 0;
let streak = 0;
let maxStreak = 0;
let completed = [];
let isSolvedCurrent = false;

let bankTiles = [];
let placedIds = [];
let typingBuffer = '';
let textInputValue = '';

// TTS State
let availableVoices = [];
let selectedVoiceURI = '';
let speechRate = 0.80;
let kidVoiceMode = true;

function pickBestKidFriendlyVoice(voices) {
  const priorityPatterns = [/ana/i, /child|kid/i, /zira/i, /aria/i, /jenny/i, /samantha/i, /google us english/i, /hazel/i, /susan/i];
  for (const pat of priorityPatterns) {
    const hit = voices.find(v => pat.test(v.name));
    if (hit) return hit;
  }
  const nonMale = voices.find(v => !/david|mark|george|daniel|guy|ryan/i.test(v.name));
  return nonMale || voices.find(v => v.lang === 'en-US') || voices[0];
}

function loadVoices() {
  if (!('speechSynthesis' in window)) return;
  const all = window.speechSynthesis.getVoices();
  const enVoices = all.filter(v => v.lang && v.lang.toLowerCase().startsWith('en'));
  availableVoices = enVoices.length > 0 ? enVoices : all;

  const select = document.getElementById('voice-select');
  select.innerHTML = '';

  if (availableVoices.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = '預設英文語音';
    select.appendChild(opt);
    return;
  }

  availableVoices.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    const cleanName = v.name.replace(/Microsoft |Google |Apple /g, '');
    opt.textContent = `[${v.lang}] ${cleanName}`;
    select.appendChild(opt);
  });

  if (selectedVoiceURI && availableVoices.some(v => v.voiceURI === selectedVoiceURI)) {
    select.value = selectedVoiceURI;
  } else {
    const preferred = pickBestKidFriendlyVoice(availableVoices);
    selectedVoiceURI = preferred.voiceURI;
    select.value = selectedVoiceURI;
  }
}

if ('speechSynthesis' in window) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

function onVoiceChange() {
  selectedVoiceURI = document.getElementById('voice-select').value;
  speakPrompt();
}

function toggleKidVoice() {
  kidVoiceMode = !kidVoiceMode;
  const btn = document.getElementById('btn-kid-voice');
  if (kidVoiceMode) {
    btn.className = 'kid-btn active';
    btn.textContent = '👧 小朋友聲線';
  } else {
    btn.className = 'kid-btn inactive';
    btn.textContent = '🧑 原聲';
  }
  speakPrompt();
}

function onRateChange(val) {
  speechRate = parseFloat(val);
  document.getElementById('rate-val').textContent = `${speechRate.toFixed(2)}x`;
}

function isDictationType(type) {
  return type === 'dictation' || type === 'dictation_word';
}

function buildTabs() {
  const strip = document.getElementById('tab-strip');
  strip.innerHTML = '';
  const shortLabels = {
    spelling: '拼字',
    sentence: '重組',
    fill: '填空',
    dictation: '句聽',
    dictation_word: '字聽'
  };
  QUESTIONS.forEach((q, idx) => {
    const btn = document.createElement('button');
    btn.id = `tab-${idx}`;
    btn.type = 'button';
    btn.textContent = `${idx + 1}.${shortLabels[q.type] || q.badge}`;
    btn.className = 'tab-btn';
    btn.onclick = () => jumpTo(idx);
    strip.appendChild(btn);
  });
}

function initQuestion(idx, autoPlayDictation = false) {
  currentIdx = idx;
  typingBuffer = '';
  const q = QUESTIONS[idx];
  const st = currentUnitId ? getUnitState(currentUnitId) : null;
  const draft = st?.questionDrafts?.[idx] || null;

  isSolvedCurrent = Boolean(draft && draft.isSolved);
  textInputValue = (draft && typeof draft.textInputValue === 'string') ? draft.textInputValue : '';

  if (q.type === 'spelling' || q.type === 'sentence') {
    bankTiles = q.scrambled.map((text, i) => ({ id: i, text, used: false }));
    if (draft && Array.isArray(draft.placedIds)) {
      if (q.type === 'spelling' && draft.placedIds.length === q.tokens.length) {
        const seen = new Set();
        placedIds = draft.placedIds.map(tid => {
          if (tid !== null && tid >= 0 && tid < bankTiles.length && !seen.has(tid)) {
            seen.add(tid);
            bankTiles[tid].used = true;
            return tid;
          }
          return null;
        });
      } else if (q.type === 'sentence') {
        const seen = new Set();
        placedIds = [];
        draft.placedIds.forEach(tid => {
          if (tid !== null && tid >= 0 && tid < bankTiles.length && !seen.has(tid)) {
            seen.add(tid);
            bankTiles[tid].used = true;
            placedIds.push(tid);
          }
        });
      } else {
        placedIds = q.type === 'spelling' ? new Array(q.tokens.length).fill(null) : [];
      }
    } else {
      placedIds = q.type === 'spelling' ? new Array(q.tokens.length).fill(null) : [];
    }
  } else {
    bankTiles = [];
    placedIds = [];
  }

  document.getElementById('q-counter').textContent = `${idx + 1} / ${QUESTIONS.length}`;
  document.getElementById('mode-badge').textContent = q.badge;
  document.getElementById('sub-hint').textContent = q.subHint;
  document.getElementById('cn-prompt').textContent = q.cn;
  document.getElementById('kb-hint').textContent = q.kbHint;
  document.getElementById('speak-label').textContent = isDictationType(q.type) ? '播放題目' : '朗讀';

  if (st) {
    st.currentIdx = idx;
    persistAllUnitStates();
  }
  updateTabStyles();

  if (isSolvedCurrent) {
    showFeedback(true, `✓ 正確！${q.answerText}`);
  } else {
    hideFeedback();
  }
  updateProgress();
  renderBoard();

  if (autoPlayDictation && isDictationType(q.type) && !isSolvedCurrent) {
    speakPrompt();
  }
}

function updateProgress() {
  const doneCount = completed.filter(Boolean).length;
  const pct = QUESTIONS.length ? (doneCount / QUESTIONS.length) * 100 : 0;
  document.getElementById('progress-bar').style.width = `${pct}%`;
  document.getElementById('score-val').textContent = score;
  document.getElementById('streak-val').textContent = streak;
}

function getPrefixMatchTile() {
  if (!typingBuffer) return null;
  const lower = typingBuffer.toLowerCase();
  return bankTiles.find(t => !t.used && t.text.toLowerCase().startsWith(lower)) || null;
}

function renderBoard() {
  const q = QUESTIONS[currentIdx];
  const answerArea = document.getElementById('answer-area');
  const tileBank = document.getElementById('tile-bank');
  const typingBar = document.getElementById('typing-bar');
  const typingBufEl = document.getElementById('typing-buffer');

  answerArea.innerHTML = '';
  tileBank.innerHTML = '';

  if (q.type === 'sentence' && typingBuffer) {
    typingBar.classList.add('visible');
    typingBufEl.textContent = typingBuffer;
  } else {
    typingBar.classList.remove('visible');
  }

  if (q.type === 'spelling') {
    const firstEmpty = placedIds.indexOf(null);
    placedIds.forEach((tileId, slotIdx) => {
      const slot = document.createElement('button');
      slot.type = 'button';
      if (tileId !== null) {
        const tile = bankTiles.find(t => t.id === tileId);
        slot.textContent = tile.text;
        slot.className = 'slot-btn slot-filled';
        slot.onclick = () => removeFromSlot(slotIdx);
      } else {
        const isNext = slotIdx === firstEmpty && !isSolvedCurrent;
        slot.className = `slot-btn slot-empty${isNext ? ' next' : ''}`;
        slot.disabled = true;
      }
      answerArea.appendChild(slot);
    });

    bankTiles.forEach(tile => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = tile.text;
      if (tile.used) {
        btn.className = 'tile-btn letter used';
        btn.disabled = true;
      } else {
        btn.className = 'tile-btn letter';
        btn.onclick = () => selectTile(tile.id);
      }
      tileBank.appendChild(btn);
    });
  } else if (q.type === 'sentence') {
    if (placedIds.length === 0) {
      const placeholder = document.createElement('span');
      placeholder.textContent = '請點擊字卡、按數字 1–8 或直接打字排列句子…';
      placeholder.className = 'placeholder-text';
      answerArea.appendChild(placeholder);
    } else {
      placedIds.forEach((tileId, posIdx) => {
        const tile = bankTiles.find(t => t.id === tileId);
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.textContent = tile.text;
        pill.className = 'sentence-pill';
        pill.onclick = () => removeFromSentence(posIdx);
        answerArea.appendChild(pill);
      });
    }

    const matchedTile = getPrefixMatchTile();
    bankTiles.forEach((tile, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const numSpan = `<span class="key-num">${idx + 1}</span>`;
      const isMatched = matchedTile && matchedTile.id === tile.id;
      if (tile.used) {
        btn.innerHTML = `${numSpan}<span style="opacity:0">${tile.text}</span>`;
        btn.className = 'tile-btn word used';
        btn.disabled = true;
      } else {
        btn.innerHTML = `${numSpan}<span>${tile.text}</span>`;
        btn.className = `tile-btn word${isMatched ? ' matched' : ''}`;
        btn.onclick = () => selectTile(tile.id);
      }
      tileBank.appendChild(btn);
    });
  } else if (q.type === 'fill') {
    const wrap = document.createElement('div');
    wrap.className = 'fill-wrap';

    const pre = document.createElement('span');
    pre.textContent = q.prefix;

    const input = document.createElement('input');
    input.id = 'inline-text-input';
    input.type = 'text';
    input.value = textInputValue;
    input.placeholder = '___';
    input.disabled = isSolvedCurrent;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.className = 'inline-input fill-box';
    input.oninput = (e) => {
      textInputValue = e.target.value;
      hideFeedback();
      updatePrimaryButton();
      highlightFillOptions();
      saveCurrentProgress();
    };
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handlePrimaryAction();
      }
    };

    const suf = document.createElement('span');
    suf.textContent = q.suffix;

    wrap.appendChild(pre);
    wrap.appendChild(input);
    wrap.appendChild(suf);
    answerArea.appendChild(wrap);

    q.options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.opt = opt;
      btn.innerHTML = `<span class="key-num">${idx + 1}</span><span>${opt}</span>`;
      const isSelected = textInputValue.trim().toLowerCase() === opt.toLowerCase();
      btn.className = `tile-btn word${isSelected ? ' matched' : ''}`;
      btn.onclick = () => {
        if (isSolvedCurrent) return;
        textInputValue = opt;
        const inp = document.getElementById('inline-text-input');
        if (inp) inp.value = opt;
        hideFeedback();
        updatePrimaryButton();
        highlightFillOptions();
        saveCurrentProgress();
      };
      tileBank.appendChild(btn);
    });

    setTimeout(() => { if (!isSolvedCurrent) input.focus(); }, 20);
  } else if (isDictationType(q.type)) {
    const input = document.createElement('input');
    input.id = 'inline-text-input';
    input.type = 'text';
    input.value = textInputValue;
    input.placeholder = q.type === 'dictation_word'
      ? '請聽朗讀後，在此用鍵盤輸入英文單字…'
      : '請聽朗讀後，在此用鍵盤輸入完整英文句子…';
    input.disabled = isSolvedCurrent;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.className = 'inline-input dictation-box';
    input.oninput = (e) => {
      textInputValue = e.target.value;
      hideFeedback();
      updatePrimaryButton();
      saveCurrentProgress();
    };
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handlePrimaryAction();
      }
    };
    answerArea.appendChild(input);

    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.innerHTML = '🎧 再聽一次（可調整上方語音／語速）';
    replayBtn.className = 'sec-btn';
    replayBtn.style.color = 'var(--accent-sky-soft)';
    replayBtn.onclick = () => speakPrompt();
    tileBank.appendChild(replayBtn);

    setTimeout(() => { if (!isSolvedCurrent) input.focus(); }, 20);
  }

  updatePrimaryButton();
}

function highlightFillOptions() {
  const tileBank = document.getElementById('tile-bank');
  Array.from(tileBank.children).forEach(btn => {
    const opt = btn.dataset.opt;
    if (!opt) return;
    const isSelected = textInputValue.trim().toLowerCase() === opt.toLowerCase();
    btn.className = `tile-btn word${isSelected ? ' matched' : ''}`;
  });
}

function selectTile(tileId) {
  if (isSolvedCurrent) return;
  const q = QUESTIONS[currentIdx];
  const tile = bankTiles.find(t => t.id === tileId);
  if (!tile || tile.used) return;

  if (q.type === 'spelling') {
    const emptyIdx = placedIds.indexOf(null);
    if (emptyIdx === -1) return;
    placedIds[emptyIdx] = tileId;
  } else {
    placedIds.push(tileId);
    typingBuffer = '';
  }

  tile.used = true;
  hideFeedback();
  renderBoard();
  saveCurrentProgress();
}

function removeFromSlot(slotIdx) {
  if (isSolvedCurrent) return;
  const tileId = placedIds[slotIdx];
  if (tileId === null) return;
  const tile = bankTiles.find(t => t.id === tileId);
  if (tile) tile.used = false;
  placedIds[slotIdx] = null;
  hideFeedback();
  renderBoard();
  saveCurrentProgress();
}

function removeFromSentence(posIdx) {
  if (isSolvedCurrent) return;
  const [tileId] = placedIds.splice(posIdx, 1);
  const tile = bankTiles.find(t => t.id === tileId);
  if (tile) tile.used = false;
  hideFeedback();
  renderBoard();
  saveCurrentProgress();
}

function clearAnswer() {
  const q = QUESTIONS[currentIdx];
  if (!q) return;
  isSolvedCurrent = false;
  if (completed[currentIdx]) {
    completed[currentIdx] = false;
  }
  typingBuffer = '';
  textInputValue = '';
  if (q.type === 'spelling' || q.type === 'sentence') {
    bankTiles.forEach(t => { t.used = false; });
    placedIds = q.type === 'spelling' ? new Array(q.tokens.length).fill(null) : [];
  }
  hideFeedback();
  updateProgress();
  renderBoard();
  saveCurrentProgress();
}

function useHint() {
  if (isSolvedCurrent) return;
  const q = QUESTIONS[currentIdx];
  typingBuffer = '';

  if (q.type === 'spelling') {
    let targetSlot = -1;
    for (let i = 0; i < q.tokens.length; i++) {
      const tid = placedIds[i];
      const currentChar = tid !== null ? bankTiles.find(t => t.id === tid).text : null;
      if (currentChar !== q.tokens[i]) {
        targetSlot = i;
        break;
      }
    }
    if (targetSlot === -1) return;

    if (placedIds[targetSlot] !== null) {
      const oldTile = bankTiles.find(t => t.id === placedIds[targetSlot]);
      if (oldTile) oldTile.used = false;
      placedIds[targetSlot] = null;
    }

    const neededChar = q.tokens[targetSlot];
    let matchTile = bankTiles.find(t => !t.used && t.text === neededChar);
    if (!matchTile) {
      for (let j = targetSlot + 1; j < placedIds.length; j++) {
        const tid = placedIds[j];
        if (tid !== null) {
          const t = bankTiles.find(x => x.id === tid);
          if (t && t.text === neededChar) {
            placedIds[j] = null;
            t.used = false;
            matchTile = t;
            break;
          }
        }
      }
    }
    if (matchTile) {
      matchTile.used = true;
      placedIds[targetSlot] = matchTile.id;
    }
  } else if (q.type === 'sentence') {
    let targetPos = 0;
    while (targetPos < placedIds.length) {
      const t = bankTiles.find(x => x.id === placedIds[targetPos]);
      if (t.text !== q.tokens[targetPos]) break;
      targetPos++;
    }
    if (targetPos >= q.tokens.length) return;

    while (placedIds.length > targetPos) {
      const removedId = placedIds.pop();
      const t = bankTiles.find(x => x.id === removedId);
      if (t) t.used = false;
    }

    const neededWord = q.tokens[targetPos];
    const matchTile = bankTiles.find(t => !t.used && t.text === neededWord);
    if (matchTile) {
      matchTile.used = true;
      placedIds.push(matchTile.id);
    }
  } else if (q.type === 'fill') {
    textInputValue = q.blankAnswer;
  } else if (q.type === 'dictation_word') {
    const target = q.answerText.trim();
    const cur = textInputValue.trim();
    let matchLen = 0;
    while (matchLen < cur.length && matchLen < target.length) {
      if (cur[matchLen].toLowerCase() !== target[matchLen].toLowerCase()) break;
      matchLen++;
    }
    if (matchLen < target.length) {
      textInputValue = target.slice(0, matchLen + 1);
    }
  } else if (q.type === 'dictation') {
    const targetWords = q.answerText.split(' ');
    const currentWords = textInputValue.trim() ? textInputValue.trim().split(/\s+/) : [];
    let matchCount = 0;
    while (matchCount < currentWords.length && matchCount < targetWords.length) {
      if (currentWords[matchCount].toLowerCase().replace(/[?.!]/g, '') !== targetWords[matchCount].toLowerCase().replace(/[?.!]/g, '')) break;
      matchCount++;
    }
    if (matchCount < targetWords.length) {
      const nextSlice = targetWords.slice(0, matchCount + 1).join(' ');
      textInputValue = nextSlice + (matchCount + 1 < targetWords.length ? ' ' : '');
    }
  }

  hideFeedback();
  renderBoard();
  saveCurrentProgress();
}

function updatePrimaryButton() {
  const btn = document.getElementById('btn-primary');
  const q = QUESTIONS[currentIdx];

  if (isSolvedCurrent) {
    btn.disabled = false;
    btn.textContent = currentIdx < QUESTIONS.length - 1 ? '下一題 →' : '查看結果 →';
    btn.className = 'pri-btn next';
    return;
  }

  let isReady = false;
  if (q.type === 'spelling') {
    isReady = placedIds.every(id => id !== null);
  } else if (q.type === 'sentence') {
    isReady = placedIds.length === q.tokens.length;
  } else {
    isReady = textInputValue.trim().length > 0;
  }

  btn.disabled = !isReady;
  btn.textContent = '檢查答案';
  btn.className = 'pri-btn';
}

function normalizeText(str) {
  return str.trim().toLowerCase().replace(/[?.!,]/g, '').replace(/\s+/g, ' ');
}

function handlePrimaryAction() {
  if (isSolvedCurrent) {
    if (currentIdx < QUESTIONS.length - 1) {
      initQuestion(currentIdx + 1, true);
    } else {
      showSummary();
    }
    return;
  }

  const q = QUESTIONS[currentIdx];
  let isCorrect = false;

  if (q.type === 'spelling' || q.type === 'sentence') {
    const isReady = q.type === 'spelling'
      ? placedIds.every(id => id !== null)
      : placedIds.length === q.tokens.length;
    if (!isReady) return;
    const userTokens = placedIds.map(id => bankTiles.find(t => t.id === id).text);
    isCorrect = userTokens.every((tok, i) => tok === q.tokens[i]);
  } else if (q.type === 'fill') {
    if (!textInputValue.trim()) return;
    isCorrect = normalizeText(textInputValue) === normalizeText(q.blankAnswer);
  } else if (isDictationType(q.type)) {
    if (!textInputValue.trim()) return;
    isCorrect = normalizeText(textInputValue) === normalizeText(q.answerText);
  }

  if (isCorrect) {
    isSolvedCurrent = true;
    typingBuffer = '';
    if (!completed[currentIdx]) {
      completed[currentIdx] = true;
      streak += 1;
      if (streak > maxStreak) maxStreak = streak;
      score += 100 + (streak > 1 ? 20 : 0);
    }
    updateProgress();
    showFeedback(true, `✓ 正確！${q.answerText}`);
    speakPrompt();
    updatePrimaryButton();
    const inp = document.getElementById('inline-text-input');
    if (inp) inp.disabled = true;
    saveCurrentProgress();
  } else {
    streak = 0;
    updateProgress();
    shakeAnswerArea();
    showFeedback(false, '✗ 還不太對喔，請檢查拼字或按「💡 提示」協助。');
    saveCurrentProgress();
  }
}

function shakeAnswerArea() {
  const area = document.getElementById('answer-area');
  area.classList.remove('animate-shake');
  void area.offsetWidth;
  area.classList.add('animate-shake');
}

function showFeedback(ok, msg) {
  const box = document.getElementById('feedback-box');
  const text = document.getElementById('feedback-text');
  box.className = `feedback-box ${ok ? 'ok' : 'err'}`;
  text.textContent = msg;
}

function hideFeedback() {
  document.getElementById('feedback-box').className = 'feedback-box';
}

function speakText(text) {
  if (!text) return;
  const icon = document.getElementById('speak-icon');
  if (!('speechSynthesis' in window)) {
    showFeedback(false, '目前瀏覽器環境不支援語音朗讀功能。');
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'en-US';
  utter.rate = speechRate;

  let chosen = null;
  if (selectedVoiceURI) {
    chosen = availableVoices.find(v => v.voiceURI === selectedVoiceURI);
    if (chosen) {
      utter.voice = chosen;
      utter.lang = chosen.lang;
    }
  }
  if (kidVoiceMode) {
    const isNativeChild = chosen && /ana|child|kid/i.test(chosen.name);
    utter.pitch = isNativeChild ? 1.12 : 1.45;
  } else {
    utter.pitch = 1.0;
  }

  icon.textContent = '🔈';
  utter.onend = () => { icon.textContent = '🔊'; };
  utter.onerror = () => { icon.textContent = '🔊'; };
  window.speechSynthesis.speak(utter);
}

function speakPrompt() {
  const q = QUESTIONS[currentIdx];
  if (q) speakText(q.answerText);
}

function jumpTo(idx) {
  saveCurrentProgress();
  document.getElementById('summary-view').classList.remove('visible');
  document.getElementById('game-view').style.display = 'flex';
  initQuestion(idx, true);
}

function showSummary() {
  document.getElementById('game-view').style.display = 'none';
  document.getElementById('summary-view').classList.add('visible');
  document.getElementById('final-score').textContent = `${score} 分`;
  document.getElementById('final-streak').textContent = `${maxStreak} 題`;
}

function resetCurrentUnitState() {
  if (currentUnitId) {
    delete unitStates[currentUnitId];
    persistAllUnitStates();
  }
  resetAll();
}

function confirmResetUnitState() {
  if (!QUESTIONS.length) return;
  if (!window.confirm('確定要清除目前單元的作答暫存與得分紀錄嗎？')) return;
  resetCurrentUnitState();
}

function resetAll() {
  score = 0;
  streak = 0;
  maxStreak = 0;
  completed = new Array(QUESTIONS.length).fill(false);
  if (currentUnitId && unitStates[currentUnitId]) {
    delete unitStates[currentUnitId];
    persistAllUnitStates();
  }
  document.getElementById('summary-view').classList.remove('visible');
  if (QUESTIONS.length === 0) {
    document.getElementById('game-view').style.display = 'none';
    document.getElementById('empty-view').classList.add('visible');
    document.getElementById('q-counter').textContent = '0 / 0';
    updateProgress();
    return;
  }
  document.getElementById('empty-view').classList.remove('visible');
  document.getElementById('game-view').style.display = 'flex';
  buildTabs();
  initQuestion(0);
}

document.addEventListener('keydown', (e) => {
  if (studioOpen) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeStudio();
    }
    return;
  }

  const activeEl = document.activeElement;
  const tag = activeEl?.tagName;
  if (tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && activeEl.id !== 'inline-text-input')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.getElementById('summary-view').classList.contains('visible')) return;
  if (!QUESTIONS.length) return;

  const q = QUESTIONS[currentIdx];

  if (tag === 'INPUT' && activeEl.id === 'inline-text-input') {
    if (q.type === 'fill' && /^[1-4]$/.test(e.key)) {
      e.preventDefault();
      const idx = parseInt(e.key, 10) - 1;
      if (idx < q.options.length && !isSolvedCurrent) {
        textInputValue = q.options[idx];
        activeEl.value = textInputValue;
        hideFeedback();
        updatePrimaryButton();
        highlightFillOptions();
      }
    }
    return;
  }

  if (e.key === 'Enter') {
    e.preventDefault();
    if (q.type === 'sentence' && typingBuffer) {
      const match = getPrefixMatchTile();
      if (match) selectTile(match.id);
      return;
    }
    handlePrimaryAction();
    return;
  }

  if (e.key === 'Escape') {
    e.preventDefault();
    clearAnswer();
    return;
  }

  if (e.key === 'Backspace') {
    e.preventDefault();
    if (isSolvedCurrent) return;
    if (q.type === 'spelling') {
      for (let i = placedIds.length - 1; i >= 0; i--) {
        if (placedIds[i] !== null) {
          removeFromSlot(i);
          break;
        }
      }
    } else if (q.type === 'sentence') {
      if (typingBuffer.length > 0) {
        typingBuffer = typingBuffer.slice(0, -1);
        renderBoard();
      } else if (placedIds.length > 0) {
        removeFromSentence(placedIds.length - 1);
      }
    }
    return;
  }

  if (q.type === 'spelling') {
    if (/^[a-zA-Z]$/.test(e.key)) {
      e.preventDefault();
      const ch = e.key.toUpperCase();
      const match = bankTiles.find(t => !t.used && t.text === ch);
      if (match) {
        selectTile(match.id);
      } else {
        shakeAnswerArea();
      }
    }
  } else if (q.type === 'sentence') {
    if (/^[1-9]$/.test(e.key)) {
      e.preventDefault();
      const idx = parseInt(e.key, 10) - 1;
      if (idx < bankTiles.length && !bankTiles[idx].used) {
        selectTile(bankTiles[idx].id);
      }
      return;
    }
    if (e.key === ' ' && typingBuffer) {
      e.preventDefault();
      const match = getPrefixMatchTile();
      if (match) selectTile(match.id);
      return;
    }
    if (/^[a-zA-Z.]$/.test(e.key)) {
      e.preventDefault();
      typingBuffer += e.key;
      renderBoard();
    }
  } else if (q.type === 'fill' && /^[1-4]$/.test(e.key)) {
    e.preventDefault();
    const idx = parseInt(e.key, 10) - 1;
    if (idx < q.options.length && !isSolvedCurrent) {
      textInputValue = q.options[idx];
      renderBoard();
      saveCurrentProgress();
    }
  }
});

/* ==================== Unit & Question Bank Studio ==================== */

function shuffleArray(arr) {
  const copy = [...arr];
  for (let attempt = 0; attempt < 8; attempt++) {
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    if (copy.length <= 1 || copy.some((v, idx) => v !== arr[idx])) break;
  }
  return copy;
}

function buildQuestionObject(type, fields, id = 1) {
  if (type === 'spelling') {
    const word = (fields.word || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (!word) throw new Error('請輸入英文單字（僅限 A–Z 字母）');
    const tokens = word.split('');
    return {
      id,
      type: 'spelling',
      badge: '拼字練習',
      subHint: (fields.subHint || '').trim() || `共 ${tokens.length} 個字母`,
      cn: (fields.cn || '').trim() || word,
      answerText: word,
      tokens,
      scrambled: shuffleArray(tokens),
      kbHint: '⌨️ 鍵盤：直接輸入 A–Z 填入 · Backspace 退回 · Enter 檢查/下一題'
    };
  }

  if (type === 'sentence') {
    const tokens = (fields.sentence || '').trim().split(/\s+/).filter(Boolean);
    if (tokens.length < 2) throw new Error('句子重組請至少輸入兩個英文單字');
    return {
      id,
      type: 'sentence',
      badge: '句子重組',
      subHint: (fields.subHint || '').trim() || '點擊字卡或用鍵盤選取單字',
      cn: (fields.cn || '').trim() || tokens.join(' '),
      answerText: tokens.join(' '),
      tokens,
      scrambled: shuffleArray(tokens),
      kbHint: `⌨️ 鍵盤：按數字 1–${Math.min(tokens.length, 9)} 或打字配對單字 · Backspace 退回 · Enter 檢查`
    };
  }

  if (type === 'fill') {
    const prefix = (fields.prefix || '').trim();
    const blankAnswer = (fields.blankAnswer || '').trim();
    const suffix = (fields.suffix || '').trim();
    if (!blankAnswer) throw new Error('請輸入「空格正解」');
    const distractors = (fields.distractors || '')
      .split(/[,，]/)
      .map(s => s.trim())
      .filter(s => s && s.toLowerCase() !== blankAnswer.toLowerCase());
    const options = shuffleArray(Array.from(new Set([blankAnswer, ...distractors])).slice(0, 4));
    const answerText = [prefix, blankAnswer, suffix].filter(Boolean).join(' ');
    return {
      id,
      type: 'fill',
      badge: '句子填空',
      subHint: '直接輸入單字或點擊下方字卡填入空格',
      cn: (fields.cn || '').trim() || answerText,
      answerText,
      prefix,
      suffix,
      blankAnswer,
      options,
      kbHint: `⌨️ 鍵盤：直接輸入英文單字或按 1–${options.length} 選字卡 · Enter 檢查/下一題`
    };
  }

  if (type === 'dictation') {
    const answerText = (fields.dictationText || '').trim();
    if (!answerText) throw new Error('請輸入完整英文句子');
    const rawCn = (fields.cn || '').trim();
    const cn = rawCn
      ? (rawCn.startsWith('🎧') ? rawCn : `🎧 聽音輸入完整英文（提示：${rawCn}）`)
      : '🎧 聽音輸入完整英文句子';
    return {
      id,
      type: 'dictation',
      badge: '句子聽寫',
      subHint: (fields.subHint || '').trim() || '點擊「播放題目」聆聽句子並用鍵盤輸入',
      cn,
      answerText,
      kbHint: '⌨️ 鍵盤：輸入完整英文句子（大小寫與標點皆可）· Enter 檢查'
    };
  }

  if (type === 'dictation_word') {
    const answerText = (fields.word || '').trim();
    if (!answerText) throw new Error('請輸入英文單字');
    const rawCn = (fields.cn || '').trim();
    const cn = rawCn
      ? (rawCn.startsWith('🎧') ? rawCn : `🎧 聽音拼出英文單字（提示：${rawCn}）`)
      : '🎧 聽音拼出英文單字';
    return {
      id,
      type: 'dictation_word',
      badge: '單字聽寫',
      subHint: (fields.subHint || '').trim() || '點擊「播放題目」聆聽單字並用鍵盤拼出',
      cn,
      answerText,
      kbHint: '⌨️ 鍵盤：聽音輸入英文單字（大小寫皆可）· Enter 檢查'
    };
  }

  throw new Error(`不支援的題型：${type}`);
}

function getCurrentUnit() {
  return UNITS.find(u => u.id === currentUnitId) || UNITS[0] || null;
}

function renderUnitSelectors() {
  const selectors = [
    document.getElementById('unit-select'),
    document.getElementById('studio-unit-select')
  ].filter(Boolean);

  selectors.forEach(sel => {
    sel.innerHTML = '';
    UNITS.forEach(u => {
      const opt = document.createElement('option');
      opt.value = u.id;
      const countText = typeof u.count === 'number' ? ` (${u.count} 題)` : '';
      opt.textContent = `${u.title}${countText}`;
      sel.appendChild(opt);
    });
    if (currentUnitId) sel.value = currentUnitId;
  });

  const unit = getCurrentUnit();
  const badge = document.getElementById('studio-file-badge');
  if (badge && unit) badge.textContent = `data/${unit.file}`;
}

async function fetchUnitsList() {
  try {
    const res = await fetch('/api/units', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) return data;
    }
  } catch (_) {}

  try {
    const res = await fetch('data/units.json', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) return data;
    }
  } catch (_) {}

  return [{ id: 'unit-1', title: '單元一：預設題庫', file: 'questions.json' }];
}

async function loadUnit(unitId) {
  if (currentUnitId && QUESTIONS.length > 0 && currentUnitId !== unitId) {
    saveCurrentProgress();
  }

  const unit = UNITS.find(u => u.id === unitId) || UNITS[0];
  if (!unit) {
    QUESTIONS = FALLBACK_QUESTIONS;
    resetAll();
    return;
  }

  currentUnitId = unit.id;
  localStorage.setItem('elg_last_unit', currentUnitId);
  renderUnitSelectors();

  try {
    const res = await fetch(`data/${unit.file}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to load unit JSON');
    const data = await res.json();
    QUESTIONS = Array.isArray(data) ? data : [];
  } catch (_) {
    QUESTIONS = unit.id === 'unit-1' ? FALLBACK_QUESTIONS : [];
  }

  unit.count = QUESTIONS.length;
  renderUnitSelectors();

  const saved = unitStates[currentUnitId];
  if (saved && QUESTIONS.length > 0) {
    score = Number(saved.score) || 0;
    streak = Number(saved.streak) || 0;
    maxStreak = Number(saved.maxStreak) || 0;
    completed = QUESTIONS.map((_, i) => Boolean(saved.completed?.[i]));
    const targetIdx = Math.min(Math.max(Number(saved.currentIdx) || 0, 0), QUESTIONS.length - 1);
    document.getElementById('summary-view').classList.remove('visible');
    document.getElementById('empty-view').classList.remove('visible');
    document.getElementById('game-view').style.display = 'flex';
    buildTabs();
    initQuestion(targetIdx);
  } else {
    resetAll();
  }

  if (studioOpen) renderStudioList();
}

function onUnitChange(unitId) {
  loadUnit(unitId);
}

function onStudioUnitChange(unitId) {
  cancelEditQuestion();
  loadUnit(unitId);
}

function setStudioStatus(msg, isError = false) {
  const el = document.getElementById('studio-status-msg');
  if (!el) return;
  el.textContent = msg;
  el.className = `studio-status-msg${isError ? ' error' : ''}`;
  if (msg) {
    clearTimeout(el._timer);
    el._timer = setTimeout(() => { el.textContent = ''; }, 3500);
  }
}

async function persistUnitQuestions(nextQuestions, newTitle = null) {
  const unit = getCurrentUnit();
  if (!unit) return false;
  const normalized = nextQuestions.map((q, idx) => ({ ...q, id: idx + 1 }));
  const payload = { questions: normalized };
  if (newTitle !== null) payload.title = newTitle;

  try {
    const res = await fetch(`/api/units/${unit.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '寫入失敗');

    unit.count = normalized.length;
    if (newTitle !== null) unit.title = newTitle;
    const questionsChanged = nextQuestions !== QUESTIONS;
    QUESTIONS = normalized;
    renderUnitSelectors();
    if (questionsChanged) {
      resetCurrentUnitState();
    }
    renderStudioList();
    setStudioStatus(`✓ 已寫入 data/${unit.file}`);
    return true;
  } catch (err) {
    setStudioStatus(`✗ ${err.message}`, true);
    return false;
  }
}

function openStudio() {
  studioOpen = true;
  document.getElementById('studio-modal').classList.add('open');
  document.getElementById('studio-modal').setAttribute('aria-hidden', 'false');
  renderUnitSelectors();
  renderStudioTypeFields();
  updateBatchPlaceholder();
  renderStudioList();
}

function closeStudio() {
  studioOpen = false;
  cancelEditQuestion();
  document.getElementById('studio-modal').classList.remove('open');
  document.getElementById('studio-modal').setAttribute('aria-hidden', 'true');
}

function switchStudioTab(mode) {
  const isSingle = mode === 'single';
  document.getElementById('tab-studio-single').classList.toggle('active', isSingle);
  document.getElementById('tab-studio-batch').classList.toggle('active', !isSingle);
  document.getElementById('studio-form').style.display = isSingle ? 'flex' : 'none';
  document.getElementById('studio-batch').style.display = isSingle ? 'none' : 'flex';
}

function renderStudioTypeFields(prefill = null) {
  const type = document.getElementById('q-type').value;
  const container = document.getElementById('studio-dynamic-fields');

  if (type === 'spelling') {
    container.innerHTML = `
      <div class="form-row">
        <label class="form-field">
          <span>英文單字 *</span>
          <input id="f-word" type="text" placeholder="例如：EXPLORE" value="${escapeAttr(prefill?.answerText || '')}" required />
        </label>
        <label class="form-field">
          <span>中文提示 *</span>
          <input id="f-cn" type="text" placeholder="例如：探索；探險" value="${escapeAttr(prefill?.cn || '')}" required />
        </label>
      </div>
      <label class="form-field">
        <span>詞性／音標（選填）</span>
        <input id="f-subhint" type="text" placeholder="例如：動詞 · /ɪkˈsplɔːr/" value="${escapeAttr(prefill?.subHint || '')}" />
      </label>
    `;
  } else if (type === 'sentence') {
    container.innerHTML = `
      <label class="form-field">
        <span>完整英文句子 *</span>
        <input id="f-sentence" type="text" placeholder="例如：Small steps every day lead to big changes." value="${escapeAttr(prefill?.answerText || '')}" required />
      </label>
      <div class="form-row">
        <label class="form-field">
          <span>中文翻譯 *</span>
          <input id="f-cn" type="text" placeholder="例如：每天一小步，終會帶來巨大的改變。" value="${escapeAttr(prefill?.cn || '')}" required />
        </label>
        <label class="form-field">
          <span>補充提示（選填）</span>
          <input id="f-subhint" type="text" placeholder="預設：點擊字卡或用鍵盤選取單字" value="${escapeAttr(prefill?.subHint || '')}" />
        </label>
      </div>
    `;
  } else if (type === 'fill') {
    const distractors = prefill?.options
      ? prefill.options.filter(o => o !== prefill.blankAnswer).join(', ')
      : '';
    container.innerHTML = `
      <div class="form-row">
        <label class="form-field">
          <span>句子前段</span>
          <input id="f-prefix" type="text" placeholder="例如：How" value="${escapeAttr(prefill?.prefix || '')}" />
        </label>
        <label class="form-field">
          <span>空格正解 *</span>
          <input id="f-blank" type="text" placeholder="例如：old" value="${escapeAttr(prefill?.blankAnswer || '')}" required />
        </label>
        <label class="form-field">
          <span>句子後段</span>
          <input id="f-suffix" type="text" placeholder="例如：are you?" value="${escapeAttr(prefill?.suffix || '')}" />
        </label>
      </div>
      <div class="form-row">
        <label class="form-field">
          <span>干擾選項（逗號分隔）</span>
          <input id="f-distractors" type="text" placeholder="例如：tall, many, much" value="${escapeAttr(distractors)}" />
        </label>
        <label class="form-field">
          <span>中文翻譯 *</span>
          <input id="f-cn" type="text" placeholder="例如：你幾歲？" value="${escapeAttr(prefill?.cn || '')}" required />
        </label>
      </div>
    `;
  } else if (type === 'dictation') {
    const cleanCn = prefill?.cn
      ? prefill.cn.replace(/^🎧 聽音輸入完整英文（提示：|）$/g, '')
      : '';
    container.innerHTML = `
      <label class="form-field">
        <span>完整英文句子 *</span>
        <input id="f-dictation" type="text" placeholder="例如：How old are you?" value="${escapeAttr(prefill?.answerText || '')}" required />
      </label>
      <div class="form-row">
        <label class="form-field">
          <span>中文提示（選填）</span>
          <input id="f-cn" type="text" placeholder="例如：你幾歲？" value="${escapeAttr(cleanCn)}" />
        </label>
        <label class="form-field">
          <span>補充提示（選填）</span>
          <input id="f-subhint" type="text" placeholder="預設：點擊「播放題目」聆聽句子並用鍵盤輸入" value="${escapeAttr(prefill?.subHint || '')}" />
        </label>
      </div>
    `;
  } else if (type === 'dictation_word') {
    const cleanCn = prefill?.cn
      ? prefill.cn.replace(/^🎧 聽音拼出英文單字（提示：|）$/g, '')
      : '';
    container.innerHTML = `
      <div class="form-row">
        <label class="form-field">
          <span>英文單字 *</span>
          <input id="f-dictation-word" type="text" placeholder="例如：morning" value="${escapeAttr(prefill?.answerText || '')}" required />
        </label>
        <label class="form-field">
          <span>中文提示（選填）</span>
          <input id="f-cn" type="text" placeholder="例如：早晨；早上" value="${escapeAttr(cleanCn)}" />
        </label>
      </div>
      <label class="form-field">
        <span>補充提示（選填）</span>
        <input id="f-subhint" type="text" placeholder="例如：名詞 · /ˈmɔːrnɪŋ/" value="${escapeAttr(prefill?.subHint || '')}" />
      </label>
    `;
  }
}

function escapeAttr(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function readStudioFormFields() {
  const type = document.getElementById('q-type').value;
  if (type === 'spelling') {
    return {
      word: document.getElementById('f-word')?.value,
      cn: document.getElementById('f-cn')?.value,
      subHint: document.getElementById('f-subhint')?.value
    };
  }
  if (type === 'sentence') {
    return {
      sentence: document.getElementById('f-sentence')?.value,
      cn: document.getElementById('f-cn')?.value,
      subHint: document.getElementById('f-subhint')?.value
    };
  }
  if (type === 'fill') {
    return {
      prefix: document.getElementById('f-prefix')?.value,
      blankAnswer: document.getElementById('f-blank')?.value,
      suffix: document.getElementById('f-suffix')?.value,
      distractors: document.getElementById('f-distractors')?.value,
      cn: document.getElementById('f-cn')?.value
    };
  }
  if (type === 'dictation_word') {
    return {
      word: document.getElementById('f-dictation-word')?.value,
      cn: document.getElementById('f-cn')?.value,
      subHint: document.getElementById('f-subhint')?.value
    };
  }
  return {
    dictationText: document.getElementById('f-dictation')?.value,
    cn: document.getElementById('f-cn')?.value,
    subHint: document.getElementById('f-subhint')?.value
  };
}

function previewStudioSpeech() {
  const type = document.getElementById('q-type').value;
  const f = readStudioFormFields();
  let text = '';
  if (type === 'spelling' || type === 'dictation_word') text = (f.word || '').trim();
  else if (type === 'sentence') text = (f.sentence || '').trim();
  else if (type === 'fill') text = [f.prefix, f.blankAnswer, f.suffix].map(s => (s || '').trim()).filter(Boolean).join(' ');
  else text = (f.dictationText || '').trim();
  if (text) speakText(text);
}

async function submitStudioQuestion(e) {
  e.preventDefault();
  const type = document.getElementById('q-type').value;
  try {
    const newQ = buildQuestionObject(type, readStudioFormFields());
    const next = [...QUESTIONS];
    if (editingQuestionIdx !== null) {
      next[editingQuestionIdx] = newQ;
    } else {
      next.push(newQ);
    }
    const ok = await persistUnitQuestions(next);
    if (ok) cancelEditQuestion();
  } catch (err) {
    setStudioStatus(`✗ ${err.message}`, true);
  }
}

function editStudioQuestion(idx) {
  const q = QUESTIONS[idx];
  if (!q) return;
  editingQuestionIdx = idx;
  switchStudioTab('single');
  document.getElementById('q-type').value = q.type;
  renderStudioTypeFields(q);
  document.getElementById('btn-save-question').textContent = '💾 儲存修改並寫入 JSON';
  document.getElementById('btn-cancel-edit').style.display = 'inline-block';
}

function cancelEditQuestion() {
  editingQuestionIdx = null;
  const saveBtn = document.getElementById('btn-save-question');
  const cancelBtn = document.getElementById('btn-cancel-edit');
  if (saveBtn) saveBtn.textContent = '＋ 新增並寫入 JSON';
  if (cancelBtn) cancelBtn.style.display = 'none';
  renderStudioTypeFields();
}

async function deleteStudioQuestion(idx) {
  const next = QUESTIONS.filter((_, i) => i !== idx);
  if (editingQuestionIdx === idx) cancelEditQuestion();
  await persistUnitQuestions(next);
}

async function moveStudioQuestion(idx, delta) {
  const target = idx + delta;
  if (target < 0 || target >= QUESTIONS.length) return;
  const next = [...QUESTIONS];
  [next[idx], next[target]] = [next[target], next[idx]];
  await persistUnitQuestions(next);
}

function renderStudioList() {
  const list = document.getElementById('studio-q-list');
  const countEl = document.getElementById('studio-q-count');
  if (!list) return;
  countEl.textContent = QUESTIONS.length;
  list.innerHTML = '';

  if (QUESTIONS.length === 0) {
    list.innerHTML = '<div style="font-size:12px; color:var(--text-muted); padding:8px;">此單元尚無題目，請使用上方表單新增。</div>';
    return;
  }

  QUESTIONS.forEach((q, idx) => {
    const item = document.createElement('div');
    item.className = 'studio-q-item';

    const info = document.createElement('div');
    info.className = 'studio-q-info';
    info.innerHTML = `
      <div class="studio-q-top">
        <span class="mode-badge" style="font-size:11px; padding:1px 6px;">${idx + 1}. ${escapeAttr(q.badge || q.type)}</span>
        <span class="studio-q-en">${escapeAttr(q.answerText)}</span>
      </div>
      <div class="studio-q-cn">${escapeAttr(q.cn)}</div>
    `;

    const actions = document.createElement('div');
    actions.className = 'studio-q-actions';

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'mini-btn';
    upBtn.textContent = '↑';
    upBtn.disabled = idx === 0;
    upBtn.onclick = () => moveStudioQuestion(idx, -1);

    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'mini-btn';
    downBtn.textContent = '↓';
    downBtn.disabled = idx === QUESTIONS.length - 1;
    downBtn.onclick = () => moveStudioQuestion(idx, 1);

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'mini-btn';
    editBtn.textContent = '編輯';
    editBtn.onclick = () => editStudioQuestion(idx);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'mini-btn danger';
    delBtn.textContent = '刪除';
    delBtn.onclick = () => deleteStudioQuestion(idx);

    actions.append(upBtn, downBtn, editBtn, delBtn);
    item.append(info, actions);
    list.appendChild(item);
  });
}

function updateBatchPlaceholder() {
  const type = document.getElementById('batch-type').value;
  const ta = document.getElementById('batch-textarea');
  const samples = {
    spelling: 'APPLE | 蘋果 | 名詞 · /ˈæpəl/\nBANANA | 香蕉 | 名詞 · /bəˈnænə/',
    sentence: 'I like to read books. | 我喜歡看書。\nShe plays the piano well. | 她鋼琴彈得很好。',
    fill: 'How | old | are you? | tall, many, much | 你幾歲？\nNice to | meet | you. | see, look, hear | 很高興認識你。',
    dictation: 'Good morning, everyone. | 大家早安。\nSee you tomorrow! | 明天見！',
    dictation_word: 'morning | 早晨；早上 | 名詞 · /ˈmɔːrnɪŋ/\nschool | 學校 | 名詞 · /skuːl/'
  };
  ta.placeholder = samples[type] || '';
}

async function submitBatchQuestions() {
  const type = document.getElementById('batch-type').value;
  const raw = document.getElementById('batch-textarea').value.trim();
  if (!raw) return;

  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const created = [];
  try {
    for (const line of lines) {
      const cols = line.split('|').map(c => c.trim());
      if (type === 'spelling') {
        created.push(buildQuestionObject('spelling', { word: cols[0], cn: cols[1], subHint: cols[2] }));
      } else if (type === 'sentence') {
        created.push(buildQuestionObject('sentence', { sentence: cols[0], cn: cols[1], subHint: cols[2] }));
      } else if (type === 'fill') {
        created.push(buildQuestionObject('fill', {
          prefix: cols[0], blankAnswer: cols[1], suffix: cols[2], distractors: cols[3], cn: cols[4]
        }));
      } else if (type === 'dictation') {
        created.push(buildQuestionObject('dictation', { dictationText: cols[0], cn: cols[1], subHint: cols[2] }));
      } else if (type === 'dictation_word') {
        created.push(buildQuestionObject('dictation_word', { word: cols[0], cn: cols[1], subHint: cols[2] }));
      }
    }
    const ok = await persistUnitQuestions([...QUESTIONS, ...created]);
    if (ok) {
      document.getElementById('batch-textarea').value = '';
      setStudioStatus(`✓ 已批次新增 ${created.length} 題並寫入 JSON`);
    }
  } catch (err) {
    setStudioStatus(`✗ ${err.message}`, true);
  }
}

async function promptNewUnit() {
  const title = window.prompt('請輸入新單元名稱（例如：單元三：第三課 動物與自然）：');
  if (!title || !title.trim()) return;
  try {
    const res = await fetch('/api/units', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: title.trim(), questions: [] })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '建立單元失敗');
    UNITS.push(data);
    cancelEditQuestion();
    await loadUnit(data.id);
    setStudioStatus(`✓ 已建立 data/${data.file}`);
  } catch (err) {
    setStudioStatus(`✗ ${err.message}`, true);
  }
}

async function promptRenameUnit() {
  const unit = getCurrentUnit();
  if (!unit) return;
  const title = window.prompt('請輸入新的單元名稱：', unit.title);
  if (!title || !title.trim() || title.trim() === unit.title) return;
  await persistUnitQuestions(QUESTIONS, title.trim());
}

async function deleteCurrentUnit() {
  const unit = getCurrentUnit();
  if (!unit) return;
  if (UNITS.length <= 1) {
    setStudioStatus('✗ 至少需要保留一個單元', true);
    return;
  }
  if (!window.confirm(`確定要刪除「${unit.title}」（data/${unit.file}）嗎？此動作無法復原。`)) return;
  try {
    const res = await fetch(`/api/units/${unit.id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '刪除失敗');
    UNITS = UNITS.filter(u => u.id !== unit.id);
    cancelEditQuestion();
    await loadUnit(UNITS[0].id);
    setStudioStatus('✓ 已刪除單元');
  } catch (err) {
    setStudioStatus(`✗ ${err.message}`, true);
  }
}

function exportUnitJson() {
  const unit = getCurrentUnit();
  if (!unit) return;
  const blob = new Blob([JSON.stringify(QUESTIONS, null, 2) + '\n'], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = unit.file || `${unit.id}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function importUnitJson(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!Array.isArray(parsed)) throw new Error('JSON 必須是題目陣列格式');
      await persistUnitQuestions(parsed);
    } catch (err) {
      setStudioStatus(`✗ 匯入失敗：${err.message}`, true);
    }
  };
  reader.readAsText(file, 'utf-8');
}

async function bootstrap() {
  UNITS = await fetchUnitsList();
  const savedUnit = localStorage.getItem('elg_last_unit');
  const initialId = UNITS.some(u => u.id === savedUnit) ? savedUnit : UNITS[0]?.id;
  await loadUnit(initialId);
}

bootstrap();
