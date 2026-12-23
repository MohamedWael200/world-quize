/**
 * Safe GeoJSON & countries.json optimizer for World Map Challenge.
 * - Preserves ALL 236 features, ALL 1,612 polygons, and ALL 1,624 rings.
 * - Tiny islands/territories (bbox span < 1 deg) are NOT simplified at all
 *   (only rounded to 4 decimals, ~11m precision).
 * - Larger rings use conservative iterative Douglas-Peucker simplification
 *   with adaptive tolerances (0.015 / 0.035 / 0.06 deg) and closed-loop splitting.
 * - Minifies countries.json without removing or changing any field.
 *
 * Run: node scripts/optimize-data.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const DATA_DIR = path.resolve('public/data');
const GEO_PATH = path.join(DATA_DIR, 'world.geojson');
const COUNTRIES_PATH = path.join(DATA_DIR, 'countries.json');

const TOLERANCES = {
    small: 0.015, // 1° <= span < 3°
    med:   0.035, // 3° <= span < 12°
    large: 0.06   // span >= 12°
};

function countStats(geo) {
    let polys = 0;
    let rings = 0;
    let verts = 0;
    for (const f of geo.features) {
        const g = f.geometry;
        if (g.type === 'Polygon') {
            polys += 1;
            rings += g.coordinates.length;
            for (const r of g.coordinates) verts += r.length;
        } else if (g.type === 'MultiPolygon') {
            polys += g.coordinates.length;
            for (const p of g.coordinates) {
                rings += p.length;
                for (const r of p) verts += r.length;
            }
        }
    }
    return { features: geo.features.length, polys, rings, verts };
}

function bbox(coords) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const walk = a => {
        if (typeof a[0] === 'number') {
            if (a[0] < minX) minX = a[0];
            if (a[0] > maxX) maxX = a[0];
            if (a[1] < minY) minY = a[1];
            if (a[1] > maxY) maxY = a[1];
        } else {
            for (let i = 0; i < a.length; i++) walk(a[i]);
        }
    };
    walk(coords);
    return [minX, minY, maxX, maxY];
}

function ringAreaAbs(ring) {
    let a = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        a += (ring[j][0] * ring[i][1]) - (ring[i][0] * ring[j][1]);
    }
    return Math.abs(a * 0.5);
}

function totalArea(geom) {
    let sum = 0;
    const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
    for (const p of polys) {
        if (p.length > 0) {
            let pa = ringAreaAbs(p[0]);
            for (let i = 1; i < p.length; i++) pa -= ringAreaAbs(p[i]);
            sum += Math.max(0, pa);
        }
    }
    return sum;
}

function perpDistSq(p, a, b) {
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    if (dx !== 0 || dy !== 0) {
        const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
        if (t > 1) {
            dx = p[0] - b[0];
            dy = p[1] - b[1];
            return dx * dx + dy * dy;
        }
        if (t > 0) {
            dx = p[0] - (a[0] + dx * t);
            dy = p[1] - (a[1] + dy * t);
            return dx * dx + dy * dy;
        }
    }
    dx = p[0] - a[0];
    dy = p[1] - a[1];
    return dx * dx + dy * dy;
}

function simplifyDP(pts, tol) {
    const n = pts.length;
    if (n <= 4 || tol <= 0) return pts;
    const tolSq = tol * tol;
    const keep = new Uint8Array(n);
    keep[0] = 1;
    keep[n - 1] = 1;
    const stack = [[0, n - 1]];
    while (stack.length) {
        const [first, last] = stack.pop();
        let maxDist = 0;
        let idx = -1;
        const a = pts[first];
        const b = pts[last];
        for (let i = first + 1; i < last; i++) {
            const d = perpDistSq(pts[i], a, b);
            if (d > maxDist) {
                maxDist = d;
                idx = i;
            }
        }
        if (maxDist > tolSq && idx !== -1) {
            keep[idx] = 1;
            if (idx - first > 1) stack.push([first, idx]);
            if (last - idx > 1) stack.push([idx, last]);
        }
    }
    const out = [];
    for (let i = 0; i < n; i++) {
        if (keep[i]) out.push(pts[i]);
    }
    return out;
}

function roundPt(pt, factor) {
    return [Math.round(pt[0] * factor) / factor, Math.round(pt[1] * factor) / factor];
}

function dedupeAndClose(ring, factor) {
    const out = [];
    for (let i = 0; i < ring.length; i++) {
        const r = roundPt(ring[i], factor);
        if (!out.length || r[0] !== out[out.length - 1][0] || r[1] !== out[out.length - 1][1]) {
            out.push(r);
        }
    }
    if (out.length >= 2 && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) {
        out.push([out[0][0], out[0][1]]);
    }
    return out;
}

function simplifyRing(ring) {
    const [minX, minY, maxX, maxY] = bbox(ring);
    const span = Math.max(maxX - minX, maxY - minY);
    const factor = span < 1 ? 10000 : 1000;
    const rounded = dedupeAndClose(ring, factor);

    // Keep tiny islands and short rings completely unsimplified
    if (rounded.length <= 12 || span < 1) {
        return rounded.length >= 4 ? rounded : dedupeAndClose(ring, 10000);
    }

    const tol = span < 3 ? TOLERANCES.small : (span < 12 ? TOLERANCES.med : TOLERANCES.large);

    // Split closed ring at farthest point from start so DP handles closed loops safely
    let farIdx = Math.floor(rounded.length / 2);
    let farDistSq = -1;
    for (let i = 1; i < rounded.length - 1; i++) {
        const dx = rounded[i][0] - rounded[0][0];
        const dy = rounded[i][1] - rounded[0][1];
        const d = dx * dx + dy * dy;
        if (d > farDistSq) {
            farDistSq = d;
            farIdx = i;
        }
    }

    const merged = simplifyDP(rounded.slice(0, farIdx + 1), tol)
        .slice(0, -1)
        .concat(simplifyDP(rounded.slice(farIdx), tol));
    const finalRing = dedupeAndClose(merged, factor);

    if (finalRing.length >= 4) return finalRing;
    if (rounded.length >= 4) return rounded;
    return dedupeAndClose(ring, 10000);
}

async function main() {
    const origGeoRaw = await fs.readFile(GEO_PATH, 'utf8');
    const origGeo = JSON.parse(origGeoRaw);
    const beforeStats = countStats(origGeo);

    const optGeo = {
        type: 'FeatureCollection',
        features: origGeo.features.map(f => {
            const g = f.geometry;
            const coordinates = g.type === 'Polygon'
                ? g.coordinates.map(simplifyRing)
                : g.coordinates.map(poly => poly.map(simplifyRing));
            return {
                type: 'Feature',
                properties: f.properties,
                geometry: { type: g.type, coordinates }
            };
        })
    };

    const optGeoRaw = JSON.stringify(optGeo);
    const afterStats = countStats(optGeo);

    // Strict integrity verification against original data
    if (afterStats.features !== beforeStats.features ||
        afterStats.polys !== beforeStats.polys ||
        afterStats.rings !== beforeStats.rings) {
        throw new Error(`Topology mismatch: before=${JSON.stringify(beforeStats)} after=${JSON.stringify(afterStats)}`);
    }

    let maxBboxDrift = 0;
    let maxAreaPctDiff = 0;
    let maxAreaIso = '';
    for (let i = 0; i < origGeo.features.length; i++) {
        const a = origGeo.features[i];
        const b = optGeo.features[i];
        if (a.properties.iso !== b.properties.iso) {
            throw new Error(`ISO mismatch at index ${i}`);
        }
        const ba = bbox(a.geometry.coordinates);
        const bb = bbox(b.geometry.coordinates);
        for (let k = 0; k < 4; k++) {
            maxBboxDrift = Math.max(maxBboxDrift, Math.abs(ba[k] - bb[k]));
        }
        const aa = totalArea(a.geometry);
        const ab = totalArea(b.geometry);
        if (aa > 0.01) {
            const pct = Math.abs(aa - ab) / aa * 100;
            if (pct > maxAreaPctDiff) {
                maxAreaPctDiff = pct;
                maxAreaIso = a.properties.iso;
            }
        }
    }

    // Minify countries.json without altering content
    const origCountriesRaw = await fs.readFile(COUNTRIES_PATH, 'utf8');
    const origCountries = JSON.parse(origCountriesRaw);
    const optCountriesRaw = JSON.stringify(origCountries);
    const checkCountries = JSON.parse(optCountriesRaw);
    if (checkCountries.length !== origCountries.length) {
        throw new Error('countries.json length mismatch');
    }

    await fs.writeFile(GEO_PATH, optGeoRaw, 'utf8');
    await fs.writeFile(COUNTRIES_PATH, optCountriesRaw, 'utf8');

    const origGeoBytes = Buffer.byteLength(origGeoRaw, 'utf8');
    const optGeoBytes = Buffer.byteLength(optGeoRaw, 'utf8');
    const origGeoGz = zlib.gzipSync(origGeoRaw).length;
    const optGeoGz = zlib.gzipSync(optGeoRaw).length;

    const origCBytes = Buffer.byteLength(origCountriesRaw, 'utf8');
    const optCBytes = Buffer.byteLength(optCountriesRaw, 'utf8');
    const origCGz = zlib.gzipSync(origCountriesRaw).length;
    const optCGz = zlib.gzipSync(optCountriesRaw).length;

    console.log('world.geojson BEFORE:', beforeStats);
    console.log('world.geojson AFTER: ', afterStats);
    console.log(`world.geojson raw:  ${(origGeoBytes / 1024).toFixed(1)} KB -> ${(optGeoBytes / 1024).toFixed(1)} KB (${(100 - optGeoBytes / origGeoBytes * 100).toFixed(1)}% smaller)`);
    console.log(`world.geojson gzip: ${(origGeoGz / 1024).toFixed(1)} KB -> ${(optGeoGz / 1024).toFixed(1)} KB (${(100 - optGeoGz / origGeoGz * 100).toFixed(1)}% smaller)`);
    console.log(`Max bbox drift: ${maxBboxDrift.toFixed(4)} deg | Max area diff (>0.01 deg^2): ${maxAreaPctDiff.toFixed(2)}% (${maxAreaIso})`);
    console.log(`countries.json (${checkCountries.length} entries) raw:  ${(origCBytes / 1024).toFixed(1)} KB -> ${(optCBytes / 1024).toFixed(1)} KB (${(100 - optCBytes / origCBytes * 100).toFixed(1)}% smaller)`);
    console.log(`countries.json gzip: ${(origCGz / 1024).toFixed(1)} KB -> ${(optCGz / 1024).toFixed(1)} KB (${(100 - optCGz / origCGz * 100).toFixed(1)}% smaller)`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
