const WORLD_W = 1000;
const WORLD_H = 500;
const FULL_VIEW = { x: 0, y: 0, w: WORLD_W, h: WORLD_H };

function computeMainRingBox(geometry, project) {
    const polys = geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : (geometry.type === 'MultiPolygon' ? geometry.coordinates : []);
    let best = null;
    let bestArea = -1;
    for (const poly of polys) {
        const ring = poly[0];
        if (!ring || !ring.length) continue;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let i = 0; i < ring.length; i++) {
            const [x, y] = project(ring[i], WORLD_W, WORLD_H);
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
        const area = (maxX - minX) * (maxY - minY);
        if (area > bestArea) {
            bestArea = area;
            best = { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5 };
        }
    }
    return best;
}

export class Map2DController {
    constructor(containerEl, { onHover, onClick } = {}) {
        this.container = containerEl;
        this.onHover = onHover;
        this.onClick = onClick;
        this.paths = new Map();
        this.propsByIso = new Map();
        this.boxesByIso = new Map();
        this.flashTimers = new Map();
        this.svg = null;
        this.hoveredIso = null;
        this.viewBox = { ...FULL_VIEW };
        this._animId = null;
        this._animToken = 0;
    }

    project([lng, lat], width, height) {
        const x = ((lng + 180) / 360) * width;
        const y = ((90 - lat) / 180) * height;
        return [x, y];
    }

    geometryToPath(geometry, w, h) {
        const rings = geometry.type === 'Polygon'
            ? geometry.coordinates
            : geometry.type === 'MultiPolygon'
                ? geometry.coordinates.flat()
                : [];
        return rings.map(ring => {
            if (!ring.length) return '';
            const pts = ring.map(pt => this.project(pt, w, h));
            return 'M' + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L') + 'Z';
        }).join(' ');
    }

    init(geojson) {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', `0 0 ${WORLD_W} ${WORLD_H}`);
        svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        svg.classList.add('w-full', 'h-full');

        this.paths.clear();
        this.propsByIso.clear();
        this.boxesByIso.clear();
        this.hoveredIso = null;
        this.viewBox = { ...FULL_VIEW };

        const frag = document.createDocumentFragment();
        for (const f of (geojson.features || [])) {
            const iso = String(f.properties.iso || '').toUpperCase();
            const path = document.createElementNS(svgNS, 'path');
            path.setAttribute('d', this.geometryToPath(f.geometry, WORLD_W, WORLD_H));
            path.setAttribute('fill', '#1e293b');
            path.setAttribute('stroke', 'rgba(255,255,255,0.28)');
            path.setAttribute('stroke-width', '0.6');
            path.dataset.iso = iso;
            path.style.cursor = 'pointer';

            this.paths.set(iso, path);
            this.propsByIso.set(iso, f.properties);
            const box = computeMainRingBox(f.geometry, (pt, w, h) => this.project(pt, w, h));
            if (box) this.boxesByIso.set(iso, box);
            frag.appendChild(path);
        }
        svg.appendChild(frag);

        // Single delegated event listeners on <svg> instead of 3 listeners × 236 paths (708 listeners)
        svg.addEventListener('pointerover', e => {
            if (e.pointerType === 'touch') return;
            const iso = e.target?.dataset?.iso;
            if (!iso || iso === this.hoveredIso) return;
            this._clearHoverHighlight();
            this.hoveredIso = iso;
            const p = this.paths.get(iso);
            if (p && !p.dataset.lockedColor) p.setAttribute('fill', '#facc15');
            if (this.onHover) this.onHover(this.propsByIso.get(iso) || null);
        });

        svg.addEventListener('pointerout', e => {
            if (e.pointerType === 'touch') return;
            const relatedIso = e.relatedTarget?.dataset?.iso;
            if (relatedIso === this.hoveredIso) return;
            this._clearHoverHighlight();
            if (this.onHover) this.onHover(null);
        });

        svg.addEventListener('click', e => {
            const iso = e.target?.dataset?.iso;
            if (!iso) return;
            const props = this.propsByIso.get(iso);
            if (props && this.onClick) this.onClick(props);
        });

        this.svg = svg;
        this.container.innerHTML = '';
        this.container.appendChild(svg);
    }

    _clearHoverHighlight() {
        if (!this.hoveredIso) return;
        const prev = this.paths.get(this.hoveredIso);
        if (prev) prev.setAttribute('fill', prev.dataset.lockedColor || '#1e293b');
        this.hoveredIso = null;
    }

    _applyViewBox(vb) {
        this.viewBox = vb;
        if (this.svg) {
            this.svg.setAttribute('viewBox', `${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}`);
        }
    }

    cancelCameraAnimation() {
        this._animToken += 1;
        if (this._animId !== null) {
            cancelAnimationFrame(this._animId);
            this._animId = null;
        }
    }

    _animateViewBox(target, { durationMs = 450, onComplete = null } = {}) {
        if (!this.svg) return;
        this.cancelCameraAnimation();

        const start = { ...this.viewBox };
        const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        const dur = reduced ? 0 : Math.max(0, durationMs);
        if (dur === 0) {
            this._applyViewBox(target);
            if (typeof onComplete === 'function') onComplete({ cancelled: false });
            return;
        }

        const token = this._animToken;
        const t0 = performance.now();
        const step = now => {
            if (token !== this._animToken || !this.svg) return;
            const t = Math.min(1, (now - t0) / dur);
            const eased = 1 - Math.pow(1 - t, 3);
            this._applyViewBox({
                x: start.x + (target.x - start.x) * eased,
                y: start.y + (target.y - start.y) * eased,
                w: start.w + (target.w - start.w) * eased,
                h: start.h + (target.h - start.h) * eased
            });
            if (t < 1) {
                this._animId = requestAnimationFrame(step);
            } else {
                this._animId = null;
                if (typeof onComplete === 'function') onComplete({ cancelled: false });
            }
        };
        this._animId = requestAnimationFrame(step);
    }

    setCountryColor(iso, color) {
        const p = this.paths.get(iso);
        if (!p) return;
        if (!color) {
            delete p.dataset.lockedColor;
            p.setAttribute('fill', '#1e293b');
        } else {
            p.dataset.lockedColor = color;
            p.setAttribute('fill', color);
        }
    }

    clearCountryColor(iso) {
        const p = this.paths.get(iso);
        if (!p) return;
        delete p.dataset.lockedColor;
        p.setAttribute('fill', this.hoveredIso === iso ? '#facc15' : '#1e293b');
    }

    flashCountry(iso, color = '#f43f5e', durationMs = 850) {
        const p = this.paths.get(iso);
        if (!p) return;
        const prev = p.dataset.lockedColor || '';
        if (this.flashTimers.has(iso)) clearTimeout(this.flashTimers.get(iso));

        p.setAttribute('fill', color);
        const timer = setTimeout(() => {
            p.setAttribute('fill', prev || '#1e293b');
            this.flashTimers.delete(iso);
        }, durationMs);

        this.flashTimers.set(iso, timer);
    }

    resetColors() {
        for (const timer of this.flashTimers.values()) clearTimeout(timer);
        this.flashTimers.clear();
        this.hoveredIso = null;
        for (const p of this.paths.values()) {
            delete p.dataset.lockedColor;
            p.setAttribute('fill', '#1e293b');
        }
    }

    focusCountry(lat, lng, _alt = null, opts = {}) {
        const cleanIso = opts.iso ? String(opts.iso).toUpperCase() : null;
        const box = cleanIso ? this.boxesByIso.get(cleanIso) : null;
        const isFill = opts.mode === 'fill';

        let cx, cy, targetW;
        if (box) {
            cx = box.cx;
            cy = box.cy;
            const span = Math.max(box.w, box.h * 2);
            const padding = isFill ? 4.2 : 2.8;
            targetW = Math.max(isFill ? 180 : 120, Math.min(WORLD_W, span * padding));
        } else {
            [cx, cy] = this.project([lng, lat], WORLD_W, WORLD_H);
            targetW = isFill ? 420 : 320;
        }

        const targetH = targetW * (WORLD_H / WORLD_W);
        const x = Math.max(0, Math.min(WORLD_W - targetW, cx - targetW * 0.5));
        const y = Math.max(0, Math.min(WORLD_H - targetH, cy - targetH * 0.5));
        this._animateViewBox({ x, y, w: targetW, h: targetH }, { durationMs: opts.durationMs ?? 450, onComplete: opts.onComplete || null });
    }

    resetView({ durationMs = 420, immediate = false, onComplete = null } = {}) {
        this._animateViewBox({ ...FULL_VIEW }, { durationMs: immediate ? 0 : durationMs, onComplete });
    }

    setAutoRotate() {}
}
