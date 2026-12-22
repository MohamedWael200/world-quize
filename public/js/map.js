export class Map2DController {
    constructor(containerEl, { onHover, onClick } = {}) {
        this.container = containerEl;
        this.onHover = onHover;
        this.onClick = onClick;
        this.paths = new Map();
        this.flashTimers = new Map();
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
        const w = 1000, h = 500;
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        svg.classList.add('w-full', 'h-full');

        for (const f of (geojson.features || [])) {
            const iso = f.properties.iso;
            const path = document.createElementNS(svgNS, 'path');
            path.setAttribute('d', this.geometryToPath(f.geometry, w, h));
            path.setAttribute('fill', '#1e293b');
            path.setAttribute('stroke', 'rgba(255,255,255,0.28)');
            path.setAttribute('stroke-width', '0.6');
            path.style.cursor = 'pointer';

            path.addEventListener('mouseenter', () => {
                if (!path.dataset.lockedColor) path.setAttribute('fill', '#facc15');
                if (this.onHover) this.onHover(f.properties);
            });
            path.addEventListener('mouseleave', () => {
                path.setAttribute('fill', path.dataset.lockedColor || '#1e293b');
                if (this.onHover) this.onHover(null);
            });
            path.addEventListener('click', () => {
                if (this.onClick) this.onClick(f.properties);
            });

            this.paths.set(iso, path);
            svg.appendChild(path);
        }

        this.container.innerHTML = '';
        this.container.appendChild(svg);
    }

    setCountryColor(iso, color) {
        const p = this.paths.get(iso);
        if (p) {
            p.dataset.lockedColor = color;
            p.setAttribute('fill', color);
        }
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
        for (const p of this.paths.values()) {
            delete p.dataset.lockedColor;
            p.setAttribute('fill', '#1e293b');
        }
    }

    focusCountry() {
        // 2D SVG viewBox stays full-world in Phase 1/2
    }

    setAutoRotate() {}
}