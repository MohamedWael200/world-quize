/**
 * Build script: Downloads Natural Earth 50m GeoJSON & mledoze/countries
 * Joins by ISO_A3 (fallback ADM0_A3), applies Egyptian Atlas decisions,
 * generates basic Arabic hints (never containing the country name),
 * and reports any mismatches.
 * Run: node scripts/build-data.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const NE_URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson';
const COUNTRIES_URL = 'https://raw.githubusercontent.com/mledoze/countries/master/countries.json';
const OUT_DIR = path.resolve('public/data');

const ARAB_WORLD = new Set([
    'EGY','SDN','LBY','TUN','DZA','MAR','MRT','SOM','DJI','COM',
    'PSE','JOR','SYR','LBN','IRQ','KWT','SAU','BHR','QAT','ARE','OMN','YEM'
]);

const CONTINENT_AR = {
    'Africa': 'أفريقيا',
    'Asia': 'آسيا',
    'Europe': 'أوروبا',
    'North America': 'أمريكا الشمالية',
    'South America': 'أمريكا الجنوبية',
    'Oceania': 'أوقيانوسيا',
    'Antarctica': 'القارة القطبية الجنوبية'
};

function stripDiacritics(str = '') {
    return str.replace(/[\u064B-\u065F\u0670]/g, '').trim();
}

function generateAutoHints(c) {
    const hints = [];
    const continentAr = CONTINENT_AR[c.region] || c.region;
    hints.push(`تقع هذه الدولة في قارة ${continentAr}.`);
    if (c.subregion) {
        hints.push(`تنتمي إلى المنطقة الجغرافية المعروفة باسم ${c.subregion}.`);
    }
    if (c.capital && c.capital.length > 0) {
        hints.push(`عاصمتها هي مدينة ${c.capital[0]}.`);
    }
    if (c.borders && c.borders.length > 0) {
        hints.push(`تحدها براً ${c.borders.length} دول مجاورة.`);
    } else {
        hints.push(`تُعد دولة جزيرة أو لا تمتلك حدوداً برية مشتركة مع دول أخرى.`);
    }
    // Safety filter: never include the country's own name in a hint
    const safeName = stripDiacritics(c.name_ar || '');
    return hints.filter(h => !safeName || !stripDiacritics(h).includes(safeName));
}

async function main() {
    await fs.mkdir(OUT_DIR, { recursive: true });
    console.log('Downloading Natural Earth 50m GeoJSON...');
    const neRes = await fetch(NE_URL);
    const neData = await neRes.json();

    console.log('Downloading mledoze/countries...');
    const mRes = await fetch(COUNTRIES_URL);
    const mData = await mRes.json();

    const byIso3 = new Map();
    for (const c of mData) {
        if (c.cca3) byIso3.set(c.cca3.toUpperCase(), c);
    }

    const countriesOut = [];
    const mismatches = [];
    const featuresOut = [];

    for (const f of neData.features) {
        const p = f.properties || {};
        let iso = (p.ISO_A3 && p.ISO_A3 !== '-99') ? p.ISO_A3 : p.ADM0_A3;
        iso = (iso || '').toUpperCase();

        // Egyptian Atlas Decision: Treat Western Sahara according to curriculum config
        if (iso === 'SAH') iso = 'ESH';

        const meta = byIso3.get(iso);
        if (!meta) {
            mismatches.push({ name: p.NAME, ISO_A3: p.ISO_A3, ADM0_A3: p.ADM0_A3 });
            continue;
        }

        const arabicName = meta.translations?.ara?.common || meta.name?.common;
        const altNames = Array.from(new Set([
            arabicName,
            meta.translations?.ara?.official,
            meta.name?.common,
            meta.name?.official,
            ...(meta.altSpellings || [])
        ].filter(Boolean)));

        const entry = {
            iso,
            name_ar: arabicName,
            name_en: meta.name?.common || '',
            alt_names: altNames,
            continent: meta.region || '',
            continent_ar: CONTINENT_AR[meta.region] || meta.region || '',
            region: meta.subregion || '',
            capital: meta.capital?.[0] || '',
            neighbours: meta.borders || [],
            lat: meta.latlng?.[0] ?? 0,
            lng: meta.latlng?.[1] ?? 0,
            area: meta.area || 0,
            difficulty: (meta.area > 500000 || ARAB_WORLD.has(iso)) ? 'easy'
                      : (meta.area > 80000) ? 'medium' : 'hard',
            is_arab_world: ARAB_WORLD.has(iso),
            hints: generateAutoHints({ ...meta, name_ar: arabicName }),
            fact: meta.capital?.[0] ? `عاصمتها ${meta.capital[0]}.` : ''
        };

        countriesOut.push(entry);
        featuresOut.push({
            type: 'Feature',
            properties: { iso, name_ar: arabicName, name_en: entry.name_en, is_arab_world: entry.is_arab_world },
            geometry: f.geometry
        });
    }

    await fs.writeFile(path.join(OUT_DIR, 'countries.json'), JSON.stringify(countriesOut, null, 2), 'utf8');
    await fs.writeFile(path.join(OUT_DIR, 'world.geojson'), JSON.stringify({ type: 'FeatureCollection', features: featuresOut }), 'utf8');

    console.log(`Done! Exported ${countriesOut.length} countries.`);
    if (mismatches.length) {
        console.warn(`Mismatches (${mismatches.length}):`, mismatches.slice(0, 20));
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});