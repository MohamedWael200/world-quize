import { GlobeController } from './globe.js';
import { Map2DController } from './map.js';
import { HintsEngine } from './hints.js';
import { QuizEngine } from './quiz.js';
import { FillMapEngine, matchesSearchQuery } from './fill-map.js';
import { StorageManager } from './storage.js';
import { RevisionEngine } from './revision.js';
import { StatisticsEngine } from './statistics.js';

const BADGES = [
    { id: 'first_correct', title: 'أول إجابة صحيحة', icon: '🌟' },
    { id: 'africa_king', title: 'ملك أفريقيا', icon: '🦁' },
    { id: 'arab_expert', title: 'خبير الوطن العربي', icon: '🕌' },
    { id: 'streak_10', title: '10 إجابات صحيحة متتالية', icon: '🔥' },
    { id: 'world_explorer', title: 'مستكشف العالم', icon: '🧭' },
    { id: 'world_complete', title: 'إكمال خريطة العالم', icon: '👑' }
];

class SoundFX {
    constructor() {
        this.enabled = true;
        this.ctx = null;
    }

    beep(freq = 660, duration = 0.14, type = 'sine') {
        if (!this.enabled) return;
        try {
            this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start();
            osc.stop(this.ctx.currentTime + duration);
        } catch {
            // Audio blocked or unsupported
        }
    }

    playSuccess() {
        this.beep(587.33, 0.1, 'triangle');
        setTimeout(() => this.beep(880, 0.18, 'triangle'), 90);
    }

    playWrong() {
        this.beep(220, 0.2, 'sawtooth');
    }

    playBadge() {
        this.beep(659.25, 0.1, 'triangle');
        setTimeout(() => this.beep(783.99, 0.1, 'triangle'), 100);
        setTimeout(() => this.beep(1046.5, 0.24, 'triangle'), 200);
    }
}

const storage = new StorageManager();
const sound = new SoundFX();

const state = {
    screen: 'home', // 'home' | 'quiz' | 'fill' | 'revision' | 'stats'
    mapMode: storage.get().settings.mapMode || '3d',
    countries: [],
    countriesByIso: new Map(),
    geojson: null,
    theme: storage.get().settings.theme || 'dark',
    lastQuizConfig: null,
    tappedNameIso: null,
    draggingIso: null,
    hoveredIso: null,
    fillSearchQuery: '',
    toastTimer: null
};

sound.enabled = storage.get().settings.soundEnabled !== false;

const els = {
    screenHome: document.getElementById('screen-home'),
    screenPlay: document.getElementById('screen-play'),
    screenFill: document.getElementById('screen-fill'),
    screenRevision: document.getElementById('screen-revision'),
    screenStats: document.getElementById('screen-stats'),

    homeMapSlot: document.getElementById('home-map-slot'),
    playMapSlot: document.getElementById('play-map-slot'),
    fillMapSlot: document.getElementById('fill-map-slot'),

    mapWrapper: document.getElementById('map-wrapper'),
    loading: document.getElementById('map-loading'),
    globeContainer: document.getElementById('globe-container'),
    map2dContainer: document.getElementById('map-2d-container'),
    tooltip: document.getElementById('map-tooltip'),
    selectedBadge: document.getElementById('selected-country-badge'),

    selectRegion: document.getElementById('select-region'),
    selectDifficulty: document.getElementById('select-difficulty'),
    selectCount: document.getElementById('select-count'),

    btnStartQuiz: document.getElementById('btn-start-quiz'),
    btnStartFill: document.getElementById('btn-start-fill'),
    btnOpenRevision: document.getElementById('btn-open-revision'),
    btnOpenStats: document.getElementById('btn-open-stats'),
    btnResetProgress: document.getElementById('btn-reset-progress'),
    btnBackHome: document.getElementById('btn-back-home'),
    btnFillExit: document.getElementById('btn-fill-exit'),
    btnHome: document.getElementById('btn-home'),
    btnRequestHint: document.getElementById('btn-request-hint'),
    btnRetryQuiz: document.getElementById('btn-retry-quiz'),
    btnSummaryHome: document.getElementById('btn-summary-home'),

    btnRevisionQuiz: document.getElementById('btn-revision-quiz'),
    btnRevisionFill: document.getElementById('btn-revision-fill'),
    btnRevisionHome: document.getElementById('btn-revision-home'),
    revisionList: document.getElementById('revision-list'),

    btnStatsHome: document.getElementById('btn-stats-home'),
    statStudied: document.getElementById('stat-studied'),
    statMastered: document.getElementById('stat-mastered'),
    statNeedsRev: document.getElementById('stat-needs-rev'),
    statAccuracy: document.getElementById('stat-accuracy'),
    statContinentChart: document.getElementById('stat-continent-chart'),
    statStrongest: document.getElementById('stat-strongest'),
    statWeakest: document.getElementById('stat-weakest'),
    statRecentActivity: document.getElementById('stat-recent-activity'),

    btnToggleMap: document.getElementById('btn-toggle-map-mode'),
    btnResetView: document.getElementById('btn-reset-view'),
    btnToggleTheme: document.getElementById('btn-toggle-theme'),
    btnToggleSound: document.getElementById('btn-toggle-sound'),

    hudLevel: document.getElementById('hud-level'),
    hudXp: document.getElementById('hud-xp'),
    hudBestStreak: document.getElementById('hud-best-streak'),
    hudXpBar: document.getElementById('hud-xp-bar'),
    badgesGrid: document.getElementById('badges-grid'),
    achievementToast: document.getElementById('achievement-toast'),
    achievementToastText: document.getElementById('achievement-toast-text'),
    noticeToast: document.getElementById('notice-toast'),
    noticeToastText: document.getElementById('notice-toast-text'),
    btnNoticeClose: document.getElementById('btn-notice-close'),

    appDialog: document.getElementById('app-dialog'),
    appDialogTitle: document.getElementById('app-dialog-title'),
    appDialogMessage: document.getElementById('app-dialog-message'),
    appDialogCancel: document.getElementById('app-dialog-cancel'),
    appDialogConfirm: document.getElementById('app-dialog-confirm'),

    quizProgressText: document.getElementById('quiz-progress-text'),
    quizStreakText: document.getElementById('quiz-streak-text'),
    quizTimerBadge: document.getElementById('quiz-timer-badge'),
    quizQuestion: document.getElementById('quiz-question'),
    quizScore: document.getElementById('quiz-score'),
    quizProgressBar: document.getElementById('quiz-progress-bar'),
    quizHintBox: document.getElementById('quiz-hint-box'),
    quizFeedbackBox: document.getElementById('quiz-feedback-box'),
    quizSummaryCard: document.getElementById('quiz-summary-card'),
    summaryScore: document.getElementById('summary-score'),
    summaryCorrect: document.getElementById('summary-correct'),
    summaryStreak: document.getElementById('summary-streak'),

    fillTotal: document.getElementById('fill-total'),
    fillCompleted: document.getElementById('fill-completed'),
    fillRemaining: document.getElementById('fill-remaining'),
    fillPct: document.getElementById('fill-pct'),
    fillMistakes: document.getElementById('fill-mistakes'),
    fillScore: document.getElementById('fill-score'),
    fillActiveLabel: document.getElementById('fill-active-label'),
    btnFillHint: document.getElementById('btn-fill-hint'),
    fillAnswerCard: document.getElementById('fill-answer-card'),
    fillGuessForm: document.getElementById('fill-guess-form'),
    fillGuessInput: document.getElementById('fill-guess-input'),
    fillSuggestionsBox: document.getElementById('fill-suggestions-box'),
    fillMcqBox: document.getElementById('fill-mcq-box'),
    fillHintBox: document.getElementById('fill-hint-box'),
    fillFeedbackBox: document.getElementById('fill-feedback-box'),
    fillSearchNames: document.getElementById('fill-search-names'),
    fillNameBank: document.getElementById('fill-name-bank'),
    fillPlacedList: document.getElementById('fill-placed-list'),
    fillSummaryCard: document.getElementById('fill-summary-card'),
    fillSummaryScore: document.getElementById('fill-summary-score'),
    fillSummaryCompleted: document.getElementById('fill-summary-completed'),
    fillSummaryMistakes: document.getElementById('fill-summary-mistakes'),
    fillSummaryAccuracy: document.getElementById('fill-summary-accuracy'),
    btnFillRetry: document.getElementById('btn-fill-retry'),
    btnFillSummaryHome: document.getElementById('btn-fill-summary-home')
};

const mapState = {
    lockedColors: new Map(),
    map2dReady: false,
    autoRotate: true,
    nameBankKey: '',
    placedListKey: ''
};

function syncColorsTo(controller) {
    controller.resetColors();
    for (const [iso, color] of mapState.lockedColors.entries()) {
        controller.setCountryColor(iso, color);
    }
}

const mapProxy = {
    setCountryColor(iso, color) {
        if (!color) {
            mapState.lockedColors.delete(iso);
        } else {
            mapState.lockedColors.set(iso, color);
        }
        if (state.mapMode === '3d' && globe.isInitialized()) {
            globe.setCountryColor(iso, color);
        } else if (mapState.map2dReady) {
            map2d.setCountryColor(iso, color);
        }
    },
    clearCountryColor(iso) {
        mapState.lockedColors.delete(iso);
        if (state.mapMode === '3d' && globe.isInitialized()) {
            globe.clearCountryColor(iso);
        } else if (mapState.map2dReady) {
            map2d.clearCountryColor(iso);
        }
    },
    flashCountry(iso, color, durationMs) {
        if (state.mapMode === '3d' && globe.isInitialized()) {
            globe.flashCountry(iso, color, durationMs);
        } else if (mapState.map2dReady) {
            map2d.flashCountry(iso, color, durationMs);
        }
    },
    resetColors() {
        mapState.lockedColors.clear();
        if (state.mapMode === '3d' && globe.isInitialized()) {
            globe.resetColors();
        } else if (mapState.map2dReady) {
            map2d.resetColors();
        }
    },
    focusCountry(lat, lng, alt, opts) {
        if (state.mapMode === '3d' && globe.isInitialized()) {
            globe.focusCountry(lat, lng, alt, opts);
        } else if (mapState.map2dReady) {
            map2d.focusCountry(lat, lng, alt, opts);
        }
    },
    resetView(opts) {
        if (state.mapMode === '3d' && globe.isInitialized()) {
            globe.resetView(opts);
        } else if (mapState.map2dReady) {
            map2d.resetView(opts);
        }
    },
    cancelCameraAnimation() {
        if (globe.isInitialized()) globe.cancelCameraAnimation();
        if (mapState.map2dReady) map2d.cancelCameraAnimation();
    },
    setAutoRotate(enabled) {
        mapState.autoRotate = Boolean(enabled);
        if (state.mapMode === '3d' && globe.isInitialized()) {
            globe.setAutoRotate(enabled);
        } else if (mapState.map2dReady) {
            map2d.setAutoRotate(enabled);
        }
    }
};

const globe = new GlobeController(els.globeContainer, {
    onHover: handleHover,
    onClick: handleCountryClick,
    onContextLost: () => switchMapView('2d')
});

const map2d = new Map2DController(els.map2dContainer, {
    onHover: handleHover,
    onClick: handleCountryClick
});

let hintsEngine = new HintsEngine({});
let revisionEngine = new RevisionEngine(storage, []);
let statsEngine = new StatisticsEngine(storage, []);
let quizEngine = null;
let fillEngine = null;

let noticeTimer = null;
let dialogResolver = null;
let dialogPrevFocus = null;

function showNoticeToast(message, durationMs = 3400) {
    if (!els.noticeToast || !els.noticeToastText) return;
    els.noticeToastText.textContent = message;
    els.noticeToast.classList.remove('hidden');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
        els.noticeToast.classList.add('hidden');
    }, durationMs);
}

function closeConfirmDialog(result = false) {
    if (!els.appDialog) return;
    els.appDialog.classList.add('hidden');
    const resolve = dialogResolver;
    dialogResolver = null;
    if (dialogPrevFocus && typeof dialogPrevFocus.focus === 'function') {
        dialogPrevFocus.focus({ preventScroll: true });
    }
    dialogPrevFocus = null;
    if (resolve) resolve(result);
}

function showConfirmDialog({
    title = 'تأكيد الإجراء',
    message = '',
    confirmText = 'تأكيد',
    cancelText = 'إلغاء',
    destructive = false
} = {}) {
    if (!els.appDialog) return Promise.resolve(false);
    if (dialogResolver) closeConfirmDialog(false);

    dialogPrevFocus = document.activeElement;
    els.appDialogTitle.textContent = title;
    els.appDialogMessage.textContent = message;
    els.appDialogConfirm.textContent = confirmText;
    els.appDialogCancel.textContent = cancelText;
    els.appDialogConfirm.className = destructive
        ? 'btn-touch px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-sm font-extrabold text-white'
        : 'btn-touch px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-sm font-extrabold text-slate-950';

    els.appDialog.classList.remove('hidden');
    requestAnimationFrame(() => els.appDialogConfirm?.focus({ preventScroll: true }));

    return new Promise(resolve => {
        dialogResolver = resolve;
    });
}

function showAchievementToast(badge) {
    if (!els.achievementToast) return;
    els.achievementToastText.textContent = `${badge.icon} ${badge.title}`;
    els.achievementToast.classList.remove('hidden');
    sound.playBadge();
    if (typeof confetti === 'function') {
        confetti({ particleCount: 95, spread: 80, origin: { y: 0.55 } });
    }
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
        els.achievementToast.classList.add('hidden');
    }, 3600);
}

function unlockBadge(badgeId) {
    const p = storage.get().progress;
    if (p.achievements[badgeId]) return;
    const def = BADGES.find(b => b.id === badgeId);
    if (!def) return;
    p.achievements[badgeId] = { unlockedAt: Date.now() };
    storage.save();
    renderGamificationHud();
    showAchievementToast(def);
}

function evaluateAchievements() {
    const p = storage.get().progress;
    const solvedIsos = Object.keys(p.completedCountries);
    if (p.totalCorrect >= 1) unlockBadge('first_correct');
    if (p.bestStreak >= 10) unlockBadge('streak_10');
    if (solvedIsos.length >= 25) unlockBadge('world_explorer');

    const africaAll = state.countries.filter(c => c.continent === 'Africa');
    if (africaAll.length > 0 && africaAll.every(c => p.completedCountries[c.iso])) {
        unlockBadge('africa_king');
        p.regionRewards.Africa = { unlockedAt: Date.now() };
    }

    const arabAll = state.countries.filter(c => c.is_arab_world);
    if (arabAll.length > 0 && arabAll.every(c => p.completedCountries[c.iso])) {
        unlockBadge('arab_expert');
        p.regionRewards.arab = { unlockedAt: Date.now() };
    }

    if (state.countries.length > 0 && state.countries.every(c => p.completedCountries[c.iso])) {
        unlockBadge('world_complete');
        p.regionRewards.world = { unlockedAt: Date.now() };
    }
    storage.save();
}

function renderGamificationHud() {
    const p = storage.get().progress;
    const level = Math.floor(p.xp / 250) + 1;
    const xpInLevel = p.xp % 250;
    const pct = Math.round((xpInLevel / 250) * 100);

    if (els.hudLevel) els.hudLevel.textContent = `مستوى ${level}`;
    if (els.hudXp) els.hudXp.textContent = `${p.xp} XP`;
    if (els.hudBestStreak) els.hudBestStreak.textContent = `🔥 ${p.bestStreak}`;
    if (els.hudXpBar) els.hudXpBar.style.width = `${pct}%`;

    if (els.badgesGrid) {
        els.badgesGrid.innerHTML = '';
        for (const b of BADGES) {
            const unlocked = Boolean(p.achievements[b.id]);
            const chip = document.createElement('span');
            chip.className = `px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                unlocked
                    ? 'bg-amber-400/20 text-amber-200 border-amber-400/40'
                    : 'bg-slate-900/60 text-slate-500 border-white/10'
            }`;
            chip.textContent = `${b.icon} ${b.title}`;
            els.badgesGrid.appendChild(chip);
        }
    }
}

function onReward({ country, points, streak = 0, mode = 'quiz' }) {
    const p = storage.get().progress;
    const xpGain = Math.round(points * 0.6);
    p.xp += xpGain;
    p.score += points;
    p.totalCorrect += 1;
    p.currentStreak = mode === 'quiz' ? streak : p.currentStreak + 1;
    p.bestStreak = Math.max(p.bestStreak, p.currentStreak);

    if (country?.iso) {
        const prev = p.completedCountries[country.iso] || { count: 0, modes: [] };
        prev.count += 1;
        if (!prev.modes.includes(mode)) prev.modes.push(mode);
        prev.lastSolvedAt = Date.now();
        p.completedCountries[country.iso] = prev;
    }

    storage.save();
    renderGamificationHud();
    evaluateAchievements();
}

function recordMistake(iso, entry = {}) {
    const p = storage.get().progress;
    p.totalWrong = (Number.isFinite(p.totalWrong) ? p.totalWrong : 0) + 1;
    p.currentStreak = 0;
    storage.save();
    revisionEngine.recordMistake(iso, entry);
    renderGamificationHud();
}

function renderRevisionScreen() {
    if (!els.revisionList) return;
    const queue = revisionEngine.getPrioritizedQueue({
        region: els.selectRegion?.value || 'world',
        includeMastered: true
    });

    els.revisionList.innerHTML = '';
    if (!queue.length) {
        els.revisionList.innerHTML = `
            <div class="col-span-full surface-card rounded-2xl p-6 text-center text-slate-300 font-bold">
                لا توجد أخطاء مسجلة حتى الآن. ممتاز!
            </div>
        `;
        return;
    }

    for (const item of queue) {
        const { country, entry, isDue } = item;
        const card = document.createElement('div');
        card.className = 'surface-card rounded-2xl p-4 space-y-2 border border-white/10';
        const statusBadge = entry.mastered
            ? '<span class="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/20 text-emerald-300">متقنة</span>'
            : isDue
                ? '<span class="px-2 py-0.5 rounded text-[11px] font-bold bg-rose-500/20 text-rose-300">مستحقة الآن</span>'
                : `<span class="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/20 text-amber-300">بعد ${entry.intervalDays || 1} يوم</span>`;

        card.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <div class="font-extrabold text-white">${country.name_ar}</div>
                ${statusBadge}
            </div>
            <div class="text-xs text-slate-400 flex flex-wrap gap-3">
                <span>أخطاء: <strong class="text-rose-300">${entry.mistakes || 0}</strong></span>
                <span>تلميحات: <strong class="text-amber-300">${entry.hintsUsed || 0}</strong></span>
                <span>نجاح متتالٍ: <strong class="text-emerald-300">${entry.correctStreak || 0}/3</strong></span>
            </div>
        `;
        els.revisionList.appendChild(card);
    }
}

function renderStatisticsScreen() {
    const s = statsEngine.compute();
    if (els.statStudied) els.statStudied.textContent = s.studiedCount;
    if (els.statMastered) els.statMastered.textContent = s.masteredCount;
    if (els.statNeedsRev) els.statNeedsRev.textContent = s.needsRevisionCount;
    if (els.statAccuracy) els.statAccuracy.textContent = `${s.accuracy}%`;

    if (els.statContinentChart) {
        els.statContinentChart.innerHTML = statsEngine.renderBarChartSvg([
            s.arabStats,
            ...s.continentStats
        ]);
    }

    if (els.statStrongest) {
        els.statStrongest.textContent = s.strongestRegion
            ? `${s.strongestRegion.label} (${s.strongestRegion.pct}%)`
            : '-';
    }
    if (els.statWeakest) {
        els.statWeakest.textContent = s.weakestRegion
            ? `${s.weakestRegion.label} (${s.weakestRegion.pct}%)`
            : '-';
    }

    if (els.statRecentActivity) {
        if (!s.recentActivity.length) {
            els.statRecentActivity.innerHTML = '<p class="text-slate-400">لا يوجد نشاط مسجل بعد.</p>';
        } else {
            els.statRecentActivity.innerHTML = s.recentActivity.map(act => {
                const modeLabel = act.mode === 'fill' ? 'املأ الخريطة' : 'اختبرني';
                const dateStr = new Date(act.ts).toLocaleDateString('ar-EG');
                return `
                    <div class="p-2.5 rounded-xl bg-slate-900/70 border border-white/10 flex items-center justify-between gap-2">
                        <div>
                            <div class="font-bold text-white">${modeLabel}</div>
                            <div class="text-[11px] text-slate-400">${dateStr}</div>
                        </div>
                        <div class="text-left font-extrabold text-amber-300">
                            ${act.score ?? 0} نقطة
                        </div>
                    </div>
                `;
            }).join('');
        }
    }
}

function isPointInsideMapWrapper(clientX, clientY) {
    const rect = els.mapWrapper.getBoundingClientRect();
    return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
}

function setDropHighlight(active) {
    els.mapWrapper.classList.toggle('ring-2', active);
    els.mapWrapper.classList.toggle('ring-amber-400', active);
}

function mountMapIn(slotEl) {
    if (slotEl && els.mapWrapper.parentElement !== slotEl) {
        slotEl.appendChild(els.mapWrapper);
    }
    requestAnimationFrame(() => globe.resize());
}

function showScreen(name) {
    state.screen = name;
    state.tappedNameIso = null;
    state.draggingIso = null;
    setDropHighlight(false);

    els.screenHome.classList.toggle('active', name === 'home');
    els.screenPlay.classList.toggle('active', name === 'quiz');
    els.screenFill.classList.toggle('active', name === 'fill');
    els.screenRevision?.classList.toggle('active', name === 'revision');
    els.screenStats?.classList.toggle('active', name === 'stats');

    if (name === 'home') {
        quizEngine?.stop();
        mapProxy.cancelCameraAnimation();
        mapProxy.resetColors();
        mapProxy.setAutoRotate(true);
        els.selectedBadge.classList.add('hidden');
        mountMapIn(els.homeMapSlot);
        if (globe.isInitialized()) globe.setActive(state.mapMode === '3d');
        mapProxy.resetView({ durationMs: 500, resumeAutoRotate: true });
        renderGamificationHud();
    } else if (name === 'quiz') {
        mapProxy.cancelCameraAnimation();
        mapProxy.setAutoRotate(false);
        mountMapIn(els.playMapSlot);
        if (globe.isInitialized()) globe.setActive(state.mapMode === '3d');
    } else if (name === 'fill') {
        quizEngine?.stop();
        mapProxy.cancelCameraAnimation();
        mapProxy.setAutoRotate(false);
        mountMapIn(els.fillMapSlot);
        if (globe.isInitialized()) globe.setActive(state.mapMode === '3d');
    } else if (name === 'revision') {
        quizEngine?.stop();
        mapProxy.cancelCameraAnimation();
        if (globe.isInitialized()) globe.setActive(false);
        renderRevisionScreen();
    } else if (name === 'stats') {
        quizEngine?.stop();
        mapProxy.cancelCameraAnimation();
        if (globe.isInitialized()) globe.setActive(false);
        renderStatisticsScreen();
    }
}

function handleHover(props) {
    if (!props) {
        state.hoveredIso = null;
        els.tooltip.style.opacity = '0';
        return;
    }
    state.hoveredIso = String(props.iso || '').toUpperCase();
    if (state.screen === 'quiz') {
        const isRevealed = quizEngine?.revealedCountries?.has(props.iso);
        els.tooltip.textContent = isRevealed ? (props.name_ar || props.name_en) : 'دولة غير مكشوفة';
    } else if (state.screen === 'fill') {
        const isCompleted = fillEngine?.completed?.has(props.iso);
        els.tooltip.textContent = isCompleted ? (props.name_ar || props.name_en) : 'دولة غير مكشوفة';
    } else {
        els.tooltip.textContent = props.name_ar || props.name_en || props.iso;
    }
    els.tooltip.style.opacity = '1';
}

function handleCountryClick(props) {
    if (!props) return;
    if (state.screen === 'quiz' && quizEngine) {
        quizEngine.handleMapClick(props.iso);
        return;
    }
    if (state.screen === 'fill' && fillEngine) {
        if (state.tappedNameIso) {
            const tappedIso = state.tappedNameIso;
            state.tappedNameIso = null;
            renderFillNameBank(fillEngine.pool, fillEngine.completed);
            fillEngine.submitDroppedCountry(tappedIso, props.iso);
            return;
        }
        const clickedIso = String(props.iso || '').toUpperCase();
        const isMobile = GlobeController.detectMobile();
        fillEngine.selectCountry(clickedIso, {
            onFocusComplete: ({ cancelled } = {}) => {
                if (cancelled || state.screen !== 'fill' || fillEngine?.activeIso !== clickedIso) return;
                if (isMobile) {
                    // Never force-open virtual keyboard mid/after camera transition on mobile;
                    // gently bring the answer card into view so both globe and input remain usable.
                    els.fillAnswerCard?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                } else {
                    els.fillGuessInput?.focus({ preventScroll: true });
                }
            }
        });
        return;
    }
    els.selectedBadge.textContent = `تم اختيار: ${props.name_ar || props.name_en} (${props.iso})`;
    els.selectedBadge.classList.remove('hidden');
    mapProxy.setCountryColor(props.iso, '#10b981');
}

function setHintText(text) {
    if (!text) {
        els.quizHintBox.classList.add('hidden');
        return;
    }
    els.quizHintBox.textContent = `💡 تلميح: ${text}`;
    els.quizHintBox.classList.remove('hidden');
}

function setFeedbackText(text, type = 'neutral') {
    if (!text) {
        els.quizFeedbackBox.classList.add('hidden');
        return;
    }
    const styles = {
        success: 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-200',
        error: 'bg-rose-500/15 border border-rose-400/40 text-rose-200',
        warning: 'bg-amber-500/15 border border-amber-400/40 text-amber-200',
        neutral: 'bg-slate-800/80 border border-white/15 text-slate-200'
    };
    els.quizFeedbackBox.className = `rounded-xl px-4 py-3 text-base font-bold ${styles[type] || styles.neutral}`;
    els.quizFeedbackBox.textContent = text;
    els.quizFeedbackBox.classList.remove('hidden');
}

function setFillHint(text) {
    if (!text) {
        els.fillHintBox.classList.add('hidden');
        return;
    }
    els.fillHintBox.textContent = `💡 تلميح: ${text}`;
    els.fillHintBox.classList.remove('hidden');
}

function setFillFeedback(text, type = 'neutral') {
    if (!text) {
        els.fillFeedbackBox.classList.add('hidden');
        return;
    }
    const styles = {
        success: 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-200',
        error: 'bg-rose-500/15 border border-rose-400/40 text-rose-200',
        warning: 'bg-amber-500/15 border border-amber-400/40 text-amber-200',
        neutral: 'bg-slate-800/80 border border-white/15 text-slate-200'
    };
    els.fillFeedbackBox.className = `rounded-xl px-3.5 py-2.5 text-sm font-bold ${styles[type] || styles.neutral}`;
    els.fillFeedbackBox.textContent = text;
    els.fillFeedbackBox.classList.remove('hidden');
}

function renderFillMcq(options = []) {
    if (!options.length) {
        els.fillMcqBox.classList.add('hidden');
        els.fillMcqBox.innerHTML = '';
        return;
    }
    els.fillMcqBox.classList.remove('hidden');
    els.fillMcqBox.innerHTML = '';
    for (const opt of options) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'px-3 py-2 rounded-xl bg-slate-900/80 border border-white/15 hover:border-amber-400 text-xs font-bold text-right transition';
        btn.textContent = opt.name_ar;
        btn.addEventListener('click', () => fillEngine?.submitGuess(opt.name_ar));
        els.fillMcqBox.appendChild(btn);
    }
}

function renderFillSuggestions(query = '') {
    if (!els.fillSuggestionsBox || !fillEngine) return;
    if (!query.trim()) {
        els.fillSuggestionsBox.classList.add('hidden');
        return;
    }
    const matches = (fillEngine.pool || [])
        .filter(c => !fillEngine.completed.has(c.iso))
        .filter(c => matchesSearchQuery(c, query))
        .slice(0, 6);
    if (!matches.length) {
        els.fillSuggestionsBox.classList.add('hidden');
        return;
    }
    els.fillSuggestionsBox.classList.remove('hidden');
    els.fillSuggestionsBox.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (const c of matches) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'px-3 py-1 rounded-lg text-xs font-bold bg-amber-400/15 text-amber-200 border border-amber-400/35 hover:bg-amber-400/25 transition';
        btn.textContent = c.name_ar;
        btn.addEventListener('mousedown', e => {
            e.preventDefault();
            els.fillGuessInput.value = c.name_ar;
            els.fillSuggestionsBox.classList.add('hidden');
            fillEngine.submitGuess(c.name_ar);
        });
        frag.appendChild(btn);
    }
    els.fillSuggestionsBox.appendChild(frag);
}

function renderFillNameBank(pool = [], completedMap = new Map()) {
    if (!els.fillNameBank) return;
    const q = state.fillSearchQuery.trim();
    const cacheKey = `${pool.length}|${pool[0]?.iso || ''}|${Array.from(completedMap.keys()).join(',')}|${q}|${state.tappedNameIso || ''}`;
    if (mapState.nameBankKey === cacheKey) return;
    mapState.nameBankKey = cacheKey;

    const available = pool
        .filter(c => !completedMap.has(c.iso))
        .filter(c => matchesSearchQuery(c, q));
    const frag = document.createDocumentFragment();
    for (const c of available.slice(0, 120)) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.draggable = true;
        const isTapped = state.tappedNameIso === c.iso;
        chip.className = `px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-grab ${
            isTapped ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-slate-900/80 text-slate-200 border-white/15 hover:border-amber-400/60'
        }`;
        chip.textContent = c.name_ar;
        chip.addEventListener('dragstart', e => {
            state.draggingIso = c.iso;
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', c.iso);
            e.dataTransfer.setData('text', c.iso);
        });
        chip.addEventListener('dragend', () => {
            setDropHighlight(false);
            setTimeout(() => { state.draggingIso = null; }, 250);
        });
        chip.addEventListener('click', () => {
            if (fillEngine?.activeIso) {
                fillEngine.submitGuess(c.name_ar, fillEngine.activeIso);
            } else {
                state.tappedNameIso = state.tappedNameIso === c.iso ? null : c.iso;
                if (els.fillActiveLabel) {
                    els.fillActiveLabel.textContent = state.tappedNameIso
                        ? `تم اختيار: ${c.name_ar} — اضغط على موقعها على الخريطة`
                        : 'اضغط على أي دولة على الخريطة لإدخال اسمها';
                }
                renderFillNameBank(pool, completedMap);
            }
        });
        frag.appendChild(chip);
    }
    els.fillNameBank.innerHTML = '';
    els.fillNameBank.appendChild(frag);
}

function renderFillPlacedList(completedMap = new Map()) {
    if (!els.fillPlacedList) return;
    const cacheKey = `${completedMap.size}|${Array.from(completedMap.keys()).join(',')}`;
    if (mapState.placedListKey === cacheKey) return;
    mapState.placedListKey = cacheKey;

    const frag = document.createDocumentFragment();
    for (const iso of completedMap.keys()) {
        const c = state.countriesByIso.get(iso);
        if (!c) continue;
        const tag = document.createElement('button');
        tag.type = 'button';
        tag.className = 'px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 hover:bg-rose-500/20 transition';
        tag.textContent = `${c.name_ar} ×`;
        tag.addEventListener('click', () => fillEngine?.removePlacedCountry(iso));
        frag.appendChild(tag);
    }
    els.fillPlacedList.innerHTML = '';
    els.fillPlacedList.appendChild(frag);
}

function handleFillState(payload) {
    els.fillTotal.textContent = payload.total;
    els.fillCompleted.textContent = payload.completedCount;
    els.fillRemaining.textContent = payload.remainingCount;
    els.fillPct.textContent = `${payload.percentage}%`;
    els.fillMistakes.textContent = payload.mistakes;
    els.fillScore.textContent = payload.score;

    if (payload.event === 'started') {
        els.fillSummaryCard?.classList.add('hidden');
        els.fillActiveLabel.textContent = 'اضغط على أي دولة على الخريطة لإدخال اسمها';
        setFillHint(null);
        setFillFeedback(null);
        renderFillMcq([]);
    } else if (payload.event === 'selected') {
        els.fillActiveLabel.textContent = payload.isDone
            ? `الدولة مكتملة: ${payload.country.name_ar}`
            : 'دولة محددة (الاسم مخفي) — اكتب اسمها أو اختره';
        setFillHint(payload.hint);
        setFillFeedback(null);
        renderFillMcq(payload.mcqOptions);
    } else if (payload.event === 'hint') {
        setFillHint(payload.hint);
    } else if (payload.event === 'correct') {
        els.fillActiveLabel.textContent = `تم التحقق: ${payload.country.name_ar}`;
        els.fillGuessInput.value = '';
        els.fillSuggestionsBox?.classList.add('hidden');
        renderFillMcq([]);
        setFillFeedback(payload.feedback, 'success');
        if (!payload.alreadyAwarded && payload.country?.iso) {
            revisionEngine.recordCorrect(payload.country.iso, {
                usedHint: Boolean(payload.usedManualHint),
                mode: 'fill'
            });
        }
    } else if (payload.event === 'wrong' || payload.event === 'already_completed' || payload.event === 'no_selection') {
        setFillFeedback(payload.feedback, payload.event === 'wrong' ? 'error' : 'warning');
        if (payload.hint) setFillHint(payload.hint);
    } else if (payload.event === 'removed') {
        els.fillSummaryCard?.classList.add('hidden');
        setFillFeedback('تمت إزالة الدولة من القائمة الموضوعة.', 'neutral');
    } else if (payload.event === 'completed') {
        els.fillActiveLabel.textContent = 'اكتملت جميع دول هذه الجولة! أحسنت!';
        els.fillGuessInput.value = '';
        els.fillSuggestionsBox?.classList.add('hidden');
        renderFillMcq([]);
        if (els.fillSummaryScore) els.fillSummaryScore.textContent = payload.score;
        if (els.fillSummaryCompleted) els.fillSummaryCompleted.textContent = `${payload.correct} / ${payload.total}`;
        if (els.fillSummaryMistakes) els.fillSummaryMistakes.textContent = payload.mistakes;
        if (els.fillSummaryAccuracy) els.fillSummaryAccuracy.textContent = `${payload.accuracy}%`;
        els.fillSummaryCard?.classList.remove('hidden');
        els.fillSummaryCard?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        if (typeof confetti === 'function') {
            confetti({ particleCount: 110, spread: 80, origin: { y: 0.55 } });
        }
    }

    renderFillNameBank(payload.pool, payload.completedMap);
    renderFillPlacedList(payload.completedMap);
}

function handleQuizState(payload) {
    const total = Math.max(payload.total, 1);
    const currentNum = Math.min(payload.index + 1, payload.total);
    els.quizProgressText.textContent = `السؤال ${currentNum} من ${payload.total}`;
    els.quizStreakText.textContent = `🔥 سلسلة: ${payload.streak}`;
    els.quizScore.textContent = payload.score;
    els.quizProgressBar.style.width = `${Math.round((payload.index / total) * 100)}%`;

    if (typeof payload.timeLeft === 'number') {
        els.quizTimerBadge.classList.remove('hidden');
        els.quizTimerBadge.textContent = `⏱️ ${payload.timeLeft}s`;
    } else {
        els.quizTimerBadge.classList.add('hidden');
    }

    if (payload.event === 'question') {
        els.quizSummaryCard.classList.add('hidden');
        els.quizQuestion.textContent = payload.questionText;
        setHintText(payload.hint);
        setFeedbackText(null);
    } else if (payload.event === 'hint') {
        setHintText(payload.hint);
    } else if (payload.event === 'correct') {
        setFeedbackText(payload.feedback, 'success');
        if (payload.country?.iso) {
            revisionEngine.recordCorrect(payload.country.iso, {
                usedHint: Boolean(payload.usedManualHint),
                mode: 'quiz'
            });
        }
        if (typeof confetti === 'function') confetti({ particleCount: 65, spread: 65, origin: { y: 0.65 } });
    } else if (payload.event === 'wrong') {
        setFeedbackText(payload.feedback, 'error');
        // Mistake is already recorded once inside QuizEngine.handleWrong -> onRevisionAdd -> recordMistake
        if (payload.hint) setHintText(payload.hint);
    } else if (payload.event === 'revealed') {
        setFeedbackText(payload.feedback, 'warning');
    } else if (payload.event === 'finished') {
        els.quizProgressBar.style.width = '100%';
        els.summaryScore.textContent = payload.score;
        els.summaryCorrect.textContent = `${payload.correctCount} / ${payload.total}`;
        els.summaryStreak.textContent = payload.bestStreak;
        els.quizSummaryCard.classList.remove('hidden');
        storage.recordActivity({
            mode: 'quiz',
            region: quizEngine.region,
            score: payload.score,
            correct: payload.correctCount,
            total: payload.total,
            isRevision: Boolean(quizEngine.isRevision)
        });
        if (!quizEngine.isRevision && storage.get().unfinishedSession?.mode === 'quiz') {
            storage.clearUnfinishedSession();
        }
    }
}

function startQuizSession(config) {
    state.lastQuizConfig = config;
    storage.updateSettings({ region: config.region, difficulty: config.difficulty, questionCount: config.questionCount });
    showScreen('quiz');
    quizEngine.start(config);
}

function switchMapView(targetMode) {
    state.mapMode = targetMode;
    storage.updateSettings({ mapMode: targetMode });
    if (targetMode === '2d') {
        if (!mapState.map2dReady && state.geojson) {
            map2d.init(state.geojson);
            mapState.map2dReady = true;
        }
        if (globe.isInitialized()) globe.setActive(false);
        els.globeContainer.classList.add('hidden');
        els.map2dContainer.classList.remove('hidden');
        els.btnToggleMap.textContent = '🌐 كرة 3D';
        if (mapState.map2dReady) syncColorsTo(map2d);
    } else {
        els.map2dContainer.classList.add('hidden');
        els.globeContainer.classList.remove('hidden');
        els.btnToggleMap.textContent = '🗺️ خريطة 2D';
        if (!globe.isInitialized() && state.geojson) {
            try {
                globe.init(state.geojson);
            } catch {
                switchMapView('2d');
                return;
            }
        }
        const mapVisible = state.screen === 'home' || state.screen === 'quiz' || state.screen === 'fill';
        globe.setActive(mapVisible);
        globe.setAutoRotate(mapState.autoRotate);
        syncColorsTo(globe);
        globe.resize();
    }
}

function applySavedSettings() {
    const s = storage.get().settings;
    document.documentElement.setAttribute('data-theme', state.theme);
    if (els.btnToggleTheme) els.btnToggleTheme.textContent = state.theme === 'dark' ? '🌙' : '☀️';
    if (els.btnToggleSound) els.btnToggleSound.textContent = sound.enabled ? '🔊' : '🔇';
    if (s.region && els.selectRegion) els.selectRegion.value = s.region;
    if (s.difficulty && els.selectDifficulty) els.selectDifficulty.value = s.difficulty;
    if (s.questionCount && els.selectCount) els.selectCount.value = String(s.questionCount);
}

async function bootstrap() {
    applySavedSettings();
    renderGamificationHud();

    try {
        const [countriesRes, geoRes, overridesRes] = await Promise.all([
            fetch('/data/countries.json'),
            fetch('/data/world.geojson'),
            fetch('/data/hints-override.json').catch(() => null)
        ]);
        state.countries = await countriesRes.json();
        state.countriesByIso = new Map(state.countries.map(c => [String(c.iso || '').toUpperCase(), c]));
        state.geojson = await geoRes.json();
        const overrides = overridesRes && overridesRes.ok ? await overridesRes.json() : {};

        hintsEngine = new HintsEngine(overrides);
        revisionEngine.setCountries(state.countries);
        statsEngine.setCountries(state.countries);

        quizEngine = new QuizEngine({
            countries: state.countries,
            hintsEngine,
            sound,
            mapController: mapProxy,
            onStateChange: handleQuizState,
            onRevisionAdd: (iso, entry) => recordMistake(iso, { ...entry, mode: 'quiz' }),
            onReward: r => onReward({ ...r, mode: 'quiz' })
        });

        fillEngine = new FillMapEngine({
            countries: state.countries,
            hintsEngine,
            sound,
            mapController: mapProxy,
            onStateChange: handleFillState,
            onRevisionAdd: (iso, entry) => recordMistake(iso, { ...entry, mode: 'fill' }),
            onReward: r => onReward({ ...r, mode: 'fill' }),
            onAutoSave: session => {
                if (!fillEngine?.isRevision && !fillEngine?.isCompleted) {
                    storage.saveUnfinishedSession({ mode: 'fill', ...session });
                }
            },
            onComplete: summary => {
                storage.recordActivity({
                    mode: 'fill',
                    region: summary.region,
                    score: summary.score,
                    correct: summary.correct,
                    total: summary.total,
                    mistakes: summary.mistakes
                });
                if (!summary.isRevision && storage.get().unfinishedSession?.mode === 'fill') {
                    storage.clearUnfinishedSession();
                }
            }
        });

        // Lazy-initialize only the active map renderer to avoid unnecessary GPU/DOM work on startup
        if (state.mapMode === '2d') {
            switchMapView('2d');
        } else {
            try {
                globe.init(state.geojson);
                switchMapView('3d');
            } catch {
                switchMapView('2d');
            }
        }
    } catch (err) {
        console.error(err);
        els.loading.innerHTML = `<p class="text-rose-400 font-bold text-center px-4">تعذّر تحميل البيانات. شغّل أولاً: <code>node scripts/build-data.mjs</code></p>`;
        return;
    }
    els.loading.classList.add('hidden');
}

// Quiz triggers
els.btnStartQuiz.addEventListener('click', () => {
    const countVal = els.selectCount.value;
    startQuizSession({
        region: els.selectRegion.value,
        difficulty: els.selectDifficulty.value,
        questionCount: countVal === 'all' ? 'all' : Number(countVal),
        enableTimer: els.selectDifficulty.value === 'hard'
    });
});
els.btnRetryQuiz.addEventListener('click', () => {
    if (!state.lastQuizConfig) return;
    if (state.lastQuizConfig.isRevision) {
        const queue = revisionEngine.getPrioritizedQueue({ region: state.lastQuizConfig.region }).map(x => x.country);
        if (!queue.length) {
            showScreen('revision');
            return;
        }
        startQuizSession({
            region: state.lastQuizConfig.region,
            difficulty: state.lastQuizConfig.difficulty,
            questionCount: queue.length,
            enableTimer: false,
            customQueue: queue,
            isRevision: true
        });
        return;
    }
    startQuizSession(state.lastQuizConfig);
});
els.btnRequestHint.addEventListener('click', () => quizEngine?.requestManualHint());

// Fill Map triggers
els.btnStartFill.addEventListener('click', async () => {
    const region = els.selectRegion.value;
    const difficulty = els.selectDifficulty.value;
    storage.updateSettings({ region, difficulty });
    const saved = storage.get().unfinishedSession;
    const canResume = saved && saved.mode === 'fill' && saved.region === region && saved.difficulty === difficulty && Object.keys(saved.completed || {}).length > 0;
    let resumeSession = null;
    if (canResume) {
        const shouldResume = await showConfirmDialog({
            title: 'استكمال الجلسة السابقة',
            message: 'يوجد جلسة غير مكتملة لنفس المنطقة والمستوى. هل تريد استكمالها أم البدء من جديد؟',
            confirmText: 'استكمال',
            cancelText: 'جلسة جديدة'
        });
        resumeSession = shouldResume ? saved : null;
    }
    showScreen('fill');
    fillEngine.start({ region, difficulty, savedSession: resumeSession });
});

els.fillGuessForm.addEventListener('submit', e => {
    e.preventDefault();
    const val = els.fillGuessInput.value.trim();
    if (!val || !fillEngine) return;
    els.fillSuggestionsBox?.classList.add('hidden');
    fillEngine.submitGuess(val);
});
els.btnFillRetry?.addEventListener('click', () => {
    if (!fillEngine) return;
    if (fillEngine.isRevision) {
        const queue = revisionEngine.getPrioritizedQueue({ region: fillEngine.region }).map(x => x.country);
        if (queue.length) {
            fillEngine.start({ region: fillEngine.region, difficulty: fillEngine.difficulty, customPool: queue, isRevision: true });
        } else {
            showScreen('revision');
        }
    } else {
        storage.clearUnfinishedSession();
        fillEngine.start({ region: fillEngine.region, difficulty: fillEngine.difficulty });
    }
});
els.btnFillSummaryHome?.addEventListener('click', () => showScreen('home'));
els.fillGuessInput.addEventListener('input', e => renderFillSuggestions(e.target.value));
els.btnFillHint.addEventListener('click', () => fillEngine?.requestHintForActive());
els.fillSearchNames.addEventListener('input', e => {
    state.fillSearchQuery = e.target.value || '';
    if (fillEngine) renderFillNameBank(fillEngine.pool, fillEngine.completed);
});

// Drag & drop
document.addEventListener('dragover', e => {
    if (state.screen !== 'fill') return;
    const overMap = isPointInsideMapWrapper(e.clientX, e.clientY);
    if (overMap || state.draggingIso) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        setDropHighlight(overMap);
    }
});

document.addEventListener('drop', e => {
    if (state.screen !== 'fill' || !fillEngine) return;
    setDropHighlight(false);
    if (!isPointInsideMapWrapper(e.clientX, e.clientY) && !state.draggingIso) return;
    e.preventDefault();
    const transferred = (e.dataTransfer?.getData('text/plain') || e.dataTransfer?.getData('text') || '').trim().toUpperCase();
    const iso = transferred || state.draggingIso;
    const droppedOnIso = state.hoveredIso || fillEngine.activeIso || null;
    state.draggingIso = null;
    if (iso) fillEngine.submitDroppedCountry(iso, droppedOnIso);
});

// Revision & Statistics triggers
els.btnOpenRevision?.addEventListener('click', () => showScreen('revision'));
els.btnRevisionHome?.addEventListener('click', () => showScreen('home'));
els.btnOpenStats?.addEventListener('click', () => showScreen('stats'));
els.btnStatsHome?.addEventListener('click', () => showScreen('home'));

els.btnRevisionQuiz?.addEventListener('click', () => {
    if (state.screen === 'quiz' && quizEngine?.active && quizEngine?.isRevision) return;
    const region = els.selectRegion?.value || 'world';
    const queue = revisionEngine.getPrioritizedQueue({ region }).map(x => x.country);
    if (!queue.length) {
        showNoticeToast('لا توجد دول مستحقة للمراجعة في هذه المنطقة حالياً.');
        return;
    }
    const config = {
        region,
        difficulty: els.selectDifficulty?.value || 'medium',
        questionCount: queue.length,
        enableTimer: false,
        customQueue: queue,
        isRevision: true
    };
    state.lastQuizConfig = config;
    showScreen('quiz');
    quizEngine.start(config);
});

els.btnRevisionFill?.addEventListener('click', () => {
    const region = els.selectRegion?.value || 'world';
    const queue = revisionEngine.getPrioritizedQueue({ region }).map(x => x.country);
    if (!queue.length) {
        showNoticeToast('لا توجد دول مستحقة للمراجعة في هذه المنطقة حالياً.');
        return;
    }
    showScreen('fill');
    fillEngine.start({
        region,
        difficulty: els.selectDifficulty?.value || 'medium',
        customPool: queue,
        isRevision: true
    });
});

els.btnResetProgress?.addEventListener('click', async () => {
    const confirmed = await showConfirmDialog({
        title: 'إعادة ضبط التقدم',
        message: 'هل أنت متأكد من مسح كل التقدم والشارات والإحصائيات؟ لا يمكن التراجع عن هذا الإجراء.',
        confirmText: 'نعم، امسح الكل',
        cancelText: 'إلغاء',
        destructive: true
    });
    if (!confirmed) return;
    storage.resetAll();
    mapProxy.resetColors();
    renderGamificationHud();
    renderRevisionScreen();
    renderStatisticsScreen();
    showNoticeToast('تمت إعادة ضبط التقدم بنجاح.');
});

// In-app dialog & notice handlers
els.btnNoticeClose?.addEventListener('click', () => els.noticeToast?.classList.add('hidden'));
els.appDialogConfirm?.addEventListener('click', () => closeConfirmDialog(true));
els.appDialogCancel?.addEventListener('click', () => closeConfirmDialog(false));
els.appDialog?.addEventListener('click', e => {
    if (e.target === els.appDialog) closeConfirmDialog(false);
});

// Navigation & toggles
els.btnBackHome.addEventListener('click', () => showScreen('home'));
els.btnFillExit.addEventListener('click', () => showScreen('home'));
els.btnHome.addEventListener('click', () => showScreen('home'));
els.btnSummaryHome.addEventListener('click', () => showScreen('home'));

els.btnToggleMap.addEventListener('click', () => switchMapView(state.mapMode === '3d' ? '2d' : '3d'));
els.btnResetView?.addEventListener('click', () => {
    mapProxy.resetView({ durationMs: 550, resumeAutoRotate: state.screen === 'home' });
});
els.btnToggleTheme.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    storage.updateSettings({ theme: state.theme });
    applySavedSettings();
});
els.btnToggleSound.addEventListener('click', () => {
    sound.enabled = !sound.enabled;
    storage.updateSettings({ soundEnabled: sound.enabled });
    applySavedSettings();
});

els.mapWrapper.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || els.tooltip.style.opacity === '0') return;
    const rect = els.mapWrapper.getBoundingClientRect();
    els.tooltip.style.left = `${e.clientX - rect.left + 12}px`;
    els.tooltip.style.top = `${e.clientY - rect.top + 12}px`;
}, { passive: true });

els.mapWrapper.addEventListener('pointerleave', () => {
    els.tooltip.style.opacity = '0';
}, { passive: true });

document.addEventListener('keydown', e => {
    const tag = (e.target?.tagName || '').toLowerCase();
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

    if (e.key === 'Escape') {
        if (dialogResolver) {
            closeConfirmDialog(false);
            return;
        }
        if (state.screen !== 'home') {
            showScreen('home');
        }
        return;
    }

    if (!isTyping && state.screen === 'quiz' && e.key.toLowerCase() === 'h') {
        quizEngine?.requestManualHint();
    }

    if (!isTyping && state.screen === 'fill' && e.key === '/') {
        e.preventDefault();
        els.fillSearchNames?.focus();
    }
});

document.addEventListener('focusin', e => {
    const target = e.target;
    if (!target || !['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;

    mapProxy.setAutoRotate(false);

    // Reset horizontal page drift without touching globe camera zoom
    if (window.scrollX !== 0) {
        window.scrollTo({ left: 0, top: window.scrollY, behavior: 'auto' });
    }

    requestAnimationFrame(() => {
        target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    });
});

bootstrap();