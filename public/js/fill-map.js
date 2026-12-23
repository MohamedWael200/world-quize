import { matchesRegion } from './regions.js';

const ENCOURAGEMENT_FILL = [
    'قربت توصل، راجع التلميح وحاول مرة تانية.',
    'الاسم مش مطابق تماماً، جرّب تهجئة أخرى أو اختيارات.',
    'محاولة كويسة، ركّز على موقع الدولة وجيرانها.'
];

const DIFFICULTY_FILL_CFG = {
    easy:   { maxAttempts: Infinity, autoHints: true,  mcq: true,  basePoints: 60 },
    medium: { maxAttempts: 4,        autoHints: false, mcq: false, basePoints: 100 },
    hard:   { maxAttempts: 3,        autoHints: false, mcq: false, basePoints: 150 }
};

export function normalizeText(str = '') {
    return String(str)
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip Arabic diacritics & tatweel
        .replace(/[إأآٱا]/g, 'ا')
        .replace(/[ىی]/g, 'ي')
        .replace(/[کگ]/g, 'ك')
        .replace(/ة/g, 'ه')
        .replace(/ؤ/g, 'و')
        .replace(/ئ/g, 'ي')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function stripLeadingAl(normStr = '') {
    return normStr.startsWith('ال') && normStr.length >= 5 ? normStr.slice(2) : normStr;
}

export function matchesSearchQuery(country, rawQuery = '') {
    const q = normalizeText(rawQuery);
    if (!q) return true;
    const qNoAl = stripLeadingAl(q);
    const names = [country.name_ar, country.name_en, ...(country.alt_names || [])].filter(Boolean);
    return names.some(name => {
        const n = normalizeText(name);
        if (!n) return false;
        return n.includes(q) || (qNoAl.length >= 2 && stripLeadingAl(n).includes(qNoAl));
    });
}

function getExactCandidateSet(country) {
    const set = new Set();
    const rawNames = [country.name_ar, country.name_en, ...(country.alt_names || [])].filter(Boolean);
    for (const raw of rawNames) {
        const n = normalizeText(raw);
        if (!n) continue;
        set.add(n);
        const noAl = stripLeadingAl(n);
        if (noAl !== n) set.add(noAl);
    }
    return set;
}

function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function levenshtein(a, b) {
    const m = a.length;
    const n = b.length;
    if (!m) return n;
    if (!n) return m;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            dp[i][j] = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + cost
            );
        }
    }
    return dp[m][n];
}

export class FillMapEngine {
    constructor({ countries, hintsEngine, sound, mapController, onStateChange, onRevisionAdd, onReward, onAutoSave, onComplete }) {
        this.allCountries = countries;
        this.hintsEngine = hintsEngine;
        this.sound = sound;
        this.map = mapController;
        this.onStateChange = onStateChange;
        this.onRevisionAdd = onRevisionAdd;
        this.onReward = onReward;
        this.onAutoSave = onAutoSave;
        this.onComplete = onComplete;

        // Pre-index normalized exact candidate sets for all countries (fast & accurate cross-country checks)
        this._exactIndex = new Map();
        this._exactOwner = new Map();
        for (const c of countries) {
            const iso = String(c.iso || '').toUpperCase();
            const set = getExactCandidateSet(c);
            this._exactIndex.set(iso, set);
            for (const key of set) {
                if (!this._exactOwner.has(key)) this._exactOwner.set(key, iso);
            }
        }

        this.pool = [];
        this.poolByIso = new Map();
        this.completed = new Map();
        this.awardedIsos = new Set();
        this.activeIso = null;
        this.attemptsByIso = new Map();
        this.hintsByIso = new Map();
        this.manualHintsByIso = new Map();
        this.score = 0;
        this.mistakes = 0;
        this.region = 'world';
        this.difficulty = 'medium';
        this.isRevision = false;
        this.isCompleted = false;
    }

    filterRegion(region) {
        return this.allCountries.filter(c => matchesRegion(c, region));
    }

    start({ region = 'world', difficulty = 'medium', savedSession = null, customPool = null, isRevision = false }) {
        this.region = region;
        this.difficulty = difficulty;
        this.isRevision = Boolean(isRevision);
        this.isCompleted = false;
        this.pool = Array.isArray(customPool) ? [...customPool] : this.filterRegion(region);
        this.poolByIso = new Map(this.pool.map(c => [String(c.iso || '').toUpperCase(), c]));
        this.completed.clear();
        this.awardedIsos.clear();
        this.attemptsByIso.clear();
        this.hintsByIso.clear();
        this.manualHintsByIso.clear();
        this.activeIso = null;
        this.score = 0;
        this.mistakes = 0;

        this.map.resetColors();
        if (typeof this.map.resetView === 'function') {
            this.map.resetView({ durationMs: 450 });
        }

        if (!this.isRevision && savedSession && savedSession.region === region && savedSession.difficulty === difficulty) {
            this.score = savedSession.score || 0;
            this.mistakes = savedSession.mistakes || 0;
            for (const iso of (savedSession.awardedIsos || [])) {
                this.awardedIsos.add(String(iso || '').toUpperCase());
            }
            for (const [iso, meta] of Object.entries(savedSession.completed || {})) {
                const cleanIso = String(iso || '').toUpperCase();
                if (this.poolByIso.has(cleanIso)) {
                    this.completed.set(cleanIso, meta);
                    this.awardedIsos.add(cleanIso);
                    this.map.setCountryColor(cleanIso, '#10b981');
                }
            }
        }

        this.emit('started');
    }

    selectCountry(iso, { onFocusComplete = null } = {}) {
        const cleanIso = String(iso || '').toUpperCase();
        const country = this.poolByIso.get(cleanIso);
        if (!country) return;
        this.activeIso = cleanIso;
        this.map.focusCountry(country.lat, country.lng, null, {
            iso: cleanIso,
            mode: 'fill',
            onComplete: onFocusComplete
        });

        const cfg = DIFFICULTY_FILL_CFG[this.difficulty];
        const isDone = this.completed.has(cleanIso);
        const currentHints = this.hintsByIso.get(cleanIso) || 0;
        let hint = null;

        if (!isDone && cfg.autoHints && currentHints === 0) {
            hint = this.hintsEngine.getHintAtStep(country, 0, 'easy');
            this.hintsByIso.set(cleanIso, 1);
        } else if (currentHints > 0) {
            hint = this.hintsEngine.getHintAtStep(country, currentHints - 1, 'easy');
        }

        const mcqOptions = (!isDone && cfg.mcq) ? this.buildMcqOptions(country) : [];
        this.emit('selected', { country, isDone, hint, mcqOptions });
    }

    buildMcqOptions(target) {
        const others = shuffleArray(this.pool.filter(c => c.iso !== target.iso)).slice(0, 3);
        return shuffleArray([target, ...others]);
    }

    requestHintForActive() {
        if (!this.activeIso) {
            this.emit('no_selection', {
                feedback: 'اختر دولة من الخريطة أولاً لعرض التلميح.'
            });
            return;
        }
        const country = this.poolByIso.get(this.activeIso);
        if (!country) return;
        const hints = this.hintsEngine.getHintsForCountry(country);
        const step = Math.min(this.hintsByIso.get(this.activeIso) || 0, hints.length - 1);
        this.hintsByIso.set(this.activeIso, step + 1);
        this.manualHintsByIso.set(this.activeIso, (this.manualHintsByIso.get(this.activeIso) || 0) + 1);
        this.emit('hint', { country, hint: hints[step] });
    }

    isMatch(guessRaw, country) {
        const guess = normalizeText(guessRaw);
        if (!guess || guess.length < 2) return false;

        const targetIso = String(country.iso || '').toUpperCase();
        const targetExact = this._exactIndex.get(targetIso) || getExactCandidateSet(country);
        const guessNoAl = stripLeadingAl(guess);

        // 1. Exact normalized match (including optional leading Arabic "ال")
        if (targetExact.has(guess) || targetExact.has(guessNoAl)) {
            return true;
        }

        // 2. Hard reject if the guess exactly matches ANY OTHER country in the world
        const ownerA = this._exactOwner.get(guess);
        const ownerB = this._exactOwner.get(guessNoAl);
        if ((ownerA && ownerA !== targetIso) || (ownerB && ownerB !== targetIso)) {
            return false;
        }

        // 3. Conservative typo tolerance (prevents false positives like "بروسيا" -> "روسيا"
        //    and cross-country confusions like Niger/Nigeria, Zambia/Gambia, Poland/Netherlands)
        const guessWords = guessNoAl.split(' ').length;
        for (const cand of targetExact) {
            if (cand.length < 7) continue;
            if (guessNoAl[0] !== cand[0]) continue;
            if (cand.split(' ').length !== guessWords) continue;
            if (Math.abs(guessNoAl.length - cand.length) > (cand.length >= 14 ? 2 : 1)) continue;

            const dist = levenshtein(guessNoAl, cand);
            const maxAllowed = cand.length >= 14 ? 2 : 1;
            if (dist <= maxAllowed) {
                const hasCloserOrEqualRival = this.allCountries.some(other => {
                    const otherIso = String(other.iso || '').toUpperCase();
                    if (otherIso === targetIso) return false;
                    const otherSet = this._exactIndex.get(otherIso) || getExactCandidateSet(other);
                    for (const on of otherSet) {
                        if (on.length < 4) continue;
                        if (Math.abs(guessNoAl.length - on.length) > dist) continue;
                        if (levenshtein(guessNoAl, on) <= dist) return true;
                    }
                    return false;
                });
                if (!hasCloserOrEqualRival) return true;
            }
        }
        return false;
    }

    _completeCountry(country, { attempts, manualHintsUsed = 0, feedbackPrefix }) {
        const cleanIso = String(country.iso || '').toUpperCase();
        const cfg = DIFFICULTY_FILL_CFG[this.difficulty];
        const alreadyAwarded = this.awardedIsos.has(cleanIso);

        let earned = 0;
        if (!alreadyAwarded) {
            // Auto-shown Easy-mode hint does NOT forfeit the no-hint bonus
            const bonus = (attempts === 1 ? 25 : 0) + (manualHintsUsed === 0 ? 20 : 0);
            earned = cfg.basePoints + bonus;
            this.score += earned;
            this.awardedIsos.add(cleanIso);
        }

        this.completed.set(cleanIso, { attempts, hintsUsed: manualHintsUsed, points: earned, alreadyAwarded });
        this.map.setCountryColor(cleanIso, '#10b981');
        this.sound.playSuccess();

        if (!alreadyAwarded && this.onReward) {
            this.onReward({
                country,
                points: earned,
                firstTry: attempts === 1,
                noHints: manualHintsUsed === 0
            });
        }

        const feedback = alreadyAwarded
            ? `${feedbackPrefix} ${country.name_ar} (النقاط محتسبة مسبقاً)`
            : `${feedbackPrefix} ${country.name_ar} (+${earned} نقطة)`;

        const allDone = this.pool.length > 0 && this.completed.size >= this.pool.length;
        if (allDone) {
            this.isCompleted = true;
            this.emit('correct', { country, earned, feedback, alreadyAwarded, usedManualHint: manualHintsUsed > 0 });
            const totalAttempts = this.completed.size + this.mistakes;
            const accuracy = totalAttempts > 0 ? Math.round((this.completed.size / totalAttempts) * 100) : 100;
            const summary = {
                region: this.region,
                difficulty: this.difficulty,
                score: this.score,
                mistakes: this.mistakes,
                correct: this.completed.size,
                total: this.pool.length,
                accuracy,
                isRevision: this.isRevision
            };
            if (this.onComplete) this.onComplete(summary);
            this.emit('completed', summary);
            return;
        }

        this.persistSession();
        this.emit('correct', { country, earned, feedback, alreadyAwarded, usedManualHint: manualHintsUsed > 0 });
    }

    submitGuess(guessRaw, targetIso = null) {
        const iso = String(targetIso || this.activeIso || '').toUpperCase();
        const country = this.poolByIso.get(iso);
        if (!country) {
            this.emit('no_selection', {
                feedback: 'اختر دولة من الخريطة أولاً قبل إدخال اسمها.'
            });
            return;
        }

        if (this.completed.has(iso)) {
            this.emit('already_completed', {
                country,
                feedback: `${country.name_ar} مكتملة بالفعل في هذه الجلسة.`
            });
            return;
        }

        const attempts = (this.attemptsByIso.get(iso) || 0) + 1;
        this.attemptsByIso.set(iso, attempts);

        if (this.isMatch(guessRaw, country)) {
            const manualHintsUsed = this.manualHintsByIso.get(iso) || 0;
            this._completeCountry(country, { attempts, manualHintsUsed, feedbackPrefix: 'ممتاز!' });
        } else {
            this.mistakes += 1;
            this.sound.playWrong();
            this.map.flashCountry(iso, '#f43f5e', 850);

            if (this.onRevisionAdd) {
                this.onRevisionAdd(iso, {
                    mistakes: 1,
                    attempts,
                    usedHint: (this.manualHintsByIso.get(iso) || 0) > 0
                });
            }

            const cfg = DIFFICULTY_FILL_CFG[this.difficulty];
            let hint = null;
            if (attempts >= cfg.maxAttempts) {
                hint = `المحاولات انتهت لهذه الدولة. تلميح إضافي: ${this.hintsEngine.getHintsForCountry(country).at(-1)}`;
            } else if (cfg.autoHints || attempts >= 2) {
                const hints = this.hintsEngine.getHintsForCountry(country);
                const step = Math.min(this.hintsByIso.get(iso) || 0, hints.length - 1);
                this.hintsByIso.set(iso, step + 1);
                hint = hints[step];
            }

            this.persistSession();
            this.emit('wrong', {
                country,
                hint,
                feedback: ENCOURAGEMENT_FILL[Math.floor(Math.random() * ENCOURAGEMENT_FILL.length)]
            });
        }
    }

    submitDroppedCountry(iso, droppedOnIso = null) {
        const cleanIso = String(iso || '').trim().toUpperCase();
        const country = this.poolByIso.get(cleanIso);
        if (!country) {
            this.emit('wrong', {
                country: null,
                hint: null,
                feedback: `تعذّر العثور على الدولة (${cleanIso}) في هذا النطاق.`
            });
            return;
        }

        if (droppedOnIso) {
            const targetIso = String(droppedOnIso).trim().toUpperCase();
            if (targetIso !== cleanIso) {
                this.mistakes += 1;
                this.sound.playWrong();
                this.map.flashCountry(targetIso, '#f43f5e', 850);

                if (this.onRevisionAdd) {
                    this.onRevisionAdd(cleanIso, {
                        mistakes: 1,
                        attempts: 1,
                        usedHint: (this.manualHintsByIso.get(cleanIso) || 0) > 0
                    });
                }

                this.persistSession();
                this.emit('wrong', {
                    country,
                    hint: this.hintsEngine.getHintAtStep(country, 0, 'easy'),
                    feedback: `المكان غير مطابق لـ ${country.name_ar}، جرّب الإفلات على موقعها الصحيح.`
                });
                return;
            }
        }

        if (this.completed.has(cleanIso)) {
            this.emit('already_completed', {
                country,
                feedback: `${country.name_ar} مكتملة بالفعل في هذه الجلسة.`
            });
            return;
        }

        const attempts = (this.attemptsByIso.get(cleanIso) || 0) + 1;
        this.attemptsByIso.set(cleanIso, attempts);
        const manualHintsUsed = this.manualHintsByIso.get(cleanIso) || 0;

        this.activeIso = cleanIso;
        this.map.focusCountry(country.lat, country.lng, null, { iso: cleanIso, mode: 'fill' });
        this._completeCountry(country, { attempts, manualHintsUsed, feedbackPrefix: 'ممتاز! تم وضع' });
    }

    removePlacedCountry(iso) {
        const cleanIso = String(iso || '').toUpperCase();
        if (!this.completed.has(cleanIso)) return;
        this.completed.delete(cleanIso);
        this.isCompleted = false;

        // Keep score & awardedIsos intact so removing and re-placing cannot farm XP or points
        if (typeof this.map.clearCountryColor === 'function') {
            this.map.clearCountryColor(cleanIso);
        } else {
            this.map.setCountryColor(cleanIso, null);
        }
        this.persistSession();
        this.emit('removed', { iso: cleanIso });
    }

    persistSession() {
        if (!this.onAutoSave || this.isRevision || this.isCompleted) return;
        const completedObj = {};
        for (const [iso, meta] of this.completed.entries()) {
            completedObj[iso] = meta;
        }
        this.onAutoSave({
            region: this.region,
            difficulty: this.difficulty,
            score: this.score,
            mistakes: this.mistakes,
            completed: completedObj,
            awardedIsos: Array.from(this.awardedIsos),
            updatedAt: Date.now()
        });
    }

    emit(event, payload = {}) {
        const total = this.pool.length;
        const completedCount = this.completed.size;
        const remainingCount = Math.max(0, total - completedCount);
        const percentage = total ? Math.round((completedCount / total) * 100) : 0;

        if (!this.onStateChange) return;
        this.onStateChange({
            event,
            total,
            completedCount,
            remainingCount,
            percentage,
            mistakes: this.mistakes,
            score: this.score,
            completedMap: this.completed,
            activeIso: this.activeIso,
            pool: this.pool,
            ...payload
        });
    }
}
