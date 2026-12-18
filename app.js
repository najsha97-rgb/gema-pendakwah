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
  let fasalQuizAnswers = safeGetJson('sd_fasal_quiz_v2', {});
  let fasalQuizGroup = safeGetStorage('sd_fasal_quiz_group_v1', 'f1') || 'f1';
  let fasalQuizShowQuestions = false;
  let fasalQuizRevealSchema = false;
  let fasalReaderSchema = false;
  let fasalInlineExpanded = {};
  let fqMatchDraft = {};
  let fqTfDraft = {};
  let fqMultiDraft = {};
  let fqFillDraft = {};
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
      arBar.innerHTML = `<span style="color:var(--accent);font-weight:600;">ℹ️ Tip Audio Arab: Guna pelayar <strong>Chrome</strong>, <strong>Firefox</strong> atau <strong>Edge</strong> (elak <em>Samsung / Mi Browser</em>) &amp; pasang pek <em>Arabic</em> di Tetapan TTS telefon.</span>`;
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
  const R2_AUDIO_BASE = 'https://pub-b787df2470f24616a37ee7897414a45b.r2.dev/11-sudah-al-daiyah';
  let r2AudioKeys = new Set();
  let arAudioEl = null;

  async function loadR2AudioManifest() {
    try {
      const resp = await fetch(`${R2_AUDIO_BASE}/manifest.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) return;
      const payload = await resp.json();
      if (payload && Array.isArray(payload.keys)) {
        r2AudioKeys = new Set(payload.keys);
        renderArabicVoiceBar();
      }
    } catch (_) {}
  }

  function stopArAudioEl() {
    if (arAudioEl) {
      arAudioEl.onended = null;
      arAudioEl.onerror = null;
      arAudioEl.pause();
      try { arAudioEl.currentTime = 0; } catch (_) {}
    }
  }

  window.speakBait = function (num, rate) {
    const b = DATA.baits.find(x => x.num === num);
    if (!b) return;
    const key = `bait-${num}`;
    const hasR2 = r2AudioKeys.has(key);
    if (!hasR2 && !('speechSynthesis' in window)) {
      alert('Pelayar anda tidak menyokong sintesis suara terbina dalam. Sila gunakan Chrome atau Edge terkini.');
      return;
    }
    const arVoice = pickBestArabicVoice();
    if (podcastPlaying) window.stopPodcast();
    stopBmAudioEl();
    stopArAudioEl();
    const mySession = ++ttsSessionId;
    const synth = ('speechSynthesis' in window) ? window.speechSynthesis : null;
    const wasBusy = synth ? (synth.speaking || synth.pending) : false;
    if (synth) {
      try { synth.cancel(); } catch (_) {}
      try { if (synth.paused) synth.resume(); } catch (_) {}
    }

    const chosenRate = rate || 0.86;
    const kind = chosenRate <= 0.7 ? 'ar-slow' : 'ar-normal';
    const isOnlineNeural = !!(arVoice && /online|natural/i.test(arVoice.name || ''));
    const spokenText = cleanTtsArabic(b.sadr_ar + ' ، ' + b.ajuz_ar, isOnlineNeural);

    activeBaitSpeech = { num, kind };
    updateBaitAudioButtons();

    if (hasR2 && typeof Audio !== 'undefined') {
      if (!arAudioEl) arAudioEl = new Audio();
      arAudioEl.src = `${R2_AUDIO_BASE}/${encodeURIComponent(key)}.mp3`;
      arAudioEl.playbackRate = chosenRate <= 0.7 ? 0.78 : 0.96;
      arAudioEl.onended = () => {
        if (mySession === ttsSessionId && activeBaitSpeech && activeBaitSpeech.num === num && activeBaitSpeech.kind === kind) {
          activeBaitSpeech = null;
          updateBaitAudioButtons();
        }
      };
      arAudioEl.onerror = () => {
        if (mySession !== ttsSessionId) return;
        if (synth) {
          startSpeak();
        } else {
          if (typeof showToast === 'function') showToast('Gagal memuat audio Arab dari R2 — semak sambungan internet.');
          if (activeBaitSpeech && activeBaitSpeech.num === num && activeBaitSpeech.kind === kind) {
            activeBaitSpeech = null;
            updateBaitAudioButtons();
          }
        }
      };
      const p = arAudioEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => { if (arAudioEl.onerror) arAudioEl.onerror(); });
      }
      return;
    }

    const startSpeak = () => {
      if (mySession !== ttsSessionId || !synth) return;
      const utter = new SpeechSynthesisUtterance(spokenText);
      currentArabicUtterance = utter;
      if (arVoice) utter.voice = arVoice;
      utter.lang = (arVoice && arVoice.lang) ? arVoice.lang : 'ar-SA';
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
        if (typeof showToast === 'function') showToast('Suara Arab gagal dimainkan. Guna Chrome, Firefox atau Edge (elak Samsung/Mi Browser) & pasang pek Arabic di Tetapan TTS telefon.');
        if (activeBaitSpeech && activeBaitSpeech.num === num && activeBaitSpeech.kind === kind) {
          activeBaitSpeech = null;
          updateBaitAudioButtons();
        }
      };
      try { if (synth.paused) synth.resume(); } catch (_) {}
      synth.speak(utter);
    };

    if (wasBusy) { setTimeout(startSpeak, 60); } else { startSpeak(); }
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
    stopArAudioEl();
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
    ttsSessionId++;
    activeBaitSpeech = null;
    stopBmAudioEl();
    stopArAudioEl();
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
    document.querySelectorAll('.drawer-fasal-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.fid === fasalSelect.value);
    });
  }

  function syncDrawerTabs() {
    document.querySelectorAll('.drawer-tab-btn').forEach(b => {
      const on = b.dataset.tab === activeTab;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
  }

  function populateDrawerFasals() {
    const host = document.getElementById('drawerFasalList');
    if (!host) return;
    const btns = [`<button type="button" class="drawer-fasal-btn${fasalSelect.value === 'all' ? ' active' : ''}" data-fid="all">Semua Fasal (Bait 1 – 106)</button>`];
    (DATA.fasal || DATA.fasals || []).forEach(f => {
      btns.push(`<button type="button" class="drawer-fasal-btn${fasalSelect.value === String(f.id) ? ' active' : ''}" data-fid="${f.id}">Fasal ${f.id} (${f.start}–${f.end})</button>`);
    });
    host.innerHTML = btns.join('');
    host.querySelectorAll('.drawer-fasal-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const baitsTabBtn = document.querySelector('.tab-btn[data-tab="baits"]');
        if (activeTab !== 'baits' && baitsTabBtn) baitsTabBtn.click();
        fasalSelect.value = btn.dataset.fid;
        slideIndex = 0;
        updatePills();
        renderBaits();
        closeNavDrawer(false);
        scrollToBaitsContent('smooth');
      });
    });
  }

  const mobileMq = window.matchMedia('(max-width: 1024px)');
  function setOutsideDrawerInert(isInert) {
    ['header.topbar', 'nav.nav-tabs', 'main.container'].forEach(sel => {
      const el = document.querySelector(sel);
      if (el) el.inert = isInert;
    });
  }
  function openNavDrawer() {
    const dr = document.getElementById('mobileNavDrawer');
    const bd = document.getElementById('drawerBackdrop');
    const hdrBtn = document.getElementById('headerMenuBtn');
    const closeBtn = document.getElementById('closeDrawerBtn');
    if (!dr || !bd) return;
    dr.inert = false;
    dr.classList.add('open');
    dr.setAttribute('role', 'dialog');
    dr.setAttribute('aria-modal', 'true');
    bd.classList.remove('hidden');
    setOutsideDrawerInert(true);
    document.body.classList.add('drawer-open');
    if (hdrBtn) hdrBtn.setAttribute('aria-expanded', 'true');
    if (closeBtn) closeBtn.focus();
  }
  function closeNavDrawer(restoreFocus = true) {
    const dr = document.getElementById('mobileNavDrawer');
    const bd = document.getElementById('drawerBackdrop');
    const hdrBtn = document.getElementById('headerMenuBtn');
    if (!dr || !bd) return;
    const wasOpen = dr.classList.contains('open');
    dr.classList.remove('open');
    dr.removeAttribute('aria-modal');
    bd.classList.add('hidden');
    setOutsideDrawerInert(false);
    document.body.classList.remove('drawer-open');
    if (mobileMq.matches) dr.inert = true;
    if (hdrBtn) hdrBtn.setAttribute('aria-expanded', 'false');
    if (wasOpen && restoreFocus && hdrBtn && mobileMq.matches) hdrBtn.focus();
  }
  function setupDrawerControls() {
    const dr = document.getElementById('mobileNavDrawer');
    if (dr && mobileMq.matches) dr.inert = true;
    document.getElementById('headerMenuBtn')?.addEventListener('click', () => {
      if (dr?.classList.contains('open')) closeNavDrawer(true);
      else openNavDrawer();
    });
    document.getElementById('closeDrawerBtn')?.addEventListener('click', () => closeNavDrawer(true));
    document.getElementById('drawerBackdrop')?.addEventListener('click', () => closeNavDrawer(true));
    document.querySelectorAll('.drawer-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = document.querySelector(`.tab-btn[data-tab="${btn.dataset.tab}"]`);
        closeNavDrawer(false);
        if (target) target.click();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && dr?.classList.contains('open')) closeNavDrawer(true);
    });
    if (dr) {
      let sx = 0, sy = 0, tr = false;
      dr.addEventListener('touchstart', e => {
        if (!mobileMq.matches || !dr.classList.contains('open') || e.touches.length !== 1) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; tr = true;
      }, { passive: true });
      dr.addEventListener('touchend', e => {
        if (!tr || e.changedTouches.length !== 1) return;
        tr = false;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        if (dx < -56 && Math.abs(dx) > Math.abs(dy) * 1.4) closeNavDrawer(true);
      }, { passive: true });
    }
    const syncInert = () => { if (dr) dr.inert = mobileMq.matches && !dr.classList.contains('open'); };
    if (mobileMq.addEventListener) mobileMq.addEventListener('change', syncInert);
    populateDrawerFasals();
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
      document.getElementById('sec-quiz')?.classList.toggle('hidden', activeTab !== 'quiz');
      document.getElementById('sec-pbi')?.classList.toggle('hidden', activeTab !== 'pbi');
      document.getElementById('sec-pdp').classList.toggle('hidden', activeTab !== 'pdp');
      syncDrawerTabs();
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
          <div class="col-label">Penutup Buku (Khātimah)</div>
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
          <div class="col-label">Nota Bahasa Tajuk Buku (al-Qāmūs al-Muḥīṭ)</div>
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
        ${fObj && b.num === fObj.end ? renderFasalEndQuizSection(b.fasal, true) : ''}
        <div class="slide-nav slide-nav-bottom">
          <button class="slide-btn" onclick="stepSlide(-1)" ${slideIndex === 0 ? 'disabled' : ''}>← Sebelumnya</button>
          <button class="btn panel-home-btn" type="button" data-home-frontpage="true" title="Kembali ke Paparan Utama">🏠 Home</button>
          <button class="slide-btn" onclick="stepSlide(1)" ${slideIndex >= currentFiltered.length - 1 ? 'disabled' : ''}>Seterusnya →</button>
        </div>
      `;
      bindBaitsEndQuizEvents(container);
      updatePodcastBgButtons();
      syncTrackSelectors();
      return;
    }

    let html = '';
    let lastFasal = null;
    currentFiltered.forEach((b, idx) => {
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
      const nextB = currentFiltered[idx + 1];
      const fObjEnd = DATA.fasal.find(x => x.id === b.fasal);
      const isFasalEndBait = !query && activeTab === 'baits' && fObjEnd && (b.num === fObjEnd.end || !nextB || nextB.fasal !== b.fasal);
      if (isFasalEndBait) {
        html += renderFasalEndQuizSection(b.fasal, fasalVal !== 'all' || !!fasalInlineExpanded[b.fasal]);
      }
    });
    container.innerHTML = html;
    bindBaitsEndQuizEvents(container);
    updatePodcastBgButtons();
    syncTrackSelectors();
  }

  function renderAll() {
    renderMaghza();
    renderMuqaddimah();
    renderBaits();
    renderFasalQuiz();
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
    setTimeout(renderArabicVoiceBar, 350);
    setTimeout(renderArabicVoiceBar, 1200);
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
        if (evt === 'dragstart' && e.target instanceof Element && e.target.closest('[draggable="true"]')) return;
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

  // ===== KUIZ FASAL (70 SOALAN · 5 JENIS, PAPAN SKOR & SKEMA BERKUNCI) =====
  const FASAL_QUIZ_GROUPS = (DATA.fasal || []).map(f => ({
    id: `f${f.id}`,
    fasalId: f.id,
    short: `Fasal ${f.id} (Bait ${f.start}–${f.end})`,
    label: f.title_ms,
  }));

  function persistFasalQuizAnswers() {
    safeSetJson('sd_fasal_quiz_v2', fasalQuizAnswers);
  }

  function isFqAnswered(item, val) {
    if (!item) return false;
    if (item.type === 'match') return val && Array.isArray(val.slots) && val.slots.length === (item.pairs || []).length && val.slots.every(s => typeof s === 'string' && s.length > 0);
    if (item.type === 'tf') return val && Array.isArray(val.choices) && val.choices.length === (item.statements || []).length && val.choices.every(c => typeof c === 'boolean');
    if (item.type === 'multi') return val && Array.isArray(val.selected) && val.selected.length > 0;
    if (item.type === 'fill') return val && Array.isArray(val.choices) && val.choices.length === (item.blanks || []).length && val.choices.every(c => typeof c === 'number' && c >= 0);
    return typeof val === 'number';
  }

  function isFqCorrect(item, val) {
    if (!isFqAnswered(item, val)) return false;
    if (item.type === 'match') return (item.pairs || []).length > 0 && item.pairs.every((p, i) => val.slots[i] === p.match);
    if (item.type === 'tf') return (item.statements || []).length > 0 && item.statements.every((s, i) => val.choices[i] === s.answer);
    if (item.type === 'multi') {
      const ans = [...(item.answers || [])].sort((a, b) => a - b);
      const sel = [...(val.selected || [])].sort((a, b) => a - b);
      return ans.length > 0 && sel.length === ans.length && ans.every((v, i) => sel[i] === v);
    }
    if (item.type === 'fill') return (item.blanks || []).length > 0 && item.blanks.every((b, i) => val.choices[i] === b.answer);
    return val === item.answer;
  }

  function getIndexedFqItems(groupId = 'all') {
    const out = [];
    (DATA.fasalQuiz || []).forEach((q, qi) => {
      if (groupId !== 'all' && q.chapterGroup !== groupId) return;
      out.push({ ...q, qi });
    });
    return out;
  }

  function computeFqGrade(pct, answered) {
    if (!answered) return { label: 'Belum Dimulakan', cls: 'grade-muted' };
    if (pct >= 90) return { label: 'Mumtaz (Cemerlang)', cls: 'grade-emerald' };
    if (pct >= 75) return { label: 'Jayyid Jiddan (Sangat Baik)', cls: 'grade-gold' };
    if (pct >= 60) return { label: 'Jayyid (Baik)', cls: 'grade-blue' };
    return { label: 'Perlu Ulang Kaji', cls: 'grade-rose' };
  }

  function computeFqStats(items) {
    const total = items.length;
    let answered = 0;
    let correct = 0;
    items.forEach(item => {
      const val = fasalQuizAnswers[item.qi];
      if (isFqAnswered(item, val)) {
        answered++;
        if (isFqCorrect(item, val)) correct++;
      }
    });
    const pct = total ? Math.round((correct / total) * 100) : 0;
    const progressPct = total ? Math.round((answered / total) * 100) : 0;
    return { total, answered, correct, pct, progressPct, grade: computeFqGrade(pct, answered) };
  }

  function getFqTypeLabel(item) {
    if (item.type === 'match') return { text: 'Padanan A ↔ B', cls: 'is-match' };
    if (item.type === 'tf') return { text: 'Betul / Salah', cls: 'is-tf' };
    if (item.type === 'multi') return { text: 'MCQ · Multi Jawapan', cls: 'is-multi' };
    if (item.type === 'fill') return { text: 'Isi Tempat Kosong', cls: 'is-fill' };
    return { text: 'MCQ · Jawapan Tunggal', cls: '' };
  }

  function getFqMatchBankChoices(item) {
    const pairs = Array.isArray(item.pairs) ? item.pairs : [];
    const list = pairs.map(p => p.match);
    if (list.length <= 1) return list;
    let seed = (item.qi + 1) * 2654435761;
    const shuffled = [...list];
    for (let i = shuffled.length - 1; i > 0; i--) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const j = seed % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.every((v, idx) => v === list[idx])) shuffled.push(shuffled.shift());
    return shuffled;
  }

  function getFqMatchDraft(item) {
    const pairs = Array.isArray(item.pairs) ? item.pairs : [];
    const saved = fasalQuizAnswers[item.qi];
    if (isFqAnswered(item, saved)) return { slots: [...saved.slots], selectedChoice: null, locked: true };
    if (!fqMatchDraft[item.qi] || !Array.isArray(fqMatchDraft[item.qi].slots)) {
      fqMatchDraft[item.qi] = { slots: new Array(pairs.length).fill(null), selectedChoice: null };
    }
    return { slots: fqMatchDraft[item.qi].slots, selectedChoice: fqMatchDraft[item.qi].selectedChoice || null, locked: false };
  }

  function getFqTfDraft(item) {
    const stmts = Array.isArray(item.statements) ? item.statements : [];
    const saved = fasalQuizAnswers[item.qi];
    if (isFqAnswered(item, saved)) return { choices: [...saved.choices], locked: true };
    if (!fqTfDraft[item.qi] || !Array.isArray(fqTfDraft[item.qi].choices)) {
      fqTfDraft[item.qi] = { choices: new Array(stmts.length).fill(null) };
    }
    return { choices: fqTfDraft[item.qi].choices, locked: false };
  }

  function getFqMultiDraft(item) {
    const saved = fasalQuizAnswers[item.qi];
    if (isFqAnswered(item, saved)) return { selected: [...saved.selected], locked: true };
    if (!fqMultiDraft[item.qi] || !Array.isArray(fqMultiDraft[item.qi].selected)) {
      fqMultiDraft[item.qi] = { selected: [] };
    }
    return { selected: fqMultiDraft[item.qi].selected, locked: false };
  }

  function getFqFillDraft(item) {
    const blanks = Array.isArray(item.blanks) ? item.blanks : [];
    const saved = fasalQuizAnswers[item.qi];
    if (isFqAnswered(item, saved)) return { choices: [...saved.choices], locked: true };
    if (!fqFillDraft[item.qi] || !Array.isArray(fqFillDraft[item.qi].choices)) {
      fqFillDraft[item.qi] = { choices: new Array(blanks.length).fill(null) };
    }
    return { choices: fqFillDraft[item.qi].choices, locked: false };
  }

  function renderFqMatchBody(item, revealSchema) {
    const pairs = Array.isArray(item.pairs) ? item.pairs : [];
    const draft = getFqMatchDraft(item);
    const answered = draft.locked;
    const currentSlots = draft.slots;
    const selectedChoice = draft.selectedChoice;
    const placedSet = new Set(currentSlots.filter(Boolean));
    const bankChoices = getFqMatchBankChoices(item).filter(ch => !placedSet.has(ch));
    const filledCount = currentSlots.filter(Boolean).length;

    const bankHtml = answered
      ? '<div class="quiz-bank-done">Padanan telah disemak dan dinilai.</div>'
      : (bankChoices.length
          ? `<div class="quiz-chip-list">
              ${bankChoices.map(ch => {
                const isSel = selectedChoice === ch;
                return `
                  <button type="button" class="quiz-chip ${isSel ? 'is-selected' : ''}" draggable="true" data-match-chip="true" data-qi="${item.qi}" data-choice="${escapeHtml(ch)}" aria-pressed="${isSel ? 'true' : 'false'}">
                    <span>⋮⋮</span>
                    <span>${escapeHtml(ch)}</span>
                  </button>
                `;
              }).join('')}
            </div>`
          : '<div class="quiz-bank-done">Semua jawapan Kotak A telah ditempatkan ke Kotak B. Tekan <strong>Semak Padanan</strong>.</div>');

    const rowsHtml = pairs.map((pair, pi) => {
      const placed = currentSlots[pi] || null;
      const isRowOk = answered && placed === pair.match;
      const isRowErr = answered && placed !== pair.match;
      const rowCls = isRowOk ? 'is-row-ok' : (isRowErr ? 'is-row-err' : '');
      const slotInner = placed
        ? `<button type="button" class="quiz-placed-chip ${isRowOk ? 'is-ok' : (isRowErr ? 'is-err' : '')}" ${answered ? 'disabled' : 'draggable="true"'} data-match-placed="true" data-qi="${item.qi}" data-slot="${pi}" data-choice="${escapeHtml(placed)}">
             <span>${escapeHtml(placed)}</span>
             ${!answered ? '<span aria-hidden="true">✕</span>' : ''}
           </button>`
        : `<button type="button" class="quiz-slot-empty-btn ${selectedChoice ? 'is-awaiting' : ''}" ${answered ? 'disabled' : ''} data-match-slot-btn="true" data-qi="${item.qi}" data-slot="${pi}">
             ${selectedChoice ? 'Klik untuk letak jawapan terpilih di sini' : 'Klik pilihan Kotak A dahulu atau seret ke sini'}
           </button>`;
      const rowFix = (isRowErr || (!answered && revealSchema))
        ? `<div class="quiz-match-fix"><strong>Jawapan tepat:</strong> ${escapeHtml(pair.match)}</div>`
        : (isRowOk ? '<div class="quiz-match-ok-tag">✓ Padanan Tepat</div>' : '');

      return `
        <div class="quiz-match-row ${rowCls}">
          <div class="quiz-match-prompt"><span class="quiz-match-num">${pi + 1}.</span><span>${escapeHtml(pair.prompt)}</span></div>
          <div class="quiz-match-slot" data-match-dropzone="true" data-qi="${item.qi}" data-slot="${pi}">${slotInner}</div>
          ${rowFix}
        </div>
      `;
    }).join('');

    const actionHtml = !answered
      ? `<div class="quiz-match-actions">
          <button type="button" class="fq-btn primary" data-match-submit="${item.qi}" ${filledCount < pairs.length ? 'disabled' : ''}>Semak Padanan (${filledCount}/${pairs.length})</button>
          <button type="button" class="fq-btn" data-match-clear="${item.qi}" ${filledCount === 0 && !selectedChoice ? 'disabled' : ''}>Kosongkan</button>
        </div>`
      : '';

    const schemaPreview = (!answered && revealSchema)
      ? `<div class="quiz-exp schema-preview"><strong>Skema Jawapan Padanan:</strong><ol class="quiz-match-schema-list">${pairs.map(p => `<li><strong>${escapeHtml(p.prompt)}</strong> → ${escapeHtml(p.match)}</li>`).join('')}</ol><div style="margin-top:6px;">${escapeHtml(item.explain || '')}</div></div>`
      : '';

    return `
      <div class="quiz-match-board" data-match-qi="${item.qi}">
        <p class="quiz-match-hint">Klik jawapan di <strong>Kotak A</strong> kemudian klik petak padanan di <strong>Kotak B</strong> (atau seret terus).</p>
        <div class="quiz-match-columns">
          <div class="quiz-match-col" data-match-bank="${item.qi}">
            <div class="quiz-match-col-head">Kotak A · Pilihan (${bankChoices.length} tinggal)</div>
            ${bankHtml}
          </div>
          <div class="quiz-match-col">
            <div class="quiz-match-col-head">Kotak B · Pernyataan (${filledCount}/${pairs.length} diisi)</div>
            <div class="quiz-match-rows">${rowsHtml}</div>
          </div>
        </div>
        ${actionHtml}
        ${schemaPreview}
      </div>
    `;
  }

  function renderFqTfBody(item, revealSchema) {
    const stmts = Array.isArray(item.statements) ? item.statements : [];
    const draft = getFqTfDraft(item);
    const answered = draft.locked;
    const currentChoices = draft.choices;
    const filledCount = currentChoices.filter(c => typeof c === 'boolean').length;

    const rowsHtml = stmts.map((st, ri) => {
      const picked = currentChoices[ri];
      const targetAns = Boolean(st.answer);
      const isRowOk = answered && picked === targetAns;
      const isRowErr = answered && picked !== targetAns;
      const rowCls = isRowOk ? 'is-row-ok' : (isRowErr ? 'is-row-err' : '');
      const mkBtn = (val, label, icon) => {
        const isPicked = picked === val;
        let stateCls = '';
        if (answered) {
          if (val === targetAns) stateCls = 'is-correct';
          else if (isPicked) stateCls = 'is-wrong';
        } else if (isPicked) stateCls = 'is-picked';
        return `<button type="button" class="quiz-tf-btn ${stateCls}" data-tf-pick="true" data-qi="${item.qi}" data-row="${ri}" data-val="${val ? 'true' : 'false'}" aria-pressed="${isPicked ? 'true' : 'false'}" ${answered ? 'disabled' : ''}><span aria-hidden="true">${icon}</span><span>${label}</span></button>`;
      };
      const verdictHtml = (isRowErr || (!answered && revealSchema))
        ? `<div class="quiz-match-fix"><strong>Jawapan tepat:</strong> ${targetAns ? 'BETUL' : 'SALAH'}</div>`
        : (isRowOk ? `<div class="quiz-match-ok-tag">✓ Tepat (${targetAns ? 'Betul' : 'Salah'})</div>` : '');
      return `
        <div class="quiz-tf-row ${rowCls}">
          <div class="quiz-tf-statement"><span class="quiz-match-num">${ri + 1}.</span><span>${escapeHtml(st.text)}</span></div>
          <div class="quiz-tf-controls">
            <div class="quiz-tf-btns" role="group">${mkBtn(true, 'BETUL', '✓')}${mkBtn(false, 'SALAH', '✗')}</div>
            ${verdictHtml}
          </div>
        </div>
      `;
    }).join('');

    const actionHtml = !answered
      ? `<div class="quiz-match-actions">
          <button type="button" class="fq-btn primary" data-tf-submit="${item.qi}" ${filledCount < stmts.length ? 'disabled' : ''}>Semak Jawapan (${filledCount}/${stmts.length})</button>
          <button type="button" class="fq-btn" data-tf-clear="${item.qi}" ${filledCount === 0 ? 'disabled' : ''}>Kosongkan</button>
        </div>`
      : '';

    const schemaPreview = (!answered && revealSchema)
      ? `<div class="quiz-exp schema-preview"><strong>Skema Betul / Salah:</strong><ol class="quiz-match-schema-list">${stmts.map(s => `<li><strong>${s.answer ? 'BETUL' : 'SALAH'}</strong> — ${escapeHtml(s.text)}</li>`).join('')}</ol><div style="margin-top:6px;">${escapeHtml(item.explain || '')}</div></div>`
      : '';

    return `
      <div class="quiz-tf-board" data-tf-qi="${item.qi}">
        <p class="quiz-match-hint">Pilih <strong>BETUL</strong> atau <strong>SALAH</strong> bagi setiap pernyataan, kemudian tekan <strong>Semak Jawapan</strong>.</p>
        <div class="quiz-tf-list">${rowsHtml}</div>
        ${actionHtml}
        ${schemaPreview}
      </div>
    `;
  }

  function renderFqMultiBody(item, revealSchema) {
    const opts = Array.isArray(item.options) ? item.options : [];
    const ansSet = new Set(Array.isArray(item.answers) ? item.answers : []);
    const draft = getFqMultiDraft(item);
    const answered = draft.locked;
    const pickedSet = new Set(draft.selected);

    const optsHtml = opts.map((opt, oi) => {
      const isPicked = pickedSet.has(oi);
      const isTarget = ansSet.has(oi);
      let cls = '';
      if (answered) {
        if (isTarget && isPicked) cls = 'is-correct';
        else if (isTarget && !isPicked) cls = 'is-missed';
        else if (!isTarget && isPicked) cls = 'is-wrong';
      } else if (isPicked) cls = 'is-picked-multi';
      return `
        <button type="button" class="quiz-opt-btn is-multi-opt ${cls}" data-multi-opt="true" data-qi="${item.qi}" data-oi="${oi}" aria-pressed="${isPicked ? 'true' : 'false'}" ${answered ? 'disabled' : ''}>
          <span class="quiz-multi-check" aria-hidden="true">${isPicked ? '☑' : '☐'}</span>
          <span class="quiz-letter">${String.fromCharCode(65 + oi)}.</span>
          <span>${escapeHtml(opt)}</span>
        </button>
      `;
    }).join('');

    const actionHtml = !answered
      ? `<div class="quiz-match-actions">
          <button type="button" class="fq-btn primary" data-multi-submit="${item.qi}" ${pickedSet.size === 0 ? 'disabled' : ''}>Semak Pilihan (${pickedSet.size} dipilih)</button>
          <button type="button" class="fq-btn" data-multi-clear="${item.qi}" ${pickedSet.size === 0 ? 'disabled' : ''}>Kosongkan</button>
        </div>`
      : '';

    const ansLetters = [...ansSet].sort((a, b) => a - b).map(i => String.fromCharCode(65 + i)).join(', ');
    const schemaPreview = (!answered && revealSchema)
      ? `<div class="quiz-exp schema-preview"><strong>Skema Jawapan (${ansLetters}):</strong> ${escapeHtml(item.explain || '')}</div>`
      : '';

    return `
      <div class="quiz-multi-board">
        <p class="quiz-multi-hint">Tanda <strong>semua</strong> pilihan jawapan yang betul, kemudian tekan <strong>Semak Pilihan</strong>.</p>
        <div class="quiz-opts">${optsHtml}</div>
        ${actionHtml}
        ${schemaPreview}
      </div>
    `;
  }

  function renderFqFillBody(item, revealSchema) {
    const blanks = Array.isArray(item.blanks) ? item.blanks : [];
    const draft = getFqFillDraft(item);
    const answered = draft.locked;
    const choices = draft.choices;
    const filledCount = choices.filter(c => typeof c === 'number' && c >= 0).length;

    let passageHtml = escapeHtml(item.template || '');
    passageHtml = passageHtml.replace(/\{\{(\d+)\}\}/g, (_, numStr) => {
      const bi = parseInt(numStr, 10);
      const b = blanks[bi];
      if (!b) return '_____';
      const picked = choices[bi];
      const hasPicked = typeof picked === 'number' && picked >= 0;
      const isOk = answered && picked === b.answer;
      const isErr = answered && picked !== b.answer;
      const cls = answered ? (isOk ? 'is-correct' : 'is-wrong') : (hasPicked ? 'is-filled' : '');
      const optTags = (b.options || []).map((optText, oi) =>
        `<option value="${oi}" ${picked === oi ? 'selected' : ''}>${escapeHtml(optText)}</option>`
      ).join('');
      const fixHint = (isErr || (!answered && revealSchema))
        ? `<span class="quiz-fill-fix">✓ <strong>${escapeHtml((b.options || [])[b.answer] || '')}</strong></span>`
        : '';
      return `<span class="quiz-fill-slot-wrap"><select class="quiz-fill-select ${cls}" data-fill-select="true" data-qi="${item.qi}" data-blank="${bi}" aria-label="Tempat kosong ${bi + 1}" ${answered ? 'disabled' : ''}><option value="-1" ${!hasPicked ? 'selected' : ''}>— pilih jawapan —</option>${optTags}</select>${fixHint}</span>`;
    });

    const actionHtml = !answered
      ? `<div class="quiz-match-actions">
          <button type="button" class="fq-btn primary" data-fill-submit="${item.qi}" ${filledCount < blanks.length ? 'disabled' : ''}>Semak Isian (${filledCount}/${blanks.length})</button>
          <button type="button" class="fq-btn" data-fill-clear="${item.qi}" ${filledCount === 0 ? 'disabled' : ''}>Kosongkan</button>
        </div>`
      : '';

    const schemaPreview = (!answered && revealSchema)
      ? `<div class="quiz-exp schema-preview"><strong>Skema Isi Tempat Kosong:</strong> ${blanks.map((b, bi) => `(${bi + 1}) <strong>${escapeHtml((b.options || [])[b.answer] || '')}</strong>`).join(' · ')} — ${escapeHtml(item.explain || '')}</div>`
      : '';

    return `
      <div class="quiz-fill-board" data-fill-qi="${item.qi}">
        <p class="quiz-multi-hint">Pilih jawapan paling tepat pada setiap petak kosong, kemudian tekan <strong>Semak Isian</strong>.</p>
        <div class="quiz-fill-passage">${passageHtml}</div>
        ${actionHtml}
        ${schemaPreview}
      </div>
    `;
  }

  function renderFqCardHtml(item, displayNo, revealSchema) {
    const val = fasalQuizAnswers[item.qi];
    const answered = isFqAnswered(item, val);
    const typeMeta = getFqTypeLabel(item);
    let bodyHtml = '';
    if (item.type === 'match') bodyHtml = renderFqMatchBody(item, revealSchema);
    else if (item.type === 'tf') bodyHtml = renderFqTfBody(item, revealSchema);
    else if (item.type === 'multi') bodyHtml = renderFqMultiBody(item, revealSchema);
    else if (item.type === 'fill') bodyHtml = renderFqFillBody(item, revealSchema);
    else {
      const opts = item.options || [];
      bodyHtml = `
        <div class="quiz-opts">
          ${opts.map((opt, oi) => {
            let cls = 'quiz-opt-btn';
            if (answered) {
              if (oi === item.answer) cls += ' is-correct';
              else if (oi === val) cls += ' is-wrong';
            }
            return `<button type="button" class="${cls}" data-qi="${item.qi}" data-oi="${oi}" ${answered ? 'disabled' : ''}><span class="quiz-letter">${String.fromCharCode(65 + oi)}.</span><span>${escapeHtml(opt)}</span></button>`;
          }).join('')}
        </div>
        ${!answered && revealSchema ? `<div class="quiz-exp schema-preview"><strong>Skema Jawapan (${String.fromCharCode(65 + item.answer)}):</strong> ${escapeHtml(item.explain || '')}</div>` : ''}
      `;
    }

    return `
      <article class="quiz-card">
        <div class="quiz-card-meta">
          <span class="quiz-q-pill">Soalan ${displayNo} · ${escapeHtml(item.subRef || '')}</span>
          <span class="quiz-type-badge ${typeMeta.cls}">${typeMeta.text}</span>
        </div>
        <p class="quiz-q">${escapeHtml(item.q)}</p>
        ${bodyHtml}
        ${answered ? `<div class="quiz-exp"><strong>${isFqCorrect(item, val) ? '✅ Tepat!' : '❌ Kurang tepat.'} Penjelasan Skema:</strong> ${escapeHtml(item.explain || '')}</div>` : ''}
      </article>
    `;
  }

  function renderFqSchemaSheetHtml(items, stats, titleLabel) {
    return `
      <div class="quiz-schema-sheet" role="region" aria-label="Skema Jawapan Lengkap">
        <div class="quiz-schema-sheet-head">
          <h4>Skema Jawapan Rasmi — ${escapeHtml(titleLabel)}</h4>
          <span class="fq-score-pill">${stats.correct} / ${stats.total} Betul (${stats.pct}% · ${escapeHtml(stats.grade.label)})</span>
        </div>
        <div class="quiz-schema-grid">
          ${items.map((item, idx) => {
            const val = fasalQuizAnswers[item.qi];
            const ok = isFqCorrect(item, val);
            let ansSummary = '';
            let kindLabel = '';
            if (item.type === 'match') {
              kindLabel = 'Padanan';
              ansSummary = (item.pairs || []).map((p, pi) => `${pi + 1}) ${p.prompt} → ${p.match}`).join(' | ');
            } else if (item.type === 'tf') {
              kindLabel = 'Betul/Salah';
              ansSummary = (item.statements || []).map((s, si) => `${si + 1}) ${s.answer ? 'BETUL' : 'SALAH'}`).join(' · ');
            } else if (item.type === 'multi') {
              kindLabel = 'Multi';
              const opts = item.options || [];
              ansSummary = [...(item.answers || [])].sort((a, b) => a - b).map(i => `${String.fromCharCode(65 + i)}) ${opts[i] || ''}`).join(' ; ');
            } else if (item.type === 'fill') {
              kindLabel = 'Isian';
              ansSummary = (item.blanks || []).map((b, bi) => `(${bi + 1}) ${(b.options || [])[b.answer] || ''}`).join(' ; ');
            } else {
              kindLabel = String.fromCharCode(65 + item.answer);
              ansSummary = (item.options || [])[item.answer] || '';
            }
            return `
              <div class="quiz-schema-row ${ok ? 'is-ok' : 'is-err'}">
                <div class="qsr-top">
                  <span>S${idx + 1} · ${escapeHtml(item.subRef || '')}</span>
                  <span>${ok ? '✓ Tepat' : '✗ Kurang Tepat'} · ${kindLabel}</span>
                </div>
                <div class="qsr-ans">${escapeHtml(ansSummary)}</div>
                <div class="qsr-exp">${escapeHtml(item.explain || '')}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function openFqLockPopup(items, stats, setTitle, scrollSelector) {
    const body = document.getElementById('quizLockModalBody');
    const modal = document.getElementById('quizLockModal');
    if (!body || !modal) return;
    const remaining = Math.max(0, stats.total - stats.answered);
    const firstUnanswered = items.find(it => !isFqAnswered(it, fasalQuizAnswers[it.qi]));
    const firstUnIdx = firstUnanswered ? items.indexOf(firstUnanswered) + 1 : 1;

    body.innerHTML = `
      <div class="quiz-lock-box">
        <p class="quiz-lock-lead">Lengkapkan kesemua ${stats.total} soalan dalam <em>${escapeHtml(setTitle)}</em> terlebih dahulu untuk membuka Skema Jawapan.</p>
        <p class="quiz-lock-sub">
          Untuk menjaga mutu ulang kaji kendiri, Skema Jawapan dikunci sehingga setiap soalan dijawab.
          Anda kini telah menjawab <strong>${stats.answered} daripada ${stats.total}</strong> soalan — berbaki <strong>${remaining} soalan lagi</strong>.
        </p>
        <div class="quiz-lock-prog">
          Kemajuan Semasa: <strong>${stats.progressPct}%</strong> · Bermula daripada <strong>Soalan ${firstUnIdx}</strong>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
          ${scrollSelector ? '<button type="button" class="fq-btn primary" id="jumpFirstUnansweredBtn">Teruskan Menjawab</button>' : ''}
          <button type="button" class="fq-btn" id="dismissQuizLockBtn">Faham &amp; Tutup</button>
        </div>
      </div>
    `;
    modal.querySelector('#dismissQuizLockBtn')?.addEventListener('click', () => modal.close());
    modal.querySelector('#jumpFirstUnansweredBtn')?.addEventListener('click', () => {
      modal.close();
      const targetEl = document.querySelector(scrollSelector);
      if (targetEl) {
        const cardEl = targetEl.querySelectorAll('.quiz-card')[firstUnIdx - 1];
        (cardEl || targetEl).scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
    modal.showModal();
  }

  function bindFasalQuizInteractiveEvents(rootEl, rerenderFn) {
    if (!rootEl) return;
    const getFqItem = qi => ((DATA.fasalQuiz || [])[qi] ? { ...(DATA.fasalQuiz || [])[qi], qi } : null);

    rootEl.querySelectorAll('.quiz-opt-btn:not(.is-multi-opt)').forEach(btn => {
      btn.addEventListener('click', () => {
        fasalQuizAnswers[Number(btn.dataset.qi)] = Number(btn.dataset.oi);
        persistFasalQuizAnswers();
        rerenderFn();
      });
    });

    rootEl.querySelectorAll('[data-multi-opt]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qi = Number(btn.dataset.qi);
        const oi = Number(btn.dataset.oi);
        const item = getFqItem(qi);
        if (!item || isFqAnswered(item, fasalQuizAnswers[qi])) return;
        const draft = getFqMultiDraft(item);
        const idx = draft.selected.indexOf(oi);
        if (idx >= 0) draft.selected.splice(idx, 1);
        else draft.selected.push(oi);
        fqMultiDraft[qi] = { selected: draft.selected };
        rerenderFn();
      });
    });

    rootEl.querySelectorAll('[data-multi-submit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qi = Number(btn.dataset.multiSubmit);
        const item = getFqItem(qi);
        if (!item) return;
        const draft = getFqMultiDraft(item);
        if (!draft.selected.length) return;
        fasalQuizAnswers[qi] = { selected: [...draft.selected].sort((a, b) => a - b) };
        delete fqMultiDraft[qi];
        persistFasalQuizAnswers();
        rerenderFn();
      });
    });

    rootEl.querySelectorAll('[data-multi-clear]').forEach(btn => {
      btn.addEventListener('click', () => {
        delete fqMultiDraft[Number(btn.dataset.multiClear)];
        rerenderFn();
      });
    });

    rootEl.querySelectorAll('[data-fill-select]').forEach(sel => {
      sel.addEventListener('change', () => {
        const qi = Number(sel.dataset.qi);
        const bi = Number(sel.dataset.blank);
        const item = getFqItem(qi);
        if (!item || isFqAnswered(item, fasalQuizAnswers[qi])) return;
        const draft = getFqFillDraft(item);
        const valNum = Number(sel.value);
        draft.choices[bi] = valNum >= 0 ? valNum : null;
        fqFillDraft[qi] = { choices: draft.choices };
        rerenderFn();
      });
    });

    rootEl.querySelectorAll('[data-fill-submit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qi = Number(btn.dataset.fillSubmit);
        const item = getFqItem(qi);
        if (!item) return;
        const draft = getFqFillDraft(item);
        if (draft.choices.some(c => typeof c !== 'number' || c < 0)) return;
        fasalQuizAnswers[qi] = { choices: [...draft.choices] };
        delete fqFillDraft[qi];
        persistFasalQuizAnswers();
        rerenderFn();
      });
    });

    rootEl.querySelectorAll('[data-fill-clear]').forEach(btn => {
      btn.addEventListener('click', () => {
        delete fqFillDraft[Number(btn.dataset.fillClear)];
        rerenderFn();
      });
    });

    const placeChoiceIntoSlot = (qi, slotIdx, choiceText, fromSlot = null) => {
      const item = getFqItem(qi);
      if (!item || isFqAnswered(item, fasalQuizAnswers[qi])) return;
      const draft = getFqMatchDraft(item);
      const slots = [...draft.slots];
      if (fromSlot !== null && fromSlot !== slotIdx) {
        const existingTarget = slots[slotIdx] || null;
        slots[slotIdx] = choiceText;
        slots[fromSlot] = existingTarget;
      } else {
        const prevIdx = slots.indexOf(choiceText);
        if (prevIdx >= 0) slots[prevIdx] = null;
        slots[slotIdx] = choiceText;
      }
      fqMatchDraft[qi] = { slots, selectedChoice: null };
      rerenderFn();
    };

    rootEl.querySelectorAll('[data-match-chip]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qi = Number(btn.dataset.qi);
        const item = getFqItem(qi);
        if (!item || isFqAnswered(item, fasalQuizAnswers[qi])) return;
        const draft = getFqMatchDraft(item);
        const ch = btn.dataset.choice;
        fqMatchDraft[qi] = { slots: draft.slots, selectedChoice: draft.selectedChoice === ch ? null : ch };
        rerenderFn();
      });
      btn.addEventListener('dragstart', e => {
        const qi = Number(btn.dataset.qi);
        e.dataTransfer?.setData('text/plain', JSON.stringify({ qi, choice: btn.dataset.choice, fromSlot: null }));
      });
    });

    rootEl.querySelectorAll('[data-match-slot-btn]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qi = Number(btn.dataset.qi);
        const slotIdx = Number(btn.dataset.slot);
        const item = getFqItem(qi);
        if (!item || isFqAnswered(item, fasalQuizAnswers[qi])) return;
        const draft = getFqMatchDraft(item);
        if (draft.selectedChoice) {
          placeChoiceIntoSlot(qi, slotIdx, draft.selectedChoice, null);
        } else {
          const bankEl = rootEl.querySelector(`[data-match-bank="${qi}"]`);
          if (bankEl) {
            bankEl.classList.add('is-nudge');
            setTimeout(() => bankEl.classList.remove('is-nudge'), 650);
          }
        }
      });
    });

    rootEl.querySelectorAll('[data-match-placed]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qi = Number(btn.dataset.qi);
        const slotIdx = Number(btn.dataset.slot);
        const item = getFqItem(qi);
        if (!item || isFqAnswered(item, fasalQuizAnswers[qi])) return;
        const draft = getFqMatchDraft(item);
        if (draft.selectedChoice) {
          placeChoiceIntoSlot(qi, slotIdx, draft.selectedChoice, null);
        } else {
          const slots = [...draft.slots];
          slots[slotIdx] = null;
          fqMatchDraft[qi] = { slots, selectedChoice: null };
          rerenderFn();
        }
      });
      btn.addEventListener('dragstart', e => {
        const qi = Number(btn.dataset.qi);
        const slotIdx = Number(btn.dataset.slot);
        e.dataTransfer?.setData('text/plain', JSON.stringify({ qi, choice: btn.dataset.choice, fromSlot: slotIdx }));
      });
    });

    rootEl.querySelectorAll('[data-match-dropzone]').forEach(zone => {
      zone.addEventListener('dragover', e => e.preventDefault());
      zone.addEventListener('drop', e => {
        e.preventDefault();
        try {
          const data = JSON.parse(e.dataTransfer?.getData('text/plain') || '{}');
          const qi = Number(zone.dataset.qi);
          const slotIdx = Number(zone.dataset.slot);
          if (data.qi === qi && typeof data.choice === 'string') {
            placeChoiceIntoSlot(qi, slotIdx, data.choice, typeof data.fromSlot === 'number' ? data.fromSlot : null);
          }
        } catch {}
      });
    });

    rootEl.querySelectorAll('[data-match-submit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qi = Number(btn.dataset.matchSubmit);
        const item = getFqItem(qi);
        if (!item) return;
        const draft = getFqMatchDraft(item);
        if (draft.slots.some(s => !s)) return;
        fasalQuizAnswers[qi] = { slots: [...draft.slots] };
        delete fqMatchDraft[qi];
        persistFasalQuizAnswers();
        rerenderFn();
      });
    });

    rootEl.querySelectorAll('[data-match-clear]').forEach(btn => {
      btn.addEventListener('click', () => {
        delete fqMatchDraft[Number(btn.dataset.matchClear)];
        rerenderFn();
      });
    });

    rootEl.querySelectorAll('[data-tf-pick]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qi = Number(btn.dataset.qi);
        const rowIdx = Number(btn.dataset.row);
        const valBool = btn.dataset.val === 'true';
        const item = getFqItem(qi);
        if (!item || isFqAnswered(item, fasalQuizAnswers[qi])) return;
        const draft = getFqTfDraft(item);
        draft.choices[rowIdx] = valBool;
        fqTfDraft[qi] = { choices: draft.choices };
        rerenderFn();
      });
    });

    rootEl.querySelectorAll('[data-tf-submit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qi = Number(btn.dataset.tfSubmit);
        const item = getFqItem(qi);
        if (!item) return;
        const draft = getFqTfDraft(item);
        if (draft.choices.some(c => typeof c !== 'boolean')) return;
        fasalQuizAnswers[qi] = { choices: [...draft.choices] };
        delete fqTfDraft[qi];
        persistFasalQuizAnswers();
        rerenderFn();
      });
    });

    rootEl.querySelectorAll('[data-tf-clear]').forEach(btn => {
      btn.addEventListener('click', () => {
        delete fqTfDraft[Number(btn.dataset.tfClear)];
        rerenderFn();
      });
    });
  }

  function renderFasalEndQuizSection(fasalId, expanded = false) {
    const groupId = `f${fasalId}`;
    const groupMeta = FASAL_QUIZ_GROUPS.find(g => g.id === groupId);
    if (!groupMeta) return '';
    const items = getIndexedFqItems(groupId);
    if (!items.length) return '';
    const stats = computeFqStats(items);
    const isComplete = stats.total > 0 && stats.answered >= stats.total;
    if (!isComplete && fasalReaderSchema) fasalReaderSchema = false;

    const schemaSheet = expanded && isComplete && fasalReaderSchema
      ? renderFqSchemaSheetHtml(items, stats, groupMeta.label)
      : '';

    const bodyHtml = expanded
      ? `${schemaSheet}<div class="quiz-list">${items.map((item, idx) => renderFqCardHtml(item, idx + 1, isComplete && fasalReaderSchema)).join('')}</div>`
      : '';

    return `
      <section class="chapter-end-quiz-box" data-fasal-quiz-box="${fasalId}" aria-label="Kuiz Akhir Fasal ${fasalId}">
        <div class="chapter-end-quiz-head">
          <div>
            <span class="quiz-q-pill" style="margin-bottom:4px;">UJIAN PENGUKUHAN AKHIR FASAL ${fasalId} · 5 JENIS SOALAN</span>
            <h3>${escapeHtml(groupMeta.label)}</h3>
            <p>Dijawab: <strong>${stats.answered} / ${stats.total}</strong> · Markah: <strong>${stats.correct} / ${stats.total} (${stats.pct}%)</strong> · Gred: <strong>${escapeHtml(stats.grade.label)}</strong></p>
          </div>
          <div class="fq-score-box">
            <span class="fq-score-pill">${stats.correct} / ${stats.total} (${stats.pct}%)</span>
            <button type="button" class="fq-btn" data-rquiz-toggle="${fasalId}">${expanded ? '▲ Tutup Soalan' : `📝 Jawab Soalan (${stats.total})`}</button>
            <button type="button" class="fq-btn ${isComplete ? (fasalReaderSchema ? 'primary' : '') : 'is-locked'}" data-rquiz-schema="${fasalId}" aria-disabled="${isComplete ? 'false' : 'true'}">${isComplete ? (fasalReaderSchema ? 'Tutup Skema' : 'Skema Jawapan') : `🔒 Skema (${stats.answered}/${stats.total})`}</button>
            <button type="button" class="fq-btn primary" data-rquiz-open="${groupId}">Buka di Tab Kuiz</button>
          </div>
        </div>
        ${bodyHtml}
      </section>
    `;
  }

  function bindBaitsEndQuizEvents(container) {
    if (!container) return;
    container.querySelectorAll('[data-rquiz-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const fid = Number(btn.dataset.rquizToggle);
        fasalInlineExpanded[fid] = !fasalInlineExpanded[fid];
        const keepY = window.scrollY;
        renderBaits();
        window.scrollTo({ top: keepY, behavior: 'instant' });
      });
    });

    container.querySelectorAll('[data-rquiz-schema]').forEach(btn => {
      btn.addEventListener('click', () => {
        const fid = Number(btn.dataset.rquizSchema);
        const groupId = `f${fid}`;
        const groupMeta = FASAL_QUIZ_GROUPS.find(g => g.id === groupId);
        const items = getIndexedFqItems(groupId);
        const stats = computeFqStats(items);
        const isComplete = stats.total > 0 && stats.answered >= stats.total;
        if (!isComplete) {
          openFqLockPopup(items, stats, groupMeta?.label || `Fasal ${fid}`, `[data-fasal-quiz-box="${fid}"]`);
          return;
        }
        fasalReaderSchema = !fasalReaderSchema;
        fasalInlineExpanded[fid] = true;
        const keepY = window.scrollY;
        renderBaits();
        renderFasalQuiz();
        window.scrollTo({ top: keepY, behavior: 'instant' });
      });
    });

    container.querySelectorAll('[data-rquiz-open]').forEach(btn => {
      btn.addEventListener('click', () => {
        fasalQuizGroup = btn.dataset.rquizOpen;
        fasalQuizShowQuestions = true;
        safeSetStorage('sd_fasal_quiz_group_v1', fasalQuizGroup);
        const tabBtn = document.getElementById('tabBtn-quiz');
        if (tabBtn) tabBtn.click();
      });
    });

    container.querySelectorAll('.chapter-end-quiz-box').forEach(box => {
      bindFasalQuizInteractiveEvents(box, () => {
        const keepY = window.scrollY;
        renderBaits();
        renderFasalQuiz();
        window.scrollTo({ top: keepY, behavior: 'instant' });
      });
    });
  }

  function renderFasalQuiz() {
    const allItems = getIndexedFqItems('all');
    const allStats = computeFqStats(allItems);
    const scorePill = document.getElementById('quizScorePill');
    if (scorePill) scorePill.textContent = `Keseluruhan: ${allStats.correct} / ${allStats.total} (${allStats.pct}%)`;

    const dash = document.getElementById('quizDashboard');
    if (dash) {
      dash.innerHTML = FASAL_QUIZ_GROUPS.map(g => {
        const gItems = getIndexedFqItems(g.id);
        const st = computeFqStats(gItems);
        const isActive = fasalQuizShowQuestions && fasalQuizGroup === g.id;
        return `
          <button type="button" class="quiz-dash-card ${isActive ? 'active' : ''}" data-dash-group="${g.id}">
            <div class="qdc-top"><span class="qdc-tag">${escapeHtml(g.short)}</span><span class="qdc-pct">${st.pct}%</span></div>
            <div class="qdc-title">${escapeHtml(g.label)}</div>
            <div class="qdc-meta"><span>${st.correct} / ${st.total} betul</span><span>Dijawab: ${st.answered}/${st.total}</span></div>
            <div class="qdc-bar"><div class="qdc-bar-fill" style="width:${st.progressPct}%"></div></div>
          </button>
        `;
      }).join('') + `
        <button type="button" class="quiz-dash-card ${fasalQuizShowQuestions && fasalQuizGroup === 'all' ? 'active' : ''}" data-dash-group="all">
          <div class="qdc-top"><span class="qdc-tag">Semua Fasal</span><span class="qdc-pct">${allStats.pct}%</span></div>
          <div class="qdc-title">Ujian Menyeluruh Ṣudāḥ Dā‘iyah (${allStats.total} Soalan · 5 Jenis)</div>
          <div class="qdc-meta"><span>${allStats.correct} / ${allStats.total} betul</span><span>Dijawab: ${allStats.answered}/${allStats.total}</span></div>
          <div class="qdc-bar"><div class="qdc-bar-fill" style="width:${allStats.progressPct}%"></div></div>
        </button>
      `;

      dash.querySelectorAll('[data-dash-group]').forEach(btn => {
        btn.addEventListener('click', () => {
          fasalQuizGroup = btn.dataset.dashGroup;
          fasalQuizShowQuestions = true;
          fasalQuizRevealSchema = false;
          safeSetStorage('sd_fasal_quiz_group_v1', fasalQuizGroup);
          renderFasalQuiz();
        });
      });
    }

    const activeMetaObj = FASAL_QUIZ_GROUPS.find(g => g.id === fasalQuizGroup) || {
      id: 'all',
      label: `Kesemua 7 Fasal (${allStats.total} Soalan · 5 Jenis)`,
    };
    const items = getIndexedFqItems(fasalQuizGroup);
    const stats = computeFqStats(items);
    const isComplete = stats.total > 0 && stats.answered >= stats.total;
    if (!isComplete && fasalQuizRevealSchema) fasalQuizRevealSchema = false;

    const schemaBtn = document.getElementById('btnQuizSchemaToggle');
    if (schemaBtn) {
      if (!fasalQuizShowQuestions || !isComplete) {
        schemaBtn.className = 'fq-btn is-locked';
        schemaBtn.setAttribute('aria-disabled', 'true');
        schemaBtn.setAttribute('aria-pressed', 'false');
        schemaBtn.textContent = fasalQuizShowQuestions ? `🔒 Skema Jawapan (${stats.answered}/${stats.total})` : '🔒 Skema Jawapan';
      } else {
        schemaBtn.className = fasalQuizRevealSchema ? 'fq-btn primary' : 'fq-btn';
        schemaBtn.setAttribute('aria-disabled', 'false');
        schemaBtn.setAttribute('aria-pressed', fasalQuizRevealSchema ? 'true' : 'false');
        schemaBtn.textContent = fasalQuizRevealSchema ? 'Tutup Skema Jawapan' : '🔓 Buka Skema Jawapan';
      }
    }

    const activeMetaEl = document.getElementById('quizActiveMeta');
    if (activeMetaEl) {
      if (!fasalQuizShowQuestions) {
        activeMetaEl.innerHTML = '';
      } else {
        activeMetaEl.innerHTML = `
          <div class="quiz-active-summary">
            <div class="qas-left">
              <h3>${escapeHtml(activeMetaObj.label)}</h3>
              <p>Kemajuan: <strong>${stats.answered} / ${stats.total}</strong> soalan dijawab (${stats.progressPct}%) · Skor betul: <strong>${stats.correct} / ${stats.total}</strong></p>
            </div>
            <div class="qas-metrics">
              <div class="qas-pct-box"><strong>${stats.pct}%</strong><span>${stats.correct}/${stats.total} betul</span></div>
              <span class="qas-grade ${stats.grade.cls}">${escapeHtml(stats.grade.label)}</span>
              <button type="button" class="fq-btn" id="resetActiveFqGroupBtn">Ulang Set Ini</button>
            </div>
          </div>
        `;
        activeMetaEl.querySelector('#resetActiveFqGroupBtn')?.addEventListener('click', () => {
          items.forEach(it => {
            delete fasalQuizAnswers[it.qi];
            delete fqMatchDraft[it.qi];
            delete fqTfDraft[it.qi];
            delete fqMultiDraft[it.qi];
            delete fqFillDraft[it.qi];
          });
          fasalQuizRevealSchema = false;
          persistFasalQuizAnswers();
          renderFasalQuiz();
          renderBaits();
        });
      }
    }

    const mount = document.getElementById('quizMount');
    if (!mount) return;
    if (!fasalQuizShowQuestions) {
      mount.innerHTML = '<p class="quiz-empty-hint">Pilih mana-mana kad Fasal di atas untuk mula menjawab 5 jenis soalan kuiz (MCQ Tunggal, Multi Jawapan, Padanan A–B, Betul/Salah &amp; Isi Tempat Kosong). Setiap bait juga masih mengekalkan latihan ABM Arab &amp; Usrah tersendiri.</p>';
      return;
    }

    const schemaSheet = isComplete && fasalQuizRevealSchema
      ? renderFqSchemaSheetHtml(items, stats, activeMetaObj.label)
      : '';

    mount.innerHTML = `
      ${schemaSheet}
      ${items.map((item, idx) => renderFqCardHtml(item, idx + 1, isComplete && fasalQuizRevealSchema)).join('')}
    `;

    bindFasalQuizInteractiveEvents(mount, () => {
      const keepY = window.scrollY;
      renderFasalQuiz();
      renderBaits();
      window.scrollTo({ top: keepY, behavior: 'instant' });
    });
  }

  document.getElementById('btnResetQuiz')?.addEventListener('click', () => {
    fasalQuizAnswers = {};
    fqMatchDraft = {};
    fqTfDraft = {};
    fqMultiDraft = {};
    fqFillDraft = {};
    fasalQuizRevealSchema = false;
    fasalReaderSchema = false;
    persistFasalQuizAnswers();
    renderFasalQuiz();
    renderBaits();
    showToast('Semua jawapan kuiz Fasal diset semula.');
  });

  document.getElementById('closeQuizLockModal')?.addEventListener('click', () => {
    document.getElementById('quizLockModal')?.close();
  });

  document.getElementById('quizLockModal')?.addEventListener('click', e => {
    const dlg = document.getElementById('quizLockModal');
    if (dlg && e.target === dlg) dlg.close();
  });

  const TRANSLIT_CONSONANTS = [
    ['ا / أ / إ', '— (awal) / ’', 'Aḥmad, Islām, al-Qur’ān, ibā’'],
    ['ب', 'b', 'bayt, al-bī’ah, al-baqā’'],
    ['ت', 't', 'tarbiyah, tawḥīd, tabyīn'],
    ['ث', 'th', 'thawābit, al-tsawrah, ḥadīth'],
    ['ج', 'j', 'jihād, al-jamā‘ah, al-najwā'],
    ['ح', 'ḥ', 'ḥikmah, raḥmah, Muḥammad'],
    ['خ', 'kh', 'khātimah, akhlāq, khulūd'],
    ['د', 'd', 'dā‘iyah, da‘wah, al-dīn'],
    ['ذ', 'dh', 'dhikr, badhl, al-nadhīr'],
    ['ر', 'r', 'al-Rāsyid, rūḥ, risālah'],
    ['ز', 'z', 'zād, zamān, ‘azz'],
    ['س', 's', 'sīrah, sakīnah, al-nafs'],
    ['ش', 'sy', 'syarī‘ah, syūrā, syu‘ūr'],
    ['ص', 'ṣ', 'ṣudāḥ, ṣabr, ikhlāṣ'],
    ['ض', 'ḍ', 'ḍiyā’, farḍ, al-arḍ'],
    ['ط', 'ṭ', 'ṭarīq, ṭā‘ah, khaṭw'],
    ['ظ', 'ẓ', 'ẓāhir, niẓām, ẓilāl'],
    ['ع', '‘', 'al-da‘wah, ‘azm, syar‘ī'],
    ['غ', 'gh', 'ghāyah, ghayb, ghurūr'],
    ['ف', 'f', 'fiqh, fawz, fatḥ'],
    ['ق', 'q', 'qalb, qiyādah, al-yaqīn'],
    ['ك', 'k', 'kalimah, kifāḥ, kitāb'],
    ['ل', 'l', 'li-llāh, liwā’, al-layl'],
    ['م', 'm', 'munājah, madā, ummah'],
    ['ن', 'n', 'al-nūr, nidā’, nafs'],
    ['هـ', 'h', 'himmah, hidāyah, hijrah'],
    ['و', 'w', 'waḥy, wafā’, watan'],
    ['ي', 'y', 'al-yaqīn, al-dā‘iyyah, ḥayāh'],
    ['ة', 'h / t', 'dā‘iyah (waqaf) · risālat al-da‘wah (iḍāfah)'],
    ['ء', '’', 'ṣudāḥ al-dā‘ī, ‘ulamā’, nidā’'],
  ];

  function renderTranslitModal() {
    const body = document.getElementById('translitModalBody');
    if (!body) return;
    const half = Math.ceil(TRANSLIT_CONSONANTS.length / 2);
    const renderRows = (rows) => rows.map(([ar, rumi, ex]) => `
      <tr>
        <td class="translit-ar-glyph" dir="rtl" lang="ar">${escapeHtml(ar)}</td>
        <td><span class="translit-rumi-code">${escapeHtml(rumi)}</span></td>
        <td><em>${escapeHtml(ex)}</em></td>
      </tr>
    `).join('');
    body.innerHTML = `
      <div class="translit-intro">
        <h2>Piawaian Transliterasi Arab–Rumi <em>Ṣudāḥ Dā‘iyah</em></h2>
        <p>Aplikasi ini menggunakan sistem transliterasi ilmiah <strong>Akademik Nusantara / JAKIM–DBP</strong> (berasaskan jadual Library of Congress dengan penyesuaian konsonan Melayu seperti <strong>sy</strong> bagi <em>ش</em>), agar bacaan bait syair, istilah tarbiah haraki dan nama tokoh kekal tepat di mod ABM Arab dan mod Usrah BM.</p>
      </div>
      <div>
        <h3 class="translit-section-title">1. Jadual Padanan Konsonan Arab – Rumi (30 Huruf &amp; Tanda)</h3>
        <div class="translit-two-col">
          <div class="translit-table-wrap"><table class="translit-table"><thead><tr><th>Huruf</th><th>Rumi</th><th>Contoh dalam Aplikasi</th></tr></thead><tbody>${renderRows(TRANSLIT_CONSONANTS.slice(0, half))}</tbody></table></div>
          <div class="translit-table-wrap"><table class="translit-table"><thead><tr><th>Huruf</th><th>Rumi</th><th>Contoh dalam Aplikasi</th></tr></thead><tbody>${renderRows(TRANSLIT_CONSONANTS.slice(half))}</tbody></table></div>
        </div>
      </div>
      <div>
        <h3 class="translit-section-title">2. Vokal Pendek, Vokal Panjang (Mad), Diftong &amp; Syaddah</h3>
        <div class="translit-table-wrap">
          <table class="translit-table">
            <thead><tr><th>Kategori</th><th>Tanda / Gabungan</th><th>Padanan Rumi</th><th>Contoh Penggunaan</th></tr></thead>
            <tbody>
              <tr><td>Vokal Pendek</td><td><span class="translit-ar-glyph" dir="rtl" lang="ar">فَتْحَة · كَسْرَة · ضَمَّة</span></td><td><span class="translit-rumi-code">a · i · u</span></td><td><em>fiqh, ‘ilm, ṣabr</em></td></tr>
              <tr><td>Vokal Panjang (Mad)</td><td><span class="translit-ar-glyph" dir="rtl" lang="ar">ا / ى · ي · و</span></td><td><span class="translit-rumi-code">ā · ī · ū</span></td><td><em>ṣudāḥ, dā‘iyah, syūrā</em></td></tr>
              <tr><td>Diftong</td><td><span class="translit-ar-glyph" dir="rtl" lang="ar">ـَوْ · ـَيْ</span></td><td><span class="translit-rumi-code">aw · ay</span></td><td><em>qawm, bayt, layl</em></td></tr>
              <tr><td>Syaddah / Tasydīd</td><td>Huruf berganda</td><td><span class="translit-rumi-code">bb, mm, -iyy / -iyyah</span></td><td><em>Muḥammad, ummah, rabbāniyyah</em></td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <h3 class="translit-section-title">3. Kaedah Penulisan &amp; Penyelarasan Bahasa Melayu</h3>
        <ul class="translit-rules-list">
          <li><strong>Kata Sandang (<em>Alif-Lām</em> / الـ):</strong> Ditulis secara seragam dengan <strong>al-</strong> tanpa asimilasi huruf syamsiah demi menjaga ketepatan akar kata Arab — cth: <em>al-Rāsyid</em>, <em>al-Dā‘iyah</em>, <em>al-Nūr</em>.</li>
          <li><strong>Pembezaan <em>‘Ayn</em> (‘) dan <em>Hamzah</em> (’):</strong> Konsonan <strong>ع</strong> diwakili tanda koma terbalik atas membuka (<strong>‘</strong>, cth: <em>da‘wah</em>, <em>dā‘ī</em>), manakala hamzah tengah/akhir <strong>ء</strong> diwakili apostrof menutup (<strong>’</strong>, cth: <em>nidā’</em>, <em>‘ulamā’</em>).</li>
          <li><strong>Kata Pinjaman Serapan DBP vs Istilah Teknikal:</strong> Kata pinjaman Arab baku dalam ejaan DBP dikekalkan dalam prosa terjemahan tanpa diakritik berat (<em>al-Quran, hadis, solat, jihad, dakwah, tarbiah</em>), manakala judul, nama tokoh dan istilah khusus Arab menggunakan transliterasi penuh.</li>
          <li><strong>Ayat &amp; Bait Bertasykil Penuh:</strong> Setiap bait syair dipaparkan dalam teks Arab bertasykil penuh yang boleh ditogol (<em>Tasykil: HIDUP/PADAM</em>) berserta audio suara.</li>
        </ul>
      </div>
    `;
  }

  function openTranslitModal() {
    renderTranslitModal();
    document.getElementById('translitModal')?.showModal();
  }
  document.getElementById('openTranslitBtn')?.addEventListener('click', openTranslitModal);
  document.getElementById('closeTranslitModal')?.addEventListener('click', () => document.getElementById('translitModal')?.close());
  document.getElementById('footerCloseTranslitModal')?.addEventListener('click', () => document.getElementById('translitModal')?.close());
  document.getElementById('translitModal')?.addEventListener('click', e => {
    const dlg = document.getElementById('translitModal');
    if (dlg && e.target === dlg) dlg.close();
  });

  document.getElementById('btnQuizSchemaToggle')?.addEventListener('click', () => {
    if (!fasalQuizShowQuestions) {
      const allItems = getIndexedFqItems('all');
      openFqLockPopup(allItems, computeFqStats(allItems), 'Keseluruhan Kuiz Fasal', '');
      return;
    }
    const items = getIndexedFqItems(fasalQuizGroup);
    const stats = computeFqStats(items);
    const isComplete = stats.total > 0 && stats.answered >= stats.total;
    if (!isComplete) {
      const activeMetaObj = FASAL_QUIZ_GROUPS.find(g => g.id === fasalQuizGroup) || { label: 'Semua Fasal' };
      openFqLockPopup(items, stats, activeMetaObj.label, '#quizMount');
      return;
    }
    fasalQuizRevealSchema = !fasalQuizRevealSchema;
    renderFasalQuiz();
  });

  enableCopyProtection();
  applyScale();
  applyAppModeUi();
  setupDrawerControls();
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

  loadR2AudioManifest();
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
