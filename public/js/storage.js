const STORAGE_KEY = 'world_map_challenge_v1';

const DEFAULT_DATA = {
    version: 1,
    settings: {
        theme: 'dark',
        soundEnabled: true,
        mapMode: '3d',
        region: 'world',
        difficulty: 'medium',
        questionCount: 10
    },
    progress: {
        xp: 0,
        score: 0,
        currentStreak: 0,
        bestStreak: 0,
        totalCorrect: 0,
        totalWrong: 0,
        completedCountries: {}, // iso -> { count, modes: [], bestStreak, lastSolvedAt }
        regionRewards: {},      // regionKey -> { unlockedAt, score }
        achievements: {},       // badgeId -> { unlockedAt }
        recentActivity: []      // [{ ts, mode, region, score, correct, total }]
    },
    revision: {},               // iso -> { mistakes, attempts, hintsUsed, correctStreak, ease, intervalDays, nextReviewAt, lastMode }
    unfinishedSession: null     // { mode, region, difficulty, savedAt, payload }
};

const VALID_THEMES = new Set(['dark', 'light']);
const VALID_MAP_MODES = new Set(['3d', '2d']);
const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

export function safeClone(value) {
    if (typeof globalThis.structuredClone === 'function') {
        try {
            return globalThis.structuredClone(value);
        } catch {
            // Fall through to JSON clone
        }
    }
    return JSON.parse(JSON.stringify(value));
}

function isPlainObject(v) {
    return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function safeNonNegInt(v, fallback = 0) {
    return (typeof v === 'number' && Number.isFinite(v) && v >= 0) ? Math.floor(v) : fallback;
}

function sanitizeSettings(raw) {
    const src = isPlainObject(raw) ? raw : {};
    const qVal = src.questionCount;
    const validQ = qVal === 'all'
        ? 'all'
        : (typeof qVal === 'number' && Number.isFinite(qVal) && qVal >= 1 ? Math.floor(qVal) : DEFAULT_DATA.settings.questionCount);

    return {
        theme: VALID_THEMES.has(src.theme) ? src.theme : DEFAULT_DATA.settings.theme,
        soundEnabled: typeof src.soundEnabled === 'boolean' ? src.soundEnabled : DEFAULT_DATA.settings.soundEnabled,
        mapMode: VALID_MAP_MODES.has(src.mapMode) ? src.mapMode : DEFAULT_DATA.settings.mapMode,
        region: (typeof src.region === 'string' && src.region.trim()) ? src.region.trim() : DEFAULT_DATA.settings.region,
        difficulty: VALID_DIFFICULTIES.has(src.difficulty) ? src.difficulty : DEFAULT_DATA.settings.difficulty,
        questionCount: validQ
    };
}

function sanitizeRevision(raw) {
    if (!isPlainObject(raw)) return {};
    const out = {};
    for (const [key, entry] of Object.entries(raw)) {
        if (!isPlainObject(entry)) continue;
        const iso = String(entry.iso || key || '').trim().toUpperCase();
        if (!iso) continue;
        out[iso] = {
            iso,
            mistakes: safeNonNegInt(entry.mistakes),
            attempts: safeNonNegInt(entry.attempts),
            hintsUsed: safeNonNegInt(entry.hintsUsed),
            correctStreak: safeNonNegInt(entry.correctStreak),
            mastered: Boolean(entry.mastered),
            ease: (typeof entry.ease === 'number' && Number.isFinite(entry.ease))
                ? Math.max(1.3, Math.min(3.0, Number(entry.ease.toFixed(2))))
                : 2.0,
            intervalDays: Math.max(1, safeNonNegInt(entry.intervalDays, 1)),
            nextReviewAt: safeNonNegInt(entry.nextReviewAt, Date.now()),
            lastReviewedAt: safeNonNegInt(entry.lastReviewedAt, 0),
            lastMode: typeof entry.lastMode === 'string' ? entry.lastMode : 'quiz'
        };
    }
    return out;
}

function sanitizeCompletedCountries(raw) {
    if (!isPlainObject(raw)) return {};
    const out = {};
    for (const [key, val] of Object.entries(raw)) {
        if (!isPlainObject(val)) continue;
        const iso = String(key || '').trim().toUpperCase();
        if (!iso) continue;
        out[iso] = {
            count: safeNonNegInt(val.count, 1),
            modes: Array.isArray(val.modes) ? val.modes.filter(m => typeof m === 'string') : [],
            lastSolvedAt: safeNonNegInt(val.lastSolvedAt, 0)
        };
    }
    return out;
}

function sanitizeUnfinishedSession(raw) {
    if (!isPlainObject(raw)) return null;
    if (typeof raw.mode !== 'string' || !raw.mode) return null;
    if (!isPlainObject(raw.completed)) return null;
    return {
        ...raw,
        region: typeof raw.region === 'string' ? raw.region : 'world',
        difficulty: VALID_DIFFICULTIES.has(raw.difficulty) ? raw.difficulty : 'medium',
        score: safeNonNegInt(raw.score),
        mistakes: safeNonNegInt(raw.mistakes),
        completed: raw.completed,
        awardedIsos: Array.isArray(raw.awardedIsos)
            ? raw.awardedIsos.filter(x => typeof x === 'string').map(x => x.toUpperCase())
            : Object.keys(raw.completed).map(x => x.toUpperCase()),
        savedAt: safeNonNegInt(raw.savedAt, Date.now())
    };
}

export class StorageManager {
    constructor(key = STORAGE_KEY) {
        this.key = key;
        this.data = this.load();
    }

    load() {
        const defaults = safeClone(DEFAULT_DATA);
        try {
            const raw = localStorage.getItem(this.key);
            if (!raw) return defaults;
            const parsed = JSON.parse(raw);
            if (!isPlainObject(parsed)) return defaults;

            const rawProgress = isPlainObject(parsed.progress) ? parsed.progress : {};
            return {
                version: 1,
                settings: sanitizeSettings(parsed.settings),
                progress: {
                    xp: safeNonNegInt(rawProgress.xp),
                    score: safeNonNegInt(rawProgress.score),
                    currentStreak: safeNonNegInt(rawProgress.currentStreak),
                    bestStreak: safeNonNegInt(rawProgress.bestStreak),
                    totalCorrect: safeNonNegInt(rawProgress.totalCorrect),
                    totalWrong: safeNonNegInt(rawProgress.totalWrong),
                    completedCountries: sanitizeCompletedCountries(rawProgress.completedCountries),
                    regionRewards: isPlainObject(rawProgress.regionRewards) ? rawProgress.regionRewards : {},
                    achievements: isPlainObject(rawProgress.achievements) ? rawProgress.achievements : {},
                    recentActivity: Array.isArray(rawProgress.recentActivity)
                        ? rawProgress.recentActivity.filter(isPlainObject).slice(0, 25)
                        : []
                },
                revision: sanitizeRevision(parsed.revision),
                unfinishedSession: sanitizeUnfinishedSession(parsed.unfinishedSession)
            };
        } catch {
            return defaults;
        }
    }

    save() {
        try {
            localStorage.setItem(this.key, JSON.stringify(this.data));
        } catch {
            // Ignore storage quota errors
        }
    }

    get() {
        return this.data;
    }

    updateSettings(patch = {}) {
        if (!isPlainObject(patch)) return;
        this.data.settings = sanitizeSettings({ ...this.data.settings, ...patch });
        this.save();
    }

    saveUnfinishedSession(session) {
        this.data.unfinishedSession = session
            ? sanitizeUnfinishedSession({ ...session, savedAt: Date.now() })
            : null;
        this.save();
    }

    clearUnfinishedSession() {
        this.data.unfinishedSession = null;
        this.save();
    }

    recordActivity(entry) {
        if (!isPlainObject(entry)) return;
        const list = this.data.progress.recentActivity;
        list.unshift({ ts: Date.now(), ...entry });
        if (list.length > 25) list.length = 25;
        this.save();
    }

    resetAll() {
        this.data = safeClone(DEFAULT_DATA);
        this.save();
        try {
            localStorage.removeItem('wmc_fill_session_v1');
        } catch {
            // Ignore
        }
    }
}
