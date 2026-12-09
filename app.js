(function () {
  const DATA = window.SUDAH_DATA;
  if (!DATA) return;

  function safeGetStorage(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      return val === null ? fallback : val;
    } catch (_) {
      return fallback;
    }
  }

  function safeSetStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (_) {}
  }

  function safeGetJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && typeof parsed === 'object' ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function safeSetJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Mod aplikasi: 'arab' (lalai — ABM Bahasa Arab) atau 'usrah' (Modul Usrah & Tarbiah BM)
  let appMode = safeGetStorage('sd_app_mode', 'arab') === 'usrah' ? 'usrah' : 'arab';
  let showArab = safeGetStorage('sd_show_arab', 'true') !== 'false';
  const savedLangMode = safeGetStorage('sd_lang_mode', '');
  let langMode = ['bilingual', 'melayu', 'arab'].includes(savedLangMode)
    ? savedLangMode
    : ((appMode === 'usrah' && !showArab) ? 'melayu' : 'bilingual');
  let showTasykil = true;
  let slideMode = false;
  let slideIndex = 0;
  let arScale = Math.min(1.7, Math.max(0.8, parseFloat(safeGetStorage('sd_ar_scale', '1.0')) || 1.0));
  let msScale = Math.min(1.65, Math.max(0.8, parseFloat(safeGetStorage('sd_ms_scale', '1.0')) || 1.0));
  const savedBookmarks = safeGetJson('sd_bookmarks', []);
  let bookmarks = Array.isArray(savedBookmarks) ? savedBookmarks : [];
  let quizAnswersArab = safeGetJson('sd_quiz_arab', {});
  let quizAnswersUsrah = safeGetJson('sd_quiz_usrah', {});
  let translationDrafts = safeGetJson('sd_draft_trans', {});
  let refleksiDrafts = safeGetJson('sd_draft_refleksi', {});
  let revealedTrans = {};
  let revealedRefleksi = {};
  let openPanels = {}; // key: "mcq-num" | "trans-num" | "ref-num"
  let activeTab = 'baits';
  let currentFiltered = DATA.baits;

  // Status audio & podcast bersama
  let userNasyidVol = Math.min(1, Math.max(0, parseFloat(safeGetStorage('sd_nasyid_vol', '0.65')) || 0.65));
  let nasyidMode = 'idle'; // 'idle' | 'muhasabah' | 'podcast-bg'
  let openPodcasts = {};
  let activePodcastFasal = null;
  let activePodcastTurn = -1;
  let podcastPlaying = false;
  let activeBaitSpeech = null; // { num, kind } | null
  let selectedVoiceHafiz = safeGetStorage('pod_male_hafiz_v9', '');
  let selectedVoiceIrfan = safeGetStorage('pod_male_irfan_v9', '');

  function stripHarakat(text) {
    return String(text || '').replace(/[\u064B-\u065F\u0670]/g, '');
  }

  function normalizeSearchText(text) {
    return stripHarakat(text)
      .replace(/\u0640/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[āĀ]/g, 'a')
      .replace(/[īĪ]/g, 'i')
      .replace(/[ūŪ]/g, 'u')
      .replace(/[ṣṢ]/g, 's')
      .replace(/[ḍḌ]/g, 'd')
      .replace(/[ṭṬ]/g, 't')
      .replace(/[ẓẒ]/g, 'z')
      .replace(/[ḥḤ]/g, 'h')
      .replace(/[‘’'ʻ`]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  const baitSearchIndex = {};
  DATA.baits.forEach(b => {
    baitSearchIndex[b.num] = normalizeSearchText(
      `bait ${b.num} fasal ${b.fasal} ${b.sadr_ms} ${b.ajuz_ms} ${b.syarah_ms} ${b.tadabbur_ms} ${b.sadr_ar} ${b.ajuz_ar} ${b.syarah_ar}`
    );
  });

  function fmtAr(text) {
    return showTasykil ? text : stripHarakat(text);
  }

  function getActiveMcqList(b) {
    return appMode === 'usrah' ? (b.mcq_usrah || b.mcq_arab || []) : (b.mcq_arab || b.mcq_usrah || []);
  }

  function getActiveQuizStore() {
    return appMode === 'usrah' ? quizAnswersUsrah : quizAnswersArab;
  }

  function saveActiveQuizStore() {
    if (appMode === 'usrah') {
      safeSetJson('sd_quiz_usrah', quizAnswersUsrah);
    } else {
      safeSetJson('sd_quiz_arab', quizAnswersArab);
    }
  }

  function applyScale() {
    document.documentElement.style.setProperty('--ar-scale', arScale.toFixed(2));
    document.documentElement.style.setProperty('--ms-scale', msScale.toFixed(2));
    safeSetStorage('sd_ar_scale', arScale.toFixed(2));
    safeSetStorage('sd_ms_scale', msScale.toFixed(2));
  }

  const btnAppMode = document.getElementById('btnAppMode');
  const btnShowArab = document.getElementById('btnShowArab');
  const btnTasykil = document.getElementById('btnTasykil');
  const btnSlide = document.getElementById('btnSlideMode');
  const btnTheme = document.getElementById('btnTheme');

  function applyAppModeUi() {
    const isUsrah = appMode === 'usrah';
    if (btnAppMode) {
      btnAppMode.textContent = isUsrah ? 'Mod: Usrah / BM ⇄' : 'Mod: ABM Arab ⇄';
      btnAppMode.classList.toggle('usrah-mode', isUsrah);
      btnAppMode.setAttribute('aria-pressed', String(isUsrah));
    }
    document.querySelectorAll('.lang-mode-btn').forEach(btn => {
      const act = btn.dataset.lang === langMode;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-pressed', String(act));
    });
    document.body.classList.toggle('hide-arab', langMode === 'melayu');
    document.body.classList.toggle('hide-melayu', langMode === 'arab');

    const brandSub = document.getElementById('brandSub');
    if (brandSub) {
      brandSub.textContent = isUsrah
        ? 'Mod Usrah & Tarbiah BM • Fiqh Dakwah Syeikh al-Rāsyid (318 Kuiz Usrah + Refleksi)'
        : 'Mod ABM Bahasa Arab • Syair Bertasykil Penuh (318 Kuiz Arab + Latihan Terjemah)';
    }

    const heroTip = document.getElementById('heroModeTip');
    if (heroTip) {
      heroTip.innerHTML = isUsrah
        ? '<strong>Mod Aktif — Usrah &amp; Tarbiah (BM):</strong> Paparan mengutamakan terjemahan Melayu, audio bacaan BM, <strong>Kuiz Fiqh Dakwah</strong>, dan <strong>Latihan Refleksi</strong>. Gunakan butang <strong>Selari M/A · Melayu · Arab</strong> di bar atas untuk menukar fokus paparan teks pada bila-bila masa.'
        : '<strong>Mod Aktif — ABM Bahasa Arab:</strong> Gunakan <strong>Paparan: SLAID</strong> untuk bentangkan satu bait di kelas, tukar <strong>Tasykil: HIDUP / UJI BACAAN</strong>, dan pilih <strong>Selari M/A · Melayu · Arab</strong> di bar atas untuk fokus teks Arab, Melayu, atau kedua-duanya.';
    }
  }

  window.setLangMode = function (mode) {
    if (!['bilingual', 'melayu', 'arab'].includes(mode)) return;
    langMode = mode;
    safeSetStorage('sd_lang_mode', mode);
    applyAppModeUi();
  };

  if (btnAppMode) {
    btnAppMode.addEventListener('click', () => {
      appMode = appMode === 'arab' ? 'usrah' : 'arab';
      safeSetStorage('sd_app_mode', appMode);
      applyAppModeUi();
      renderAll();
    });
  }

  if (safeGetStorage('sd_theme', 'light') === 'dark') {
    document.body.classList.add('dark');
    if (btnTheme) btnTheme.setAttribute('aria-pressed', 'true');
  }

  btnTheme.addEventListener('click', () => {
    const isDark = document.body.classList.toggle('dark');
    btnTheme.setAttribute('aria-pressed', String(isDark));
    safeSetStorage('sd_theme', isDark ? 'dark' : 'light');
  });

  document.getElementById('btnFontPlus').addEventListener('click', () => {
    if (arScale < 1.7) {
      arScale = +(arScale + 0.1).toFixed(2);
      msScale = +(msScale + 0.08).toFixed(2);
      applyScale();
    }
  });

  document.getElementById('btnFontMinus').addEventListener('click', () => {
    if (arScale > 0.8) {
      arScale = +(arScale - 0.1).toFixed(2);
      msScale = +(msScale - 0.08).toFixed(2);
      applyScale();
    }
  });

  btnTasykil.addEventListener('click', () => {
    showTasykil = !showTasykil;
    btnTasykil.classList.toggle('active', showTasykil);
    btnTasykil.setAttribute('aria-pressed', String(showTasykil));
    btnTasykil.textContent = showTasykil ? 'Tasykil: HIDUP' : 'Tasykil: UJI BACAAN';
    renderAll();
  });

  btnSlide.addEventListener('click', () => {
    slideMode = !slideMode;
    slideIndex = 0;
    btnSlide.classList.toggle('active', slideMode);
    btnSlide.setAttribute('aria-pressed', String(slideMode));
    btnSlide.textContent = slideMode ? 'Paparan: SLAID' : 'Paparan: SENARAI';
    renderBaits();
  });

  document.getElementById('btnPrint').addEventListener('click', () => window.print());

  // --- Pemilih & Bacaan Suara Arab Fusha + Bacaan Suara Melayu Malaysia ---
  let selectedArabicVoiceName = safeGetStorage('abm_ar_voice_v5', '');

  function getVoiceScore(v) {
    const name = (v.name || '').toLowerCase();
    const lang = (v.lang || '').toLowerCase().replace('_', '-');
    const isOnline = /online|natural/.test(name);
    if (/hamed/.test(name) && isOnline) return 1;
    if (/zariyah|salma|shakir|bassel|hamdan|omar|layla/.test(name) && isOnline) return 2;
    if (isOnline) return 3;
    if (/maged|tarik|laila/.test(name)) return 4;
    if (/google/.test(name)) return 5;
    if (/hamed/.test(name)) return 6;
    if (/naayf|zariyah|salma|shakir/.test(name)) return 7;
    if (lang === 'ar-sa') return 8;
    return 9;
  }

  function getPureArabicVoices() {
    if (!('speechSynthesis' in window)) return [];
    const all = window.speechSynthesis.getVoices();
    return all
      .filter(v => {
        const lang = (v.lang || '').toLowerCase().replace('_', '-');
        const name = (v.name || '').toLowerCase();
        return lang.startsWith('ar') || name.includes('arabic') || name.includes('hamed') || name.includes('zariyah') || name.includes('shakir') || name.includes('naayf') || name.includes('tariq') || name.includes('salma');
      })
      .sort((a, b) => getVoiceScore(a) - getVoiceScore(b));
  }

  function pickBestArabicVoice() {
    const arVoices = getPureArabicVoices();
    if (arVoices.length === 0) return null;
    if (selectedArabicVoiceName) {
      const custom = arVoices.find(v => v.name === selectedArabicVoiceName);
      if (custom) return custom;
    }
    return arVoices[0];
  }

  function isBasmalahText(text) {
    const plain = stripHarakat(String(text || '')).replace(/[^\u0621-\u064A\s]/g, '').trim();
    return plain === 'بسم الله الرحمن الرحيم' || plain === 'بسم الله الرحمان الرحيم';
  }

  function cleanTtsArabic(raw, isOnlineNeural = false) {
    let s = String(raw || '')
      .replace(/[\u0640\u06D6-\u06ED\u06DD﴿﴾۝«»*•\[\]()]/g, ' ')
      .replace(/\u0671/g, '\u0627')
      .replace(/إِلَ?\u0670ه/g, 'إِلَاه')
      .replace(/\u0649\u0670/g, '\u0649')
      .replace(/([\u064B-\u0650])\u0651/g, '\u0651$1')
      .replace(/\u0627\u0644\u0631\u0651\u064E\u062D\u0652\u0645\u064E?\u0670\u0646([\u064E\u064F\u0650]?)/g, isOnlineNeural ? 'الرَّحْمَن$1' : 'الرَّحْمَان$1')
      .replace(/\u064E?\u0670/g, '\u064E')
      .replace(/\u0627\u064B/g, '\u064B\u0627')
      .replace(/\.{2,}|—|–/g, '، ')
      .replace(/([،؛:؟!.])([^\s])/g, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim();

    if (isBasmalahText(s)) {
      s = isOnlineNeural
        ? 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمْ.'
        : 'بِسْمِ اللَّهِ الرَّحْمَانِ الرَّحِيمْ.';
    }

    if (!isOnlineNeural) {
      s = s
        .replace(/\u0629\u064B(?=\s+[\u0621-\u064A])/g, '\u062A\u064B\u0627')
        .replace(/\u0629([\u064E\u064F\u0650\u064C\u064D])(?=\s+[\u0621-\u064A])/g, '\u062A$1');
    }
    return s;
  }

  function renderArabicVoiceBar() {
    const arBar = document.getElementById('arVoiceBar');
    if (!arBar) return;
    const arVoices = getPureArabicVoices();
    const chosenAr = pickBestArabicVoice();
    if (arVoices.length > 0) {
      const opts = arVoices.map(v => {
        const clean = v.name.replace(/Microsoft |Online \(Natural\) - /g, '');
        const sel = chosenAr && v.name === chosenAr.name ? 'selected' : '';
        return `<option value="${escapeHtml(v.name)}" ${sel}>${escapeHtml(clean)} (${escapeHtml(v.lang)})</option>`;
      }).join('');
      arBar.innerHTML = `<span style="font-weight:700;color:var(--primary);">🎙️ Suara Syair Arab Fusha Aktif:</span> <select aria-label="Pilih suara bacaan Arab" onchange="setArabicVoice(this.value)">${opts}</select>`;
    } else {
      arBar.innerHTML = `<span style="color:var(--accent);font-weight:600;">ℹ️ Tip Audio Arab: Buka di Microsoft Edge atau pasang pek bahasa <em>Arabic (Saudi Arabia)</em> di Windows untuk suara <strong>Microsoft Hamed / Zariyah</strong>.</span>`;
    }
  }

  function updateBaitAudioButtons() {
    document.querySelectorAll('.audio-btn[data-bait]').forEach(btn => {
      const isPlaying = !!(
        activeBaitSpeech &&
        String(activeBaitSpeech.num) === btn.dataset.bait &&
        String(activeBaitSpeech.kind) === btn.dataset.kind
      );
      btn.classList.toggle('playing', isPlaying);
    });
  }

  window.setArabicVoice = function (voiceName) {
    selectedArabicVoiceName = voiceName;
    safeSetStorage('abm_ar_voice_v5', voiceName);
    renderArabicVoiceBar();
  };

  let ttsSessionId = 0;
  let currentArabicUtterance = null;

  window.speakBait = function (num, rate) {
    const b = DATA.baits.find(x => x.num === num);
    if (!b) return;
    if (!('speechSynthesis' in window)) {
      alert('Pelayar anda tidak menyokong sintesis suara terbina dalam. Sila gunakan Chrome atau Edge terkini.');
      return;
    }
    const arVoice = pickBestArabicVoice();
    if (!arVoice) {
      alert(
        'Suara Bahasa Arab (ar-SA) belum ditemui pada pelayar/Windows ini.\n\n' +
        'Sila buka di Microsoft Edge (yang mempunyai suara Microsoft Hamed / Zariyah ar-SA) atau tambah bahasa Arabic (Saudi Arabia) dalam Windows Settings > Time & language > Language & region.'
      );
      return;
    }
    if (podcastPlaying) window.stopPodcast();
    stopBmAudioEl();
    const mySession = ++ttsSessionId;
    const synth = window.speechSynthesis;
    const wasBusy = synth.speaking || synth.pending;
    try { synth.cancel(); } catch (_) {}
    try { if (synth.paused) synth.resume(); } catch (_) {}

    const chosenRate = rate || 0.86;
    const kind = chosenRate <= 0.7 ? 'ar-slow' : 'ar-normal';
    const isOnlineNeural = /online|natural/i.test(arVoice.name || '');
    const spokenText = cleanTtsArabic(b.sadr_ar + ' ، ' + b.ajuz_ar, isOnlineNeural);

    activeBaitSpeech = { num, kind };
    updateBaitAudioButtons();

    const startSpeak = () => {
      if (mySession !== ttsSessionId) return;
      const utter = new SpeechSynthesisUtterance(spokenText);
      currentArabicUtterance = utter;
      utter.voice = arVoice;
      utter.lang = arVoice.lang || 'ar-SA';
      utter.rate = chosenRate;
      utter.pitch = 0.98;

      utter.onend = () => {
        if (currentArabicUtterance === utter) currentArabicUtterance = null;
        if (activeBaitSpeech && activeBaitSpeech.num === num && activeBaitSpeech.kind === kind) {
          activeBaitSpeech = null;
          updateBaitAudioButtons();
        }
      };
      utter.onerror = (e) => {
        if (currentArabicUtterance === utter) currentArabicUtterance = null;
        if (e && (e.error === 'canceled' || e.error === 'interrupted')) return;
        if (activeBaitSpeech && activeBaitSpeech.num === num && activeBaitSpeech.kind === kind) {
          activeBaitSpeech = null;
          updateBaitAudioButtons();
        }
      };
      try { if (synth.paused) synth.resume(); } catch (_) {}
      synth.speak(utter);
    };

    if (wasBusy) {
      setTimeout(startSpeak, 60);
    } else {
      startSpeak();
    }
  };

  // Alias serasi ke belakang untuk Mod Usrah BM
  window.speakBaitArab = window.speakBait;

  // Rakaman studio Neural BM (watak Ustaz Irfan) bagi kesemua 106 bait, jatuh balik automatik ke TTS
  const BM_STUDIO_MAX_BAIT = 106;
  let bmAudioEl = null;

  function stopBmAudioEl() {
    if (bmAudioEl) {
      bmAudioEl.onended = null;
      bmAudioEl.onerror = null;
      bmAudioEl.pause();
      try { bmAudioEl.currentTime = 0; } catch (_) {}
    }
  }

  function speakMalayTts(b) {
    if (!('speechSynthesis' in window)) {
      activeBaitSpeech = null;
      updateBaitAudioButtons();
      applyNasyidVolume();
      return;
    }
    window.speechSynthesis.cancel();
    const rawText = `Bait ${b.num}. ${b.sadr_ms} ${b.ajuz_ms} Intipati tadabbur: ${b.tadabbur_ms}`;
    const utter = new SpeechSynthesisUtterance(toMalayBakuPhonetics(rawText));
    utter.lang = 'ms-MY';
    const msVoices = getMalayVoicesSimple();
    const cfg = resolveMaleSpeakerVoice('Ahli Panel', msVoices);
    if (cfg.voice) utter.voice = cfg.voice;
    utter.rate = 0.90;
    utter.pitch = 0.86;
    utter.onend = () => {
      if (activeBaitSpeech && activeBaitSpeech.num === b.num && activeBaitSpeech.kind === 'bm') {
        activeBaitSpeech = null;
        updateBaitAudioButtons();
        applyNasyidVolume();
      }
    };
    utter.onerror = () => {
      if (activeBaitSpeech && activeBaitSpeech.num === b.num && activeBaitSpeech.kind === 'bm') {
        activeBaitSpeech = null;
        updateBaitAudioButtons();
        applyNasyidVolume();
      }
    };
    window.speechSynthesis.speak(utter);
  }

  window.speakMalay = function (num) {
    const b = DATA.baits.find(x => x.num === num);
    if (!b) return;
    if (podcastPlaying) window.stopPodcast();
    stopBmAudioEl();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();

    activeBaitSpeech = { num, kind: 'bm' };
    updateBaitAudioButtons();
    applyNasyidVolume();

    if (num <= BM_STUDIO_MAX_BAIT && typeof Audio !== 'undefined') {
      if (!bmAudioEl) bmAudioEl = new Audio();
      bmAudioEl.src = `media/bm/b${num}.mp3?v=3`;
      bmAudioEl.volume = 1.0;
      bmAudioEl.onended = () => {
        if (activeBaitSpeech && activeBaitSpeech.num === num && activeBaitSpeech.kind === 'bm') {
          activeBaitSpeech = null;
          updateBaitAudioButtons();
          applyNasyidVolume();
        }
      };
      bmAudioEl.onerror = () => {
        if (activeBaitSpeech && activeBaitSpeech.num === num && activeBaitSpeech.kind === 'bm') {
          speakMalayTts(b);
        }
      };
      const p = bmAudioEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (activeBaitSpeech && activeBaitSpeech.num === num && activeBaitSpeech.kind === 'bm') {
            speakMalayTts(b);
          }
        });
      }
      return;
    }

    if (!('speechSynthesis' in window)) {
      alert('Pelayar anda tidak menyokong sintesis suara terbina dalam.');
      activeBaitSpeech = null;
      updateBaitAudioButtons();
      applyNasyidVolume();
      return;
    }
    speakMalayTts(b);
  };

  window.stopAudio = function () {
    activeBaitSpeech = null;
    stopBmAudioEl();
    updateBaitAudioButtons();
    applyNasyidVolume();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  // --- Kemas Kini Bersasar (In-Place) untuk Panel ABM / MCQ / Terjemahan / Refleksi ---
  function refreshAbmPanel(num) {
    const b = DATA.baits.find(x => x.num === num);
    const panel = document.getElementById('abm-panel-' + num);
    if (!b || !panel) return;
    panel.innerHTML = renderAbmPanelInner(b);
  }

  function refreshMcqSlot(num) {
    const b = DATA.baits.find(x => x.num === num);
    const slot = document.getElementById('mcq-slot-' + num);
    if (!b || !slot) return;
    slot.innerHTML = renderMcqHtml(b);
  }

  window.togglePanel = function (type, num) {
    const key = type + '-' + num;
    openPanels[key] = !openPanels[key];
    refreshAbmPanel(num);
  };

  window.selectMcq = function (num, qIdx, optIdx) {
    const store = getActiveQuizStore();
    store[num + '-' + qIdx] = optIdx;
    saveActiveQuizStore();
    refreshMcqSlot(num);
  };

  window.resetMcq = function (num) {
    const b = DATA.baits.find(x => x.num === num);
    if (!b) return;
    const store = getActiveQuizStore();
    getActiveMcqList(b).forEach((_, qIdx) => {
      delete store[num + '-' + qIdx];
    });
    saveActiveQuizStore();
    refreshMcqSlot(num);
  };

  window.saveTranslationDraft = function (num, val) {
    if (val) translationDrafts[num] = val;
    else delete translationDrafts[num];
    safeSetJson('sd_draft_trans', translationDrafts);
  };

  window.saveRefleksiDraft = function (num, val) {
    if (val) refleksiDrafts[num] = val;
    else delete refleksiDrafts[num];
    safeSetJson('sd_draft_refleksi', refleksiDrafts);
  };

  window.revealTranslation = function (num) {
    revealedTrans[num] = !revealedTrans[num];
    const box = document.getElementById('trans-ref-' + num);
    if (box) box.classList.toggle('hidden', !revealedTrans[num]);
  };

  window.revealRefleksi = function (num) {
    revealedRefleksi[num] = !revealedRefleksi[num];
    const box = document.getElementById('refleksi-ref-' + num);
    if (box) box.classList.toggle('hidden', !revealedRefleksi[num]);
  };

  // --- Penapis Fasal, Tab & Navigasi Slaid ---
  const fasalSelect = document.getElementById('fasalFilter');
  const pillsWrap = document.getElementById('fasalPills');

  function getStickyHeaderOffset() {
    const tb = document.querySelector('.topbar');
    const h = tb ? Math.ceil(tb.getBoundingClientRect().height) : 74;
    return h + 12;
  }

  function scrollToElementTop(el, behavior = 'smooth') {
    if (!el) return;
    const targetY = Math.max(0, window.scrollY + el.getBoundingClientRect().top - getStickyHeaderOffset());
    const resolved = Math.abs(targetY - window.scrollY) > 2200 ? 'instant' : behavior;
    window.scrollTo({ top: targetY, behavior: resolved });
  }

  function scrollToBaitsContent(behavior = 'smooth') {
    const target = document.querySelector('#baitsList .fasal-visual-card')
      || document.querySelector('#baitsList .bait-card')
      || document.getElementById('baitsList')
      || document.getElementById('sec-baits');
    if (target) scrollToElementTop(target, behavior);
  }

  function goHomeToFrontpage() {
    if (activeTab !== 'baits') {
      const homeTabBtn = document.querySelector('.tab-btn[data-tab="baits"]');
      if (homeTabBtn) homeTabBtn.click();
    }
    const resolved = window.scrollY > 2200 ? 'instant' : 'smooth';
    window.scrollTo({ top: 0, behavior: resolved });
  }

  document.addEventListener('click', (e) => {
    const homeBtn = e.target && e.target.closest && e.target.closest('[data-home-frontpage]');
    if (homeBtn) goHomeToFrontpage();
  });

  function makePill(id, label, isActive) {
    const btn = document.createElement('button');
    btn.className = 'pill-btn' + (isActive ? ' active' : '');
    btn.textContent = label;
    btn.dataset.fid = id;
    btn.addEventListener('click', () => {
      fasalSelect.value = id;
      slideIndex = 0;
      updatePills();
      renderBaits();
      scrollToBaitsContent('smooth');
    });
    pillsWrap.appendChild(btn);
  }

  makePill('all', 'Semua (1–106)', true);
  DATA.fasal.forEach(f => {
    const opt = document.createElement('option');
    opt.value = f.id;
    opt.textContent = f.title_ms;
    fasalSelect.appendChild(opt);
    makePill(String(f.id), `Fasal ${f.id} (${f.start}–${f.end})`, false);
  });

  function updatePills() {
    document.querySelectorAll('.pill-btn').forEach(p => {
      p.classList.toggle('active', p.dataset.fid === fasalSelect.value);
    });
  }

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const prevTab = activeTab;
      document.querySelectorAll('.tab-btn').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      activeTab = btn.dataset.tab;
      slideIndex = 0;

      if (prevTab === 'muhasabah' && activeTab !== 'muhasabah') {
        const vid = document.getElementById('muhasabahVideo');
        const aud = document.getElementById('nasyidAudio');
        if (vid && !vid.paused) vid.pause();
        if (aud && !aud.paused) {
          nasyidMode = 'podcast-bg';
          aud.loop = true;
          applyNasyidVolume();
        }
      }

      document.getElementById('sec-baits').classList.toggle('hidden', activeTab !== 'baits' && activeTab !== 'bookmarks');
      document.getElementById('sec-muqaddimah').classList.toggle('hidden', activeTab !== 'muqaddimah');
      document.getElementById('sec-maghza').classList.toggle('hidden', activeTab !== 'maghza');
      document.getElementById('sec-muhasabah').classList.toggle('hidden', activeTab !== 'muhasabah');
      document.getElementById('sec-pdp').classList.toggle('hidden', activeTab !== 'pdp');
      renderAll();
    });
  });

  document.getElementById('searchInput').addEventListener('input', () => {
    slideIndex = 0;
    renderBaits();
  });
  fasalSelect.addEventListener('change', () => {
    slideIndex = 0;
    updatePills();
    renderBaits();
    scrollToBaitsContent('smooth');
  });

  document.addEventListener('keydown', (e) => {
    if (!slideMode) return;
    if (document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    if (e.key === 'ArrowRight' && slideIndex < currentFiltered.length - 1) {
      slideIndex++;
      renderBaits();
      scrollToBaitsContent('smooth');
    } else if (e.key === 'ArrowLeft' && slideIndex > 0) {
      slideIndex--;
      renderBaits();
      scrollToBaitsContent('smooth');
    }
  });

  window.stepSlide = function (delta) {
    const next = slideIndex + delta;
    if (next >= 0 && next < currentFiltered.length) {
      slideIndex = next;
      renderBaits();
      scrollToBaitsContent('smooth');
    }
  };

  window.toggleBookmark = function (num) {
    if (bookmarks.includes(num)) {
      bookmarks = bookmarks.filter(n => n !== num);
    } else {
      bookmarks.push(num);
    }
    safeSetJson('sd_bookmarks', bookmarks);

    if (activeTab === 'bookmarks') {
      renderBaits();
      return;
    }
    const btn = document.getElementById('bookmark-btn-' + num);
    if (btn) {
      const isSaved = bookmarks.includes(num);
      btn.classList.toggle('saved', isSaved);
      btn.setAttribute('aria-pressed', String(isSaved));
      btn.textContent = isSaved ? '★ Ditanda' : '☆ Tanda Bait';
    }
  };

  // --- Paparan Kulit/Penutup, Mukadimah & Kad Bait Dwimod ---
  function renderMaghza() {
    const el = document.getElementById('maghzaContent');
    el.innerHTML = `
      <div class="bi-block">
        <div class="col-ms ms-text">
          <div class="col-label">Maksud Lukisan Kulit Hadapan — Terjemahan</div>
          <p style="white-space:pre-line;margin:0">${DATA.meta.maghza_ms}</p>
        </div>
        <div class="col-ar ar-text ar-only" dir="rtl">
          <div class="col-label" style="text-align:right">مَغْزَى لَوْحَةِ الْغِلَافِ</div>
          <p style="white-space:pre-line;margin:0">${fmtAr(DATA.meta.maghza_ar)}</p>
        </div>
      </div>
      <div class="bi-block">
        <div class="col-ms ms-text">
          <div class="col-label">Penutup Kitab (Khātimah)</div>
          <p style="white-space:pre-line;margin:0"><strong>${DATA.meta.khatimah_ms}</strong></p>
        </div>
        <div class="col-ar ar-text ar-only" dir="rtl">
          <div class="col-label" style="text-align:right">خَاتِمَةُ الْكِتَابِ</div>
          <p style="white-space:pre-line;margin:0"><strong>${fmtAr(DATA.meta.khatimah_ar)}</strong></p>
        </div>
      </div>
    `;
  }

  function renderMuqaddimah() {
    const el = document.getElementById('muqaddimahContent');
    const noteCard = (DATA.meta.note_ms || DATA.meta.note_ar) ? `
      <div class="bi-block" style="border-color:var(--primary-mid);">
        <div class="col-ms ms-text" style="background:var(--surface-green);">
          <div class="col-label">Nota Bahasa Tajuk Kitab (al-Qāmūs al-Muḥīṭ)</div>
          <p style="margin:0 0 8px;font-weight:600;color:var(--primary);">${DATA.meta.subtitle_ms || ''}</p>
          <p style="margin:0;white-space:pre-line">${DATA.meta.note_ms || ''}</p>
        </div>
        <div class="col-ar ar-text ar-only" dir="rtl" style="background:var(--surface-green);">
          <div class="col-label" style="text-align:right">تَعْرِيفُ الْعُنْوَانِ (مِنَ الْقَامُوسِ الْمُحِيطِ)</div>
          <p style="margin:0 0 8px;font-weight:700;color:var(--primary);">${fmtAr(DATA.meta.subtitle_ar || '')}</p>
          <p class="ar-prose" style="white-space:pre-line">${fmtAr(DATA.meta.note_ar || '')}</p>
        </div>
      </div>
    ` : '';

    el.innerHTML = noteCard + DATA.muqaddimah.map(p => `
      <div class="bi-block">
        <div class="col-ms ms-text">
          <div class="col-label">Perenggan ${p.id} — Terjemahan</div>
          <p style="margin:0;white-space:pre-line">${p.ms}</p>
        </div>
        <div class="col-ar ar-text ar-only" dir="rtl">
          <div class="col-label" style="text-align:right">الْفَقْرَةُ (${p.id})</div>
          <p class="ar-prose" style="white-space:pre-line">${fmtAr(p.ar)}</p>
        </div>
      </div>
    `).join('');
  }

  function renderMcqHtml(b) {
    const mcqList = getActiveMcqList(b);
    if (!mcqList.length || !openPanels['mcq-' + b.num]) return '';
    const store = getActiveQuizStore();
    let score = 0;
    let answeredCount = 0;
    mcqList.forEach((item, qIdx) => {
      const chosen = store[b.num + '-' + qIdx];
      if (chosen !== undefined) {
        answeredCount++;
        if (chosen === item.answer) score++;
      }
    });

    const itemsHtml = mcqList.map((item, qIdx) => {
      const chosen = store[b.num + '-' + qIdx];
      const optsHtml = item.options.map((opt, oIdx) => {
        let cls = 'mcq-opt';
        if (chosen !== undefined) {
          if (oIdx === item.answer) cls += ' correct';
          else if (oIdx === chosen) cls += ' wrong';
        }
        return `<button class="${cls}" onclick="selectMcq(${b.num}, ${qIdx}, ${oIdx})">${String.fromCharCode(65 + oIdx)}. ${opt}</button>`;
      }).join('');

      const fb = chosen !== undefined
        ? `<div class="mcq-feedback">${chosen === item.answer ? '✔ Tepat! ' : '✘ Kurang tepat. '}${item.explain}</div>`
        : '';

      return `
        <div class="mcq-item">
          <div class="mcq-q">${item.q}</div>
          ${optsHtml}
          ${fb}
        </div>
      `;
    }).join('');

    const resetBtn = answeredCount > 0
      ? `<button class="mcq-reset-btn" onclick="resetMcq(${b.num})" title="Kosongkan jawapan untuk cuba semula">↺ Cuba Semula</button>`
      : '';

    const titleText = appMode === 'usrah'
      ? `Kuiz Kefahaman Fiqh Dakwah (Usrah) — Bait ${b.num}`
      : `Latihan Kuiz ABM Bahasa Arab — Bait ${b.num}`;

    return `
      <div class="mcq-box">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          <strong style="color:var(--primary);">${titleText}</strong>
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-size:0.85rem;font-weight:700;color:var(--primary-mid);">Skor: ${score} / ${mcqList.length} (Dijawab: ${answeredCount})</span>
            ${resetBtn}
          </div>
        </div>
        ${itemsHtml}
      </div>
    `;
  }

  function renderTransHtml(b) {
    if (!openPanels['trans-' + b.num]) return '';
    const savedDraft = translationDrafts[b.num] || '';
    const isRevealed = !!revealedTrans[b.num];
    return `
      <div class="trans-box">
        <strong style="color:var(--primary);">Latihan Kemahiran Menterjemah Berpandu (Bait ${b.num})</strong>
        <p style="font-size:0.88rem;color:var(--text-muted);margin:4px 0 6px;">
          Teliti teks Arab bertasykil di atas, cuba tulis terjemahan Bahasa Melayu anda sendiri di ruangan bawah, kemudian klik butang semakan untuk membandingkan (deraf disimpan automatik):
        </p>
        <textarea id="trans-input-${b.num}" class="trans-textarea" oninput="saveTranslationDraft(${b.num}, this.value)" placeholder="Taip cubaan terjemahan Bahasa Melayu anda bagi Bait ${b.num} di sini...">${escapeHtml(savedDraft)}</textarea>
        <button class="abm-action-btn secondary" onclick="revealTranslation(${b.num})">Semak Terjemahan Rujukan</button>
        <div id="trans-ref-${b.num}" class="${isRevealed ? '' : 'hidden'}" style="margin-top:10px;padding:10px;background:var(--surface-green);border-radius:8px;border:1px solid var(--border);">
          <div style="font-size:0.82rem;font-weight:700;color:var(--primary);">Terjemahan Rujukan Standard:</div>
          <div style="font-weight:600;margin-top:4px;">${b.sadr_ms}<br>${b.ajuz_ms}</div>
        </div>
      </div>
    `;
  }

  function renderRefleksiHtml(b) {
    if (!openPanels['ref-' + b.num]) return '';
    const savedDraft = refleksiDrafts[b.num] || '';
    const isRevealed = !!revealedRefleksi[b.num];
    return `
      <div class="trans-box">
        <strong style="color:var(--primary);">Latihan Refleksi &amp; Aplikasi Fiqh Dakwah (Bait ${b.num})</strong>
        <p style="font-size:0.88rem;color:var(--text-muted);margin:4px 0 6px;">
          Berdasarkan syarah Syeikh Muḥammad Aḥmad al-Rāsyid di atas, catatkan rumusan pengajaran atau tindakan amal yang dapat diaplikasikan dalam dakwah dan kehidupan (deraf disimpan automatik):
        </p>
        <textarea id="refleksi-input-${b.num}" class="trans-textarea" oninput="saveRefleksiDraft(${b.num}, this.value)" placeholder="Tulis rumusan atau refleksi anda bagi Bait ${b.num} di sini...">${escapeHtml(savedDraft)}</textarea>
        <button class="abm-action-btn secondary" onclick="revealRefleksi(${b.num})">Bandingkan dengan Rumusan Tadabbur</button>
        <div id="refleksi-ref-${b.num}" class="${isRevealed ? '' : 'hidden'}" style="margin-top:10px;padding:10px;background:var(--surface-green);border-radius:8px;border:1px solid var(--border);">
          <div style="font-size:0.82rem;font-weight:700;color:var(--primary);">Rumusan Tadabbur Fiqh Haraki:</div>
          <div style="margin-top:4px;">${b.tadabbur_ms}</div>
        </div>
      </div>
    `;
  }

  function renderAbmPanelInner(b) {
    const isUsrah = appMode === 'usrah';
    const mcqOpen = !!openPanels['mcq-' + b.num];
    const secondType = isUsrah ? 'ref' : 'trans';
    const secondOpen = !!openPanels[secondType + '-' + b.num];

    const panelHeading = isUsrah
      ? `Aktiviti Usrah &amp; Fiqh Dakwah (Bait ${b.num}):`
      : `Aktiviti ABM Bahasa Arab (Bait ${b.num}):`;
    const mcqBtnText = isUsrah
      ? (mcqOpen ? '▲ Tutup Kuiz Usrah' : '📝 Kuiz Usrah / Fiqh Dakwah (3 Soalan)')
      : (mcqOpen ? '▲ Tutup Kuiz ABM Arab' : '📝 Latihan Kuiz ABM Arab (3 Soalan)');
    const secondBtnText = isUsrah
      ? (secondOpen ? '▲ Tutup Refleksi' : '✍️ Latihan Refleksi &amp; Aplikasi')
      : (secondOpen ? '▲ Tutup Latihan Terjemah' : '🔄 Latihan Menterjemah');

    return `
      <div class="abm-toggle-row">
        <span style="font-size:0.84rem;font-weight:700;color:var(--primary);">${panelHeading}</span>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button class="abm-action-btn" onclick="togglePanel('mcq', ${b.num})">${mcqBtnText}</button>
          <button class="abm-action-btn secondary" onclick="togglePanel('${secondType}', ${b.num})">${secondBtnText}</button>
        </div>
      </div>
      <div id="mcq-slot-${b.num}">${renderMcqHtml(b)}</div>
      <div id="second-slot-${b.num}">${isUsrah ? renderRefleksiHtml(b) : renderTransHtml(b)}</div>
    `;
  }

  function renderBaitCard(b) {
    const isUsrah = appMode === 'usrah';
    const isSaved = bookmarks.includes(b.num);
    const playArNorm = activeBaitSpeech && activeBaitSpeech.num === b.num && activeBaitSpeech.kind === 'ar-normal';
    const playArSlow = activeBaitSpeech && activeBaitSpeech.num === b.num && activeBaitSpeech.kind === 'ar-slow';
    const playBm = activeBaitSpeech && activeBaitSpeech.num === b.num && activeBaitSpeech.kind === 'bm';

    const headerBody = isUsrah
      ? `
          <div class="bait-verse-ms-hero">“${b.sadr_ms}<br>${b.ajuz_ms}”</div>
          <div class="bait-verse-ar bait-verse-ar-sub ar-only" dir="rtl">${fmtAr(b.sadr_ar)} &nbsp;*&nbsp; ${fmtAr(b.ajuz_ar)}</div>
          <div class="audio-bar">
            <button class="audio-btn ${playBm ? 'playing' : ''}" data-bait="${b.num}" data-kind="bm" onclick="speakMalay(${b.num})" title="Dengar bacaan bait &amp; tadabbur dalam Bahasa Melayu">🔊 Dengar Bacaan (BM)</button>
            <button class="audio-btn ar-only ${playArNorm ? 'playing' : ''}" data-bait="${b.num}" data-kind="ar-normal" onclick="speakBait(${b.num}, 0.86)" title="Dengar lantunan syair Arab Fusha">🎙️ Syair Arab Asal</button>
            <button class="audio-btn ar-only ${playArSlow ? 'playing' : ''}" data-bait="${b.num}" data-kind="ar-slow" onclick="speakBait(${b.num}, 0.62)" title="Bacaan Arab perlahan untuk semakan harakat &amp; makhraj">🐢 Arab Perlahan</button>
            <button class="audio-btn" onclick="stopAudio()" title="Hentikan suara">⏹ Henti</button>
          </div>
        `
      : `
          <div class="bait-verse-ar" dir="rtl">${fmtAr(b.sadr_ar)} &nbsp;*&nbsp; ${fmtAr(b.ajuz_ar)}</div>
          <div class="audio-bar">
            <button class="audio-btn ${playArNorm ? 'playing' : ''}" data-bait="${b.num}" data-kind="ar-normal" onclick="speakBait(${b.num}, 0.88)" title="Dengar bacaan contoh kelajuan biasa">🔊 Dengar Bacaan (Arab)</button>
            <button class="audio-btn ${playArSlow ? 'playing' : ''}" data-bait="${b.num}" data-kind="ar-slow" onclick="speakBait(${b.num}, 0.62)" title="Dengar bacaan perlahan untuk latihan tasykil &amp; makhraj">🐢 Bacaan Perlahan</button>
            <button class="audio-btn ${playBm ? 'playing' : ''}" data-bait="${b.num}" data-kind="bm" onclick="speakMalay(${b.num})" title="Dengar bacaan terjemahan &amp; tadabbur dalam Bahasa Melayu">🗣️ Bacaan BM</button>
            <button class="audio-btn" onclick="stopAudio()" title="Hentikan suara">⏹ Henti</button>
          </div>
        `;

    const subVerseStrip = isUsrah
      ? ''
      : `<div class="bait-verse-ms">${b.sadr_ms}<br>${b.ajuz_ms}</div>`;

    return `
      <article class="bait-card" id="bait-${b.num}">
        <div class="bait-header">
          <button id="bookmark-btn-${b.num}" class="bookmark-btn ${isSaved ? 'saved' : ''}" aria-pressed="${isSaved}" onclick="toggleBookmark(${b.num})">
            ${isSaved ? '★ Ditanda' : '☆ Tanda Bait'}
          </button>
          <div class="bait-num-badge">Bait ${b.num} • Fasal ${b.fasal}</div>
          ${headerBody}
        </div>
        ${subVerseStrip}
        <div class="bait-body">
          <div class="col-ms ms-text">
            <div class="col-label">${isUsrah ? 'Syarah &amp; Huraian Fiqh Dakwah (Syeikh al-Rāsyid)' : 'Syarah &amp; Terjemahan Bahasa Melayu'}</div>
            <div style="white-space:pre-line">${b.syarah_ms}</div>
          </div>
          <div class="col-ar ar-text ar-only" dir="rtl">
            <div class="col-label" style="text-align:right">الشَّرْحُ الْمُوجَزُ (بِالتَّشْكِيلِ)</div>
            <p class="ar-prose" style="white-space:pre-line">${fmtAr(b.syarah_ar)}</p>
          </div>
        </div>
        <div class="tadabbur-box">
          <span class="tadabbur-title">Tadabbur Fiqh Haraki &amp; Dakwah:</span> ${b.tadabbur_ms}
        </div>
        <div class="abm-panel" id="abm-panel-${b.num}">
          ${renderAbmPanelInner(b)}
        </div>
      </article>
    `;
  }

  function renderBaits() {
    renderArabicVoiceBar();

    const rawQuery = document.getElementById('searchInput').value;
    const query = normalizeSearchText(rawQuery);
    const fasalVal = fasalSelect.value;
    const container = document.getElementById('baitsList');

    currentFiltered = DATA.baits.filter(b => {
      if (activeTab === 'bookmarks' && !bookmarks.includes(b.num)) return false;
      if (fasalVal !== 'all' && String(b.fasal) !== fasalVal) return false;
      if (!query) return true;
      return (baitSearchIndex[b.num] || '').includes(query);
    });

    document.getElementById('countBadge').textContent = `Menunjukkan ${currentFiltered.length} daripada 106 bait`;

    if (currentFiltered.length === 0) {
      container.innerHTML = `<div class="bi-block" style="padding:20px;grid-template-columns:1fr;text-align:center;">Tiada bait ditemui untuk carian atau penapis ini.</div>`;
      return;
    }

    if (slideMode) {
      if (slideIndex >= currentFiltered.length) slideIndex = 0;
      const b = currentFiltered[slideIndex];
      const fObj = DATA.fasal.find(x => x.id === b.fasal);
      container.innerHTML = `
        <div class="slide-nav">
          <button class="slide-btn" onclick="stepSlide(-1)" ${slideIndex === 0 ? 'disabled' : ''}>← Sebelumnya</button>
          <div style="font-weight:700;color:var(--primary);text-align:center;">
            Mod Slaid ${appMode === 'usrah' ? 'Usrah' : 'Kelas'}: Bait ${b.num} (${slideIndex + 1} / ${currentFiltered.length})
          </div>
          <button class="slide-btn" onclick="stepSlide(1)" ${slideIndex >= currentFiltered.length - 1 ? 'disabled' : ''}>Seterusnya →</button>
        </div>
        ${fObj ? `<div class="fasal-visual-card"><img src="assets/fasal_${fObj.id}.png" alt="${fObj.title_ms}" /><div class="fasal-banner"><div class="fasal-banner-ms">${fObj.title_ms}</div><div class="fasal-banner-ar ar-only" dir="rtl">${fmtAr(fObj.title_ar)}</div></div><div id="podcast-wrap-${fObj.id}">${renderPodcastSection(fObj.id)}</div></div>` : ''}
        ${renderBaitCard(b)}
        <div class="slide-nav slide-nav-bottom">
          <button class="slide-btn" onclick="stepSlide(-1)" ${slideIndex === 0 ? 'disabled' : ''}>← Sebelumnya</button>
          <button class="btn panel-home-btn" type="button" data-home-frontpage="true" title="Kembali ke Paparan Utama">🏠 Home</button>
          <button class="slide-btn" onclick="stepSlide(1)" ${slideIndex >= currentFiltered.length - 1 ? 'disabled' : ''}>Seterusnya →</button>
        </div>
      `;
      updatePodcastBgButtons();
      syncTrackSelectors();
      return;
    }

    let html = '';
    let lastFasal = null;
    currentFiltered.forEach(b => {
      if (b.fasal !== lastFasal) {
        lastFasal = b.fasal;
        const fObj = DATA.fasal.find(x => x.id === b.fasal);
        if (fObj) {
          html += `
            <div class="fasal-visual-card">
              <img src="assets/fasal_${fObj.id}.png" alt="${fObj.title_ms}" />
              <div class="fasal-banner">
                <div class="fasal-banner-ms">${fObj.title_ms}</div>
                <div class="fasal-banner-ar ar-only" dir="rtl">${fmtAr(fObj.title_ar)}</div>
              </div>
              <div id="podcast-wrap-${fObj.id}">${renderPodcastSection(fObj.id)}</div>
            </div>
          `;
        }
      }
      html += renderBaitCard(b);
    });
    container.innerHTML = html;
    updatePodcastBgButtons();
    syncTrackSelectors();
  }

  function renderAll() {
    renderMaghza();
    renderMuqaddimah();
    renderBaits();
  }

  // --- Podcast Soal Jawab 2 Watak (Ustaz Hafiz & Ustaz Irfan) — 42 MP3 Studio Neural ms-MY ---
  function toMalayBakuPhonetics(txt) {
    return String(txt || '')
      .replace(/\s*—\s*/g, ', ')
      .replace(/[āĀ]/g, 'a')
      .replace(/[īĪ]/g, 'i')
      .replace(/[ūŪ]/g, 'u')
      .replace(/[ṣṢ]/g, 's')
      .replace(/[ḍḌ]/g, 'd')
      .replace(/[ṭṬ]/g, 't')
      .replace(/[ẓẒ]/g, 'z')
      .replace(/[ḥḤ]/g, 'h')
      .replace(/ﷺ/g, 'sallallahu alaihi wasallam')
      .replace(/\bFiqh\b/g, 'Fikah')
      .replace(/\bfiqh\b/g, 'fikah')
      .replace(/\bal-Qur['’]?an\b/gi, 'al-Quran')
      .replace(/\bQur['’]?an\b/gi, 'Quran')
      .replace(/\bSyafi['’]?i\b/gi, 'Syafie')
      .replace(/\bRasyid\b/gi, 'Rashid')
      .replace(/\bQasidah\b/g, 'Kasidah')
      .replace(/\bqasidah\b/g, 'kasidah')
      .replace(/\bSudahu Da['’]?iyah\b/gi, 'Sudahu Daiyah')
      .replace(/\bDa['’]?iyah\b/gi, 'Daiyah')
      .replace(/\bDu['’]?at la Qudat\b/gi, 'Duat la Kudat')
      .replace(/\bdu['’]?atan\b/gi, 'duatan')
      .replace(/\bSa['’]?d\b/g, 'Saad')
      .replace(/\bJami['’]/g, 'Jamik')
      .replace(/\bthubat\b/gi, 'subat')
      .replace(/\bal-Jaysy\b/gi, 'al-Jaisy')
      .replace(/\bal-Luhaybi\b/gi, 'al-Luhaibi')
      .replace(/\bWasatiyyah\b/g, 'Wasatiyah')
      .replace(/\bwasatiyyah\b/g, 'wasatiyah')
      .replace(/\bTazkiyah\b/g, 'Tazkiah')
      .replace(/\btazkiyah\b/g, 'tazkiah')
      .replace(/\bSiyasah\b/g, 'Siasah')
      .replace(/\bsiyasah\b/g, 'siasah')
      .replace(/\bSafwah\b/g, 'Sofwah')
      .replace(/\bTaqwa\b/g, 'Takwa')
      .replace(/\btaqwa\b/g, 'takwa')
      .replace(/\bqalban\b/gi, 'kalban')
      .replace(/\btafwid\b/gi, 'tafwidh')
      .replace(/\bitulah\b/gi, 'itu lah')
      .replace(/[‘’']/g, '');
  }

  function getMalayVoicesSimple() {
    if (!('speechSynthesis' in window)) return [];
    const all = window.speechSynthesis.getVoices();
    const filtered = all.filter(v => {
      const lang = (v.lang || '').toLowerCase().replace('_', '-');
      const name = (v.name || '').toLowerCase();
      if (lang.startsWith('id') || name.includes('indonesia') || name.includes('gadis') || name.includes('ardi') || name.includes('andika') || name.includes('damayanti')) {
        return false;
      }
      return lang.startsWith('ms') || name.includes('osman') || name.includes('yasmin') || name.includes('rizwan') || name.includes('malay');
    });
    return filtered.sort((a, b) => {
      const score = (v) => {
        const n = (v.name || '').toLowerCase();
        const isNatural = /online|natural|neural/i.test(n);
        if (n.includes('osman') && isNatural) return 100;
        if (isNatural && !/yasmin|female|perempuan|wanita/i.test(n)) return 90;
        if (n.includes('osman')) return 80;
        if (isNatural) return 70;
        if (n.includes('rizwan')) return 50;
        return 30;
      };
      return score(b) - score(a);
    });
  }

  const PODCAST_STUDIO_FASALS = new Set([1, 2, 3, 4, 5, 6, 7]);
  let podcastAudioEl = null;
  let podcastTurnTimer = null;

  function stopPodcastAudioEl() {
    if (podcastTurnTimer) {
      clearTimeout(podcastTurnTimer);
      podcastTurnTimer = null;
    }
    if (podcastAudioEl) {
      podcastAudioEl.onended = null;
      podcastAudioEl.onerror = null;
      podcastAudioEl.pause();
      try { podcastAudioEl.currentTime = 0; } catch (_) {}
    }
  }

  function resolveMaleSpeakerVoice(role, msVoices) {
    if (!msVoices || msVoices.length === 0) {
      return role.includes('Pengacara')
        ? { voice: null, pitch: 1.08, rate: 0.98, volume: 1.0 }
        : { voice: null, pitch: 0.80, rate: 0.90, volume: 0.88 };
    }
    const maleList = msVoices.filter(v => !/yasmin|female|perempuan|wanita/i.test(v.name));
    const pool = maleList.length > 0 ? maleList : msVoices;
    const osmanNatural = pool.find(v => /osman/i.test(v.name) && /online|natural|neural/i.test(v.name));
    const bestMale = osmanNatural || pool.find(v => /osman/i.test(v.name)) || pool[0];

    if (role.includes('Pengacara')) {
      const custom = selectedVoiceHafiz ? msVoices.find(v => v.name === selectedVoiceHafiz) : null;
      return { voice: custom || bestMale, pitch: 1.06, rate: 0.97, volume: 1.0 };
    } else {
      const custom = selectedVoiceIrfan ? msVoices.find(v => v.name === selectedVoiceIrfan) : null;
      return { voice: custom || bestMale, pitch: 0.85, rate: 0.90, volume: 0.90 };
    }
  }

  function refreshPodcastWrap(fid) {
    const wrap = document.getElementById('podcast-wrap-' + fid);
    if (wrap) {
      wrap.innerHTML = window.renderPodcastSection(fid);
      updatePodcastBgButtons();
      syncTrackSelectors();
    }
  }

  function updatePodcastHighlights() {
    document.querySelectorAll('.pod-bubble[data-fid]').forEach(el => {
      const elFid = Number(el.dataset.fid);
      const elTurn = Number(el.dataset.turn);
      const isSpeaking = podcastPlaying && activePodcastFasal === elFid && activePodcastTurn === elTurn;
      el.classList.toggle('speaking', isSpeaking);
      const spEl = el.querySelector('.pod-speaker');
      if (spEl) {
        spEl.textContent = (isSpeaking ? '🔊 SEDANG BERCAKAP • ' : '') + (spEl.dataset.role || '');
      }
    });
  }

  window.setSpeakerVoice = function (speakerKey, voiceName) {
    if (speakerKey === 'hafiz') {
      selectedVoiceHafiz = voiceName;
      safeSetStorage('pod_male_hafiz_v9', voiceName);
    } else if (speakerKey === 'irfan') {
      selectedVoiceIrfan = voiceName;
      safeSetStorage('pod_male_irfan_v9', voiceName);
    }
  };

  if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = function () {
      renderArabicVoiceBar();
      Object.keys(openPodcasts).forEach(fid => {
        if (openPodcasts[fid]) refreshPodcastWrap(Number(fid));
      });
    };
  }

  window.togglePodcast = function (fid) {
    openPodcasts[fid] = !openPodcasts[fid];
    if (!openPodcasts[fid] && activePodcastFasal === fid) {
      window.stopPodcast();
    } else {
      refreshPodcastWrap(fid);
    }
  };

  window.playPodcast = function (fid, startIdx) {
    const pod = DATA.podcasts && DATA.podcasts[String(fid)];
    if (!pod) return;

    const hasStudioMp3 = PODCAST_STUDIO_FASALS.has(Number(fid));
    if (!hasStudioMp3 && !('speechSynthesis' in window)) {
      alert('Pelayar anda tidak menyokong audio suara terbina dalam.');
      return;
    }

    const wasClosed = !openPodcasts[fid];
    activeBaitSpeech = null;
    stopBmAudioEl();
    updateBaitAudioButtons();

    stopPodcastAudioEl();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    openPodcasts[fid] = true;
    activePodcastFasal = fid;
    podcastPlaying = true;
    applyNasyidVolume();

    if (wasClosed) refreshPodcastWrap(fid);

    function finishPodcast() {
      stopPodcastAudioEl();
      podcastPlaying = false;
      activePodcastTurn = -1;
      updatePodcastHighlights();
      applyNasyidVolume();
    }

    function speakTurnTts(idx) {
      if (!('speechSynthesis' in window)) { finishPodcast(); return; }
      const turn = pod.dialogue[idx];
      const utter = new SpeechSynthesisUtterance(toMalayBakuPhonetics(turn.text));
      utter.lang = 'ms-MY';
      const cfg = resolveMaleSpeakerVoice(turn.role, getMalayVoicesSimple());
      if (cfg.voice) utter.voice = cfg.voice;
      utter.pitch = cfg.pitch;
      utter.rate = cfg.rate;
      utter.volume = cfg.volume !== undefined ? cfg.volume : 1.0;
      utter.onend = () => { if (podcastPlaying && activePodcastFasal === fid) speakTurn(idx + 1); };
      utter.onerror = () => finishPodcast();
      window.speechSynthesis.speak(utter);
    }

    function speakTurn(idx) {
      if (!podcastPlaying || activePodcastFasal !== fid || idx >= pod.dialogue.length) {
        finishPodcast();
        return;
      }
      activePodcastTurn = idx;
      updatePodcastHighlights();

      if (hasStudioMp3 && typeof Audio !== 'undefined') {
        stopPodcastAudioEl();
        if (!podcastAudioEl) podcastAudioEl = new Audio();
        podcastAudioEl.src = `media/podcast/f${fid}_t${idx}.mp3?v=1`;
        podcastAudioEl.volume = 1.0;
        podcastAudioEl.onended = () => {
          if (podcastPlaying && activePodcastFasal === fid) {
            podcastTurnTimer = setTimeout(() => speakTurn(idx + 1), 350);
          }
        };
        podcastAudioEl.onerror = () => {
          if (podcastPlaying && activePodcastFasal === fid) speakTurnTts(idx);
        };
        const p = podcastAudioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => { if (podcastPlaying && activePodcastFasal === fid) speakTurnTts(idx); });
        }
        return;
      }
      speakTurnTts(idx);
    }

    speakTurn(startIdx || 0);
  };

  window.stopPodcast = function () {
    const prevFid = activePodcastFasal;
    podcastPlaying = false;
    activePodcastFasal = null;
    activePodcastTurn = -1;
    stopPodcastAudioEl();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    updatePodcastHighlights();
    applyNasyidVolume();
    if (prevFid !== null && !openPodcasts[prevFid]) refreshPodcastWrap(prevFid);
  };

  window.renderPodcastSection = function (fid) {
    const pod = DATA.podcasts && DATA.podcasts[String(fid)];
    if (!pod) return '';
    const isOpen = !!openPodcasts[fid];
    const isThisPlaying = podcastPlaying && activePodcastFasal === fid;
    const hasStudioMp3 = PODCAST_STUDIO_FASALS.has(Number(fid));
    const aud = document.getElementById('nasyidAudio');
    const isBgPlaying = !!(aud && !aud.paused && nasyidMode === 'podcast-bg');

    const voiceBannerHtml = hasStudioMp3
      ? `<div style="width:100%;display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:var(--surface-green);padding:8px 10px;border-radius:8px;border:1px solid var(--primary-mid);font-size:0.82rem;color:var(--primary);font-weight:600;">
           🎙️ Audio Rakaman Studio Neural Melayu Malaysia (<code>ms-MY</code> — 2 Watak Berbeza: Ustaz Hafiz &amp; Ustaz Irfan). Berfungsi seragam di Chrome, Brave, Edge &amp; telefon!
         </div>`
      : '';

    let drawerHtml = '';
    if (isOpen) {
      const bubblesHtml = pod.dialogue.map((turn, idx) => {
        const spClass = turn.role.includes('Ahli Panel') ? 'p2' : 'mod';
        const isSpeaking = isThisPlaying && activePodcastTurn === idx;
        return `
          <div class="pod-bubble ${isSpeaking ? 'speaking' : ''}" role="button" tabindex="0" data-fid="${fid}" data-turn="${idx}" onclick="playPodcast(${fid}, ${idx})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();playPodcast(${fid}, ${idx});}" title="Klik untuk mainkan dari giliran ini">
            <div class="pod-speaker ${spClass}" data-role="${escapeHtml(turn.role)}">${isSpeaking ? '🔊 SEDANG BERCAKAP • ' : ''}${escapeHtml(turn.role)}</div>
            <div class="ms-text" style="font-size:0.94rem;">${turn.text}</div>
          </div>
        `;
      }).join('');

      const trackOpts = NASYID_TRACKS.map(tr =>
        `<option value="${tr.id}" ${tr.id === selectedNasyidTrack ? 'selected' : ''}>${escapeHtml(tr.shortLabel)}</option>`
      ).join('');

      drawerHtml = `
        <div class="podcast-drawer">
          <div class="podcast-controls">
            <button class="pod-ctrl-btn" onclick="playPodcast(${fid}, 0)">▶ Mainkan Podcast 2 Watak (${pod.duration_est})</button>
            <button class="pod-ctrl-btn stop" onclick="stopPodcast()">⏹ Henti Audio</button>
            <button class="pod-ctrl-btn pod-bg-btn ${isBgPlaying ? 'bg-active' : ''}" style="background:var(--primary-mid);" onclick="togglePodcastBgMusic()">${isBgPlaying ? '⏸ Henti Latar Nasyid' : '🎵 Latar Nasyid Music Box'}</button>
            <select class="nasyid-track-select" aria-label="Pilih muzik latar podcast" onchange="selectNasyidTrack(this.value)">${trackOpts}</select>
            ${voiceBannerHtml}
          </div>
          ${bubblesHtml}
        </div>
      `;
    }

    return `
      <div class="podcast-bar">
        <div style="font-size:0.88rem;font-weight:700;color:var(--primary);">
          🎙️ ${pod.title}
        </div>
        <button class="podcast-toggle-btn ${isOpen ? 'active' : ''}" onclick="togglePodcast(${fid})">
          ${isOpen ? '▲ Tutup Podcast Fasal ' + fid : '🎧 Dengar Podcast (Ustaz Hafiz & Ustaz Irfan)'}
        </button>
      </div>
      ${drawerHtml}
    `;
  };

  // --- Ruang Muhasabah & 3 Pilihan Music Box Bebas Hak Cipta ---
  const NASYID_TRACKS = [
    { id: 'hijaz', shortLabel: '🎵 Nasyid Hijaz Asal', src: 'media/nasyid-music-box.mp3' },
    { id: 'syahdu', shortLabel: '🌙 Gema Munajat (Tadabbur)', src: 'media/syahdu-tadabbur.mp3' },
    { id: 'ukhuwwah', shortLabel: '✨ Serambi Ukhuwwah (Podcast)', src: 'media/ukhuwwah-tenang.mp3' },
    { id: 'baqarah', shortLabel: '📖 Surah al-Baqarah (25m · Mishary)', src: 'media/surah-al-baqarah-25m.mp3' }
  ];
  let selectedNasyidTrack = safeGetStorage('sd_nasyid_track', 'hijaz');
  if (!NASYID_TRACKS.some(t => t.id === selectedNasyidTrack)) selectedNasyidTrack = 'hijaz';

  function getTrackObj(trackId) {
    return NASYID_TRACKS.find(t => t.id === trackId) || NASYID_TRACKS[0];
  }

  function syncTrackSelectors() {
    document.querySelectorAll('.nasyid-track-select').forEach(sel => {
      if (sel.value !== selectedNasyidTrack) sel.value = selectedNasyidTrack;
    });
  }

  window.selectNasyidTrack = function (trackId) {
    const tr = getTrackObj(trackId);
    selectedNasyidTrack = tr.id;
    safeSetStorage('sd_nasyid_track', tr.id);
    syncTrackSelectors();

    const aud = document.getElementById('nasyidAudio');
    const vid = document.getElementById('muhasabahVideo');
    if (!aud) return;
    const wasPlaying = !aud.paused;
    const prevMode = nasyidMode;
    aud.pause();
    aud.src = tr.src;
    if (typeof aud.load === 'function') aud.load();
    applyNasyidVolume();
    if (wasPlaying) {
      nasyidMode = prevMode === 'idle' ? 'podcast-bg' : prevMode;
      aud.loop = (nasyidMode === 'podcast-bg');
      if (nasyidMode === 'muhasabah' && vid) {
        vid.currentTime = 0;
        vid.play().catch(() => {});
      }
      aud.play().catch(() => {});
    }
    updatePodcastBgButtons();
  };

  function applyNasyidVolume() {
    const aud = document.getElementById('nasyidAudio');
    const slider = document.getElementById('nasyidVol');
    const lbl = document.getElementById('nasyidVolLabel');
    const effectiveVol = (podcastPlaying || activeBaitSpeech || nasyidMode === 'podcast-bg')
      ? Math.min(userNasyidVol, 0.22)
      : userNasyidVol;
    if (aud) aud.volume = effectiveVol;
    if (slider && Math.abs(parseFloat(slider.value) - userNasyidVol) > 0.001) {
      slider.value = userNasyidVol.toFixed(2);
    }
    if (lbl) lbl.textContent = Math.round(userNasyidVol * 100) + '%';
  }

  function updatePodcastBgButtons() {
    const aud = document.getElementById('nasyidAudio');
    const isBgPlaying = !!(aud && !aud.paused && nasyidMode === 'podcast-bg');
    document.querySelectorAll('.pod-bg-btn').forEach(btn => {
      btn.classList.toggle('bg-active', isBgPlaying);
      btn.textContent = isBgPlaying ? '⏸ Henti Latar Nasyid' : '🎵 Latar Nasyid Music Box';
    });
  }

  window.setNasyidVolume = function (val) {
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed)) {
      userNasyidVol = Math.min(1, Math.max(0, parsed));
      safeSetStorage('sd_nasyid_vol', userNasyidVol.toFixed(2));
    }
    applyNasyidVolume();
  };

  window.playMuhasabahMedia = function () {
    const vid = document.getElementById('muhasabahVideo');
    const aud = document.getElementById('nasyidAudio');
    nasyidMode = 'muhasabah';
    if (aud) {
      aud.loop = false;
      applyNasyidVolume();
      if (vid && Math.abs(aud.currentTime - vid.currentTime) > 0.4) {
        aud.currentTime = vid.currentTime;
      }
      aud.play().catch(() => {});
    }
    if (vid) {
      vid.loop = true;
      vid.play().catch(() => {});
    }
    updatePodcastBgButtons();
  };

  window.pauseMuhasabahMedia = function () {
    const vid = document.getElementById('muhasabahVideo');
    const aud = document.getElementById('nasyidAudio');
    if (vid) vid.pause();
    if (aud) aud.pause();
    nasyidMode = 'idle';
    updatePodcastBgButtons();
  };

  window.stopMuhasabahMedia = function () {
    const vid = document.getElementById('muhasabahVideo');
    const aud = document.getElementById('nasyidAudio');
    if (vid) { vid.pause(); vid.currentTime = 0; }
    if (aud) { aud.pause(); aud.currentTime = 0; aud.loop = false; }
    nasyidMode = 'idle';
    updatePodcastBgButtons();
  };

  window.togglePodcastBgMusic = function () {
    const aud = document.getElementById('nasyidAudio');
    const vid = document.getElementById('muhasabahVideo');
    if (!aud) return;
    if (aud.paused || nasyidMode !== 'podcast-bg') {
      if (vid && !vid.paused) vid.pause();
      nasyidMode = 'podcast-bg';
      aud.loop = true;
      applyNasyidVolume();
      aud.play().catch(() => {});
    } else {
      aud.pause();
      nasyidMode = 'idle';
    }
    updatePodcastBgButtons();
  };

  (function initMuhasabahSync() {
    const vid = document.getElementById('muhasabahVideo');
    const aud = document.getElementById('nasyidAudio');
    if (!vid || !aud) return;
    const initialTrack = getTrackObj(selectedNasyidTrack);
    if (initialTrack.id !== 'hijaz') {
      aud.src = initialTrack.src;
      if (typeof aud.load === 'function') aud.load();
    }
    syncTrackSelectors();
    applyNasyidVolume();

    vid.addEventListener('click', () => {
      if (aud.paused || nasyidMode !== 'muhasabah') {
        window.playMuhasabahMedia();
      } else {
        window.pauseMuhasabahMedia();
      }
    });

    aud.addEventListener('play', () => {
      if (activeTab === 'muhasabah' && nasyidMode !== 'podcast-bg') {
        nasyidMode = 'muhasabah';
        aud.loop = false;
        applyNasyidVolume();
        vid.loop = true;
        const target = vid.duration ? (aud.currentTime % vid.duration) : aud.currentTime;
        if (Math.abs(vid.currentTime - target) > 0.5) vid.currentTime = target;
        vid.play().catch(() => {});
      }
      updatePodcastBgButtons();
    });

    aud.addEventListener('pause', () => {
      if (!vid.paused) vid.pause();
      if (nasyidMode === 'podcast-bg') nasyidMode = 'idle';
      updatePodcastBgButtons();
    });

    aud.addEventListener('seeked', () => {
      if (activeTab === 'muhasabah' && nasyidMode !== 'podcast-bg') {
        vid.currentTime = vid.duration ? (aud.currentTime % vid.duration) : aud.currentTime;
      }
    });

    aud.addEventListener('ended', () => {
      if (nasyidMode !== 'podcast-bg') {
        vid.pause();
        vid.currentTime = 0;
        nasyidMode = 'idle';
      }
      updatePodcastBgButtons();
    });
  })();

  let toastHideTimer = null;
  function showToast(msg) {
    const toast = document.getElementById('toastNotice');
    const msgEl = document.getElementById('toastMsg');
    if (!toast || !msgEl) return;
    msgEl.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastHideTimer);
    toastHideTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  }

  function enableCopyProtection() {
    const isEditableTarget = (target) =>
      target instanceof Element &&
      Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));

    const protectedMsg = 'Kandungan dilindungi. Sila baca secara terus dalam aplikasi 📖';

    ['copy', 'cut', 'contextmenu', 'dragstart'].forEach((evt) => {
      document.addEventListener(evt, (e) => {
        if (isEditableTarget(e.target)) return;
        e.preventDefault();
        if (evt === 'copy' || evt === 'cut' || evt === 'contextmenu') {
          showToast(protectedMsg);
        }
      });
    });

    document.addEventListener('selectstart', (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    });

    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = String(e.key || '').toLowerCase();
      if (['c', 'x', 'a', 's', 'u'].includes(key)) {
        if ((key === 'c' || key === 'x' || key === 'a') && isEditableTarget(e.target)) {
          return;
        }
        e.preventDefault();
        showToast(protectedMsg);
      }
    });
  }

  enableCopyProtection();
  applyScale();
  applyAppModeUi();
  renderAll();

  // Sokongan butang pemasangan PWA
  let deferredInstallPrompt = null;
  const btnInstallPwa = document.getElementById('btnInstallPwa');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (btnInstallPwa) btnInstallPwa.classList.remove('hidden');
  });
  if (btnInstallPwa) {
    btnInstallPwa.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try { await deferredInstallPrompt.userChoice; } catch (_) {}
      deferredInstallPrompt = null;
      btnInstallPwa.classList.add('hidden');
    });
  }
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (btnInstallPwa) btnInstallPwa.classList.add('hidden');
  });

  if ('serviceWorker' in navigator) {
    let swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (swReloaded) return;
      swReloaded = true;
      window.location.reload();
    });
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      if (reg && typeof reg.update === 'function') reg.update().catch(() => {});
    }).catch(() => {});
  }
})();
