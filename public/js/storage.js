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

export class StorageManager {
    constructor(key = STORAGE_KEY) {
        this.key = key;
        this.data = this.load();
    }

    load() {
        try {
            const raw = localStorage.getItem(this.key);
            if (!raw) return structuredClone(DEFAULT_DATA);
            const parsed = JSON.parse(raw);
            return {
                ...structuredClone(DEFAULT_DATA),
                ...parsed,
                settings: { ...DEFAULT_DATA.settings, ...(parsed.settings || {}) },
                progress: {
                    ...DEFAULT_DATA.progress,
                    ...(parsed.progress || {}),
                    completedCountries: parsed.progress?.completedCountries || {},
                    regionRewards: parsed.progress?.regionRewards || {},
                    achievements: parsed.progress?.achievements || {},
                    recentActivity: Array.isArray(parsed.progress?.recentActivity) ? parsed.progress.recentActivity : []
                },
                revision: parsed.revision || {},
                unfinishedSession: parsed.unfinishedSession || null
            };
        } catch {
            return structuredClone(DEFAULT_DATA);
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
        this.data.settings = { ...this.data.settings, ...patch };
        this.save();
    }

    saveUnfinishedSession(session) {
        this.data.unfinishedSession = session ? { ...session, savedAt: Date.now() } : null;
        this.save();
    }

    clearUnfinishedSession() {
        this.data.unfinishedSession = null;
        this.save();
    }

    recordActivity(entry) {
        const list = this.data.progress.recentActivity;
        list.unshift({ ts: Date.now(), ...entry });
        if (list.length > 25) list.length = 25;
        this.save();
    }

    resetAll() {
        this.data = structuredClone(DEFAULT_DATA);
        this.save();
        try {
            localStorage.removeItem('wmc_fill_session_v1');
        } catch {
            // Ignore
        }
    }
}