import { matchesRegion, REGION_LABELS } from './regions.js';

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
        const masteredCount = Object.values(revision).filter(r => r && r.mastered).length;
        const needsRevisionCount = Object.values(revision).filter(r => r && !r.mastered).length;

        const continents = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania', 'Antarctic'];
        const continentStats = continents.map(cont => {
            const pool = this.countries.filter(c => matchesRegion(c, cont));
            const done = pool.filter(c => Boolean(completedCountries[c.iso])).length;
            const pct = pool.length ? Math.round((done / pool.length) * 100) : 0;
            return { key: cont, label: REGION_LABELS[cont] || cont, done, total: pool.length, pct };
        });

        const arabPool = this.countries.filter(c => matchesRegion(c, 'arab'));
        const arabDone = arabPool.filter(c => Boolean(completedCountries[c.iso])).length;
        const arabStats = {
            key: 'arab',
            label: REGION_LABELS.arab,
            done: arabDone,
            total: arabPool.length,
            pct: arabPool.length ? Math.round((arabDone / arabPool.length) * 100) : 0
        };

        const allRegions = [arabStats, ...continentStats].filter(r => r.total > 0);
        const hasAnyProgress = allRegions.some(r => r.done > 0);
        const sortedByPct = hasAnyProgress ? [...allRegions].sort((a, b) => b.pct - a.pct) : [];
        const strongestRegion = sortedByPct[0] || null;
        const weakestRegion = sortedByPct.length > 1 ? sortedByPct[sortedByPct.length - 1] : null;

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
            const fillPct = item.pct > 0 ? Math.max(2, item.pct) : 0;
            const barWidth = (350 * fillPct) / 100;
            return `
                <text x="590" y="${y + 18}" text-anchor="end" fill="var(--chart-label, #cbd5e1)" font-size="13" font-weight="600" font-family="Cairo, sans-serif">${item.label}</text>
                <rect x="75" y="${y}" width="350" height="${barHeight}" rx="8" fill="var(--chart-track, rgba(148,163,184,0.18))" />
                ${barWidth > 0 ? `<rect x="${75 + (350 - barWidth)}" y="${y}" width="${barWidth}" height="${barHeight}" rx="8" fill="var(--chart-bar, #facc15)" />` : ''}
                <text x="65" y="${y + 18}" text-anchor="end" fill="var(--chart-value, #facc15)" font-size="12" font-weight="700" font-family="Cairo, sans-serif">${item.pct}%</text>
            `;
        }).join('');

        return `
            <svg viewBox="0 0 600 ${height}" class="w-full h-auto" role="img" aria-label="نسبة الإنجاز حسب القارة">
                ${rows}
            </svg>
        `;
    }
}
