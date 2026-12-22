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
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/[إأآا]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/ؤ/g, 'و')
        .replace(/ئ/g, 'ي')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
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
    constructor({ countries, hintsEngine, sound, mapController, onStateChange, onRevisionAdd, onReward, onAutoSave }) {
        this.allCountries = countries;
        this.hintsEngine = hintsEngine;
        this.sound = sound;
        this.map = mapController;
        this.onStateChange = onStateChange;
        this.onRevisionAdd = onRevisionAdd;
        this.onReward = onReward;
        this.onAutoSave = onAutoSave;

        this.pool = [];
        this.poolByIso = new Map();
        this.completed = new Map();
        this.activeIso = null;
        this.attemptsByIso = new Map();
        this.hintsByIso = new Map();
        this.score = 0;
        this.mistakes = 0;
        this.region = 'world';
        this.difficulty = 'medium';
    }

    filterRegion(region) {
        if (region === 'arab') return this.allCountries.filter(c => c.is_arab_world);
        if (region !== 'world') return this.allCountries.filter(c => c.continent === region);
        return [...this.allCountries];
    }

    start({ region = 'world', difficulty = 'medium', savedSession = null }) {
        this.region = region;
        this.difficulty = difficulty;
        this.pool = this.filterRegion(region);
        this.poolByIso = new Map(this.pool.map(c => [String(c.iso || '').toUpperCase(), c]));
        this.completed.clear();
        this.attemptsByIso.clear();
        this.hintsByIso.clear();
        this.activeIso = null;
        this.score = 0;
        this.mistakes = 0;

        this.map.resetColors();

        if (savedSession && savedSession.region === region && savedSession.difficulty === difficulty) {
            this.score = savedSession.score || 0;
            this.mistakes = savedSession.mistakes || 0;
            for (const [iso, meta] of Object.entries(savedSession.completed || {})) {
                const cleanIso = String(iso || '').toUpperCase();
                if (this.poolByIso.has(cleanIso)) {
                    this.completed.set(cleanIso, meta);
                    this.map.setCountryColor(cleanIso, '#10b981');
                }
            }
        }

        this.emit('started');
    }

    selectCountry(iso) {
        const cleanIso = String(iso || '').toUpperCase();
        const country = this.poolByIso.get(cleanIso);
        if (!country) return;
        this.activeIso = cleanIso;
        this.map.focusCountry(country.lat, country.lng, 1.55);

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
        const others = this.pool
            .filter(c => c.iso !== target.iso)
            .sort(() => Math.random() - 0.5)
            .slice(0, 3);
        return [target, ...others].sort(() => Math.random() - 0.5);
    }

    requestHintForActive() {
        if (!this.activeIso) return;
        const country = this.poolByIso.get(this.activeIso);
        if (!country) return;
        const hints = this.hintsEngine.getHintsForCountry(country);
        const step = Math.min(this.hintsByIso.get(this.activeIso) || 0, hints.length - 1);
        this.hintsByIso.set(this.activeIso, step + 1);
        this.emit('hint', { country, hint: hints[step] });
    }

    isMatch(guessRaw, country) {
        const guess = normalizeText(guessRaw);
        if (!guess || guess.length < 2) return false;

        const candidates = [
            country.name_ar,
            country.name_en,
            ...(country.alt_names || [])
        ].filter(Boolean);

        for (const cand of candidates) {
            const normCand = normalizeText(cand);
            if (normCand && guess === normCand) return true;
        }

        for (const cand of candidates) {
            const normCand = normalizeText(cand);
            if (normCand.length < 4 || Math.abs(guess.length - normCand.length) > 2) continue;
            const dist = levenshtein(guess, normCand);
            const maxAllowed = normCand.length >= 7 ? 2 : 1;
            if (dist <= maxAllowed) {
                const hasCloserRival = this.pool.some(other => {
                    if (other.iso === country.iso) return false;
                    const otherNames = [other.name_ar, other.name_en, ...(other.alt_names || [])].filter(Boolean);
                    return otherNames.some(on => {
                        const n = normalizeText(on);
                        return n && levenshtein(guess, n) <= dist;
                    });
                });
                if (!hasCloserRival) return true;
            }
        }
        return false;
    }

    submitGuess(guessRaw, targetIso = null) {
        const iso = String(targetIso || this.activeIso || '').toUpperCase();
        const country = this.poolByIso.get(iso);
        if (!country) return;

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
            const cfg = DIFFICULTY_FILL_CFG[this.difficulty];
            const hintsUsed = this.hintsByIso.get(iso) || 0;
            const bonus = (attempts === 1 ? 25 : 0) + (hintsUsed === 0 ? 20 : 0);
            const earned = cfg.basePoints + bonus;

            this.score += earned;
            this.completed.set(iso, { attempts, hintsUsed, points: earned });
            this.map.setCountryColor(iso, '#10b981');
            this.sound.playSuccess();

            if (this.onReward) {
                this.onReward({
                    country,
                    points: earned,
                    firstTry: attempts === 1,
                    noHints: hintsUsed === 0
                });
            }

            this.persistSession();
            this.emit('correct', {
                country,
                earned,
                feedback: `ممتاز! ${country.name_ar} (+${earned} نقطة)`
            });
        } else {
            this.mistakes += 1;
            this.sound.playWrong();
            this.map.flashCountry(iso, '#f43f5e', 850);

            if (this.onRevisionAdd) {
                this.onRevisionAdd(iso, {
                    mistakes: 1,
                    attempts,
                    usedHint: (this.hintsByIso.get(iso) || 0) > 0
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

        const cfg = DIFFICULTY_FILL_CFG[this.difficulty];
        const hintsUsed = this.hintsByIso.get(cleanIso) || 0;
        const bonus = (attempts === 1 ? 25 : 0) + (hintsUsed === 0 ? 20 : 0);
        const earned = cfg.basePoints + bonus;

        this.activeIso = cleanIso;
        this.score += earned;
        this.completed.set(cleanIso, { attempts, hintsUsed, points: earned });
        this.map.focusCountry(country.lat, country.lng, 1.55);
        this.map.setCountryColor(cleanIso, '#10b981');
        this.sound.playSuccess();

        if (this.onReward) {
            this.onReward({
                country,
                points: earned,
                firstTry: attempts === 1,
                noHints: hintsUsed === 0
            });
        }

        this.persistSession();
        this.emit('correct', {
            country,
            earned,
            feedback: `ممتاز! تم وضع ${country.name_ar} (+${earned} نقطة)`
        });
    }

    removePlacedCountry(iso) {
        const cleanIso = String(iso || '').toUpperCase();
        if (!this.completed.has(cleanIso)) return;
        const prev = this.completed.get(cleanIso);
        this.completed.delete(cleanIso);
        this.score = Math.max(0, this.score - (prev.points || 0));
        this.map.setCountryColor(cleanIso, '#1e293b');
        this.persistSession();
        this.emit('removed', { iso: cleanIso });
    }

    persistSession() {
        if (!this.onAutoSave) return;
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