export const REGION_LABELS = {
    world: 'العالم',
    arab: 'الوطن العربي',
    Africa: 'أفريقيا',
    Asia: 'آسيا',
    Europe: 'أوروبا',
    Americas: 'الأمريكتان',
    'North America': 'أمريكا الشمالية',
    'Central America': 'أمريكا الوسطى',
    Caribbean: 'الكاريبي',
    'South America': 'أمريكا الجنوبية',
    Oceania: 'أوقيانوسيا',
    Antarctic: 'القارة القطبية الجنوبية'
};

export const SUBREGION_LABELS_AR = {
    'Northern Africa': 'شمال أفريقيا',
    'Eastern Africa': 'شرق أفريقيا',
    'Western Africa': 'غرب أفريقيا',
    'Middle Africa': 'وسط أفريقيا',
    'Southern Africa': 'جنوب أفريقيا',
    'Northern America': 'أمريكا الشمالية',
    'North America': 'أمريكا الشمالية',
    'Central America': 'أمريكا الوسطى',
    Caribbean: 'منطقة الكاريبي',
    'South America': 'أمريكا الجنوبية',
    'Western Asia': 'غرب آسيا',
    'Central Asia': 'آسيا الوسطى',
    'Eastern Asia': 'شرق آسيا',
    'Southern Asia': 'جنوب آسيا',
    'South-Eastern Asia': 'جنوب شرق آسيا',
    'Northern Europe': 'شمال أوروبا',
    'Western Europe': 'غرب أوروبا',
    'Eastern Europe': 'شرق أوروبا',
    'Southern Europe': 'جنوب أوروبا',
    'Central Europe': 'وسط أوروبا',
    'Southeast Europe': 'جنوب شرق أوروبا',
    'Australia and New Zealand': 'أستراليا ونيوزيلندا',
    Melanesia: 'ميلانيزيا',
    Micronesia: 'ميكرونيزيا',
    Polynesia: 'بولينيزيا'
};

const NORTH_AMERICA_SUBREGIONS = new Set(['North America', 'Central America', 'Caribbean']);

export function getContinentAr(country) {
    if (!country) return 'العالم';
    const cont = country.continent || '';
    const sub = country.region || '';

    if (cont === 'Americas') {
        if (REGION_LABELS[sub]) return REGION_LABELS[sub];
        return REGION_LABELS.Americas;
    }
    if (cont === 'Antarctic') {
        return REGION_LABELS.Antarctic;
    }
    return REGION_LABELS[cont] || country.continent_ar || cont || 'العالم';
}

export function getSubregionAr(subregion) {
    if (!subregion) return '';
    return SUBREGION_LABELS_AR[subregion] || REGION_LABELS[subregion] || subregion;
}

export function matchesRegion(country, region = 'world') {
    if (!country) return false;
    if (!region || region === 'world') return true;
    if (region === 'arab') return Boolean(country.is_arab_world);

    const cont = country.continent || '';
    const sub = country.region || '';

    if (region === 'Americas') return cont === 'Americas';
    if (region === 'North America') {
        return cont === 'North America' || (cont === 'Americas' && NORTH_AMERICA_SUBREGIONS.has(sub));
    }
    if (region === 'Central America') {
        return cont === 'Americas' && sub === 'Central America';
    }
    if (region === 'Caribbean') {
        return cont === 'Americas' && sub === 'Caribbean';
    }
    if (region === 'South America') {
        return cont === 'South America' || (cont === 'Americas' && sub === 'South America');
    }
    return cont === region;
}
