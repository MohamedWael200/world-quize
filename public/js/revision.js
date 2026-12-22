export class RevisionEngine {
    constructor(storageManager, countries = []) {
        this.storage = storageManager;
        this.countries = countries;
        this.byIso = new Map(countries.map(c => [String(c.iso || '').toUpperCase(), c]));
    }

    setCountries(countries = []) {
        this.countries = countries;
        this.byIso = new Map(countries.map(c => [String(c.iso || '').toUpperCase(), c]));
    }

    getMap() {
        return this.storage.get().revision || {};
    }

    /**
     * Record a wrong attempt or exhausted question.
     * Resets mastery streak and brings next review closer.
     */
    recordMistake(iso, { attempts = 1, usedHint = false, mode = 'quiz' } = {}) {
        const cleanIso = String(iso || '').toUpperCase();
        if (!cleanIso) return;

        const rev = this.getMap();
        const prev = rev[cleanIso] || {
            iso: cleanIso,
            mistakes: 0,
            attempts: 0,
            hintsUsed: 0,
            correctStreak: 0,
            mastered: false,
            ease: 2.0,
            intervalDays: 1,
            nextReviewAt: Date.now(),
            lastMode: mode
        };

        prev.mistakes += 1;
        prev.attempts += Math.max(1, attempts);
        if (usedHint) prev.hintsUsed += 1;
        prev.correctStreak = 0;
        prev.mastered = false;
        prev.ease = Math.max(1.3, Number((prev.ease - 0.2).toFixed(2)));
        prev.intervalDays = 1;
        prev.nextReviewAt = Date.now(); // Due immediately
        prev.lastReviewedAt = Date.now();
        prev.lastMode = mode;

        rev[cleanIso] = prev;
        this.storage.save();
    }

    /**
     * Record a correct answer. One correct answer NEVER marks a country as mastered.
     */
    recordCorrect(iso, { usedHint = false, mode = 'quiz' } = {}) {
        const cleanIso = String(iso || '').toUpperCase();
        const rev = this.getMap();
        const entry = rev[cleanIso];
        if (!entry) return;

        entry.correctStreak = (entry.correctStreak || 0) + 1;
        entry.lastReviewedAt = Date.now();
        entry.lastMode = mode;

        if (usedHint) {
            // Hint reduces interval growth
            entry.intervalDays = Math.max(1, entry.correctStreak);
        } else {
            const factor = entry.correctStreak === 1 ? 1 : entry.correctStreak === 2 ? 3 : 7;
            entry.intervalDays = Math.round(factor * (entry.ease / 2.0));
        }

        // Requires at least 3 consecutive clean successes (no hints) to be considered mastered
        entry.mastered = entry.correctStreak >= 3 && !usedHint;
        entry.nextReviewAt = Date.now() + entry.intervalDays * 24 * 60 * 60 * 1000;

        this.storage.save();
    }

    getPrioritizedQueue({ region = 'world', includeMastered = false } = {}) {
        const now = Date.now();
        const rev = this.getMap();

        return Object.values(rev)
            .filter(entry => includeMastered || !entry.mastered)
            .map(entry => {
                const country = this.byIso.get(entry.iso);
                if (!country) return null;
                if (region === 'arab' && !country.is_arab_world) return null;
                if (region !== 'world' && region !== 'arab' && country.continent !== region) return null;

                const isDue = (entry.nextReviewAt || 0) <= now;
                const dueBoost = isDue ? 1000 : 0;
                const mistakeScore = (entry.mistakes || 0) * 35;
                const hintPenalty = (entry.hintsUsed || 0) * 10;
                const masteryPenalty = (entry.correctStreak || 0) * 25;
                const priority = dueBoost + mistakeScore + hintPenalty - masteryPenalty;

                return { entry, country, isDue, priority };
            })
            .filter(Boolean)
            .sort((a, b) => b.priority - a.priority);
    }

    getMasteredCount() {
        return Object.values(this.getMap()).filter(e => e.mastered).length;
    }

    getNeedsRevisionCount() {
        return Object.values(this.getMap()).filter(e => !e.mastered).length;
    }
}