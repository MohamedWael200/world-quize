import { getContinentAr, getSubregionAr } from './regions.js';

export class HintsEngine {
    constructor(overrides = {}) {
        this.overrides = overrides || {};
    }

    static normalizeArabic(str = '') {
        return str
            .toLowerCase()
            .replace(/[\u064B-\u065F\u0670]/g, '')
            .replace(/[إأآا]/g, 'ا')
            .replace(/ى/g, 'ي')
            .replace(/ة/g, 'ه')
            .trim();
    }

    static containsCountryName(hint, country) {
        const normHint = HintsEngine.normalizeArabic(hint);
        const candidates = [
            country.name_ar,
            country.name_en,
            ...(country.alt_names || [])
        ].filter(Boolean);

        return candidates.some(name => {
            const normName = HintsEngine.normalizeArabic(name);
            return normName.length >= 3 && normHint.includes(normName);
        });
    }

    getHintsForCountry(country) {
        const custom = this.overrides[country.iso];
        const base = Array.isArray(country.hints) ? [...country.hints] : [];
        const rawHints = (Array.isArray(custom) && custom.length) ? custom : base;

        const cleanHints = rawHints.filter(h => !HintsEngine.containsCountryName(h, country));

        // Ensure at least 4 progressive hints without leaking the name
        const continentAr = getContinentAr(country);
        const subregionAr = getSubregionAr(country.region);
        const fallbackPool = [
            `تقع هذه الدولة ضمن نطاق ${continentAr}.`,
            subregionAr ? `تندرج تحت الإقليم الفرعي: ${subregionAr}.` : 'تتميز بموقع جغرافي محدد على الخريطة.',
            (country.neighbours && country.neighbours.length)
                ? `لها حدود برية مع ${country.neighbours.length} دول مجاورة.`
                : 'لا تشترك في حدود برية مع دول أخرى (دولة جزيرة أو ذات حدود بحرية).',
            country.capital ? `عاصمتها الإدارية هي ${country.capital}.` : 'لها مكانة جغرافية مميزة في إقليمها.'
        ];

        for (const fb of fallbackPool) {
            if (cleanHints.length >= 4) break;
            if (!HintsEngine.containsCountryName(fb, country) && !cleanHints.includes(fb)) {
                cleanHints.push(fb);
            }
        }

        return cleanHints;
    }

    getHintAtStep(country, stepIndex, difficulty = 'medium') {
        const hints = this.getHintsForCountry(country);
        if (difficulty === 'hard' && stepIndex === 0) {
            return null; // No automatic hint on first try in Hard mode
        }
        const idx = Math.min(Math.max(stepIndex, 0), hints.length - 1);
        return hints[idx] || null;
    }
}