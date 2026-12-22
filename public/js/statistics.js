const REGION_LABELS = {
    world: 'العالم',
    arab: 'الوطن العربي',
    Africa: 'أفريقيا',
    Asia: 'آسيا',
    Europe: 'أوروبا',
    'North America': 'أمريكا الشمالية',
    'South America': 'أمريكا الجنوبية',
    Oceania: 'أوقيانوسيا'
};

export class StatisticsEngine {
    constructor(storageManager, countries = []) {
        this.storage = storageManager;
        this.countries = countries;
    }

    setCountries(countries = []) {
        this.countries = countries;
    }

    compute() {
        const data = this.storage.get();
        const progress = data.progress || {};
        const revision = data.revision || {};
        const completedCountries = progress.completedCountries || {};

        const totalCorrect = progress.totalCorrect || 0;
        const totalWrong = progress.totalWrong || 0;
        const totalAnswers = totalCorrect + totalWrong;
        const accuracy = totalAnswers > 0 ? Math.round((totalCorrect / totalAnswers) * 100) : 0;

        const studiedCount = Object.keys(completedCountries).length;
        const masteredCount = Object.values(revision).filter(r => r.mastered).length;
        const needsRevisionCount = Object.values(revision).filter(r => !r.mastered).length;

        const continents = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];
        const continentStats = continents.map(cont => {
            const pool = this.countries.filter(c => c.continent === cont);
            const done = pool.filter(c => Boolean(completedCountries[c.iso])).length;
            const pct = pool.length ? Math.round((done / pool.length) * 100) : 0;
            return { key: cont, label: REGION_LABELS[cont] || cont, done, total: pool.length, pct };
        });

        const arabPool = this.countries.filter(c => c.is_arab_world);
        const arabDone = arabPool.filter(c => Boolean(completedCountries[c.iso])).length;
        const arabStats = {
            key: 'arab',
            label: REGION_LABELS.arab,
            done: arabDone,
            total: arabPool.length,
            pct: arabPool.length ? Math.round((arabDone / arabPool.length) * 100) : 0
        };

        const allRegions = [arabStats, ...continentStats].filter(r => r.total > 0);
        const sortedByPct = [...allRegions].sort((a, b) => b.pct - a.pct);
        const strongestRegion = sortedByPct[0] || null;
        const weakestRegion = sortedByPct[sortedByPct.length - 1] || null;

        return {
            xp: progress.xp || 0,
            level: Math.floor((progress.xp || 0) / 250) + 1,
            score: progress.score || 0,
            currentStreak: progress.currentStreak || 0,
            bestStreak: progress.bestStreak || 0,
            totalCorrect,
            totalWrong,
            accuracy,
            studiedCount,
            masteredCount,
            needsRevisionCount,
            continentStats,
            arabStats,
            strongestRegion,
            weakestRegion,
            recentActivity: progress.recentActivity || []
        };
    }

    renderBarChartSvg(items = []) {
        if (!items.length) {
            return '<p class="text-xs text-slate-400">لا توجد بيانات كافية للرسم البياني.</p>';
        }

        const barHeight = 26;
        const gap = 12;
        const height = items.length * (barHeight + gap) + 10;

        const rows = items.map((item, idx) => {
            const y = idx * (barHeight + gap) + 6;
            const width = Math.max(2, item.pct);
            return `
                <text x="590" y="${y + 18}" text-anchor="end" fill="#cbd5e1" font-size="13" font-family="Cairo, sans-serif">${item.label}</text>
                <rect x="70" y="${y}" width="370" height="${barHeight}" rx="8" fill="rgba(148,163,184,0.16)" />
                <rect x="${70 + (370 - (370 * width) / 100)}" y="${y}" width="${(370 * width) / 100}" height="${barHeight}" rx="8" fill="#facc15" />
                <text x="15" y="${y + 18}" text-anchor="start" fill="#facc15" font-size="12" font-weight="700" font-family="Cairo, sans-serif">${item.pct}%</text>
            `;
        }).join('');

        return `
            <svg viewBox="0 0 600 ${height}" class="w-full h-auto" role="img" aria-label="نسبة الإنجاز حسب القارة">
                ${rows}
            </svg>
        `;
    }
}