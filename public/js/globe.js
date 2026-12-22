export class GlobeController {
    constructor(containerEl, { onHover, onClick } = {}) {
        this.container = containerEl;
        this.onHover = onHover;
        this.onClick = onClick;
        this.globe = null;
        this.polygons = [];
        this.hoveredIso = null;
        this.colorMap = new Map();
        this.flashTimers = new Map();
    }

    static isWebGLAvailable() {
        try {
            const canvas = document.createElement('canvas');
            return !!(window.WebGLRenderingContext && (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')));
        } catch {
            return false;
        }
    }

    init(geojson) {
        if (!GlobeController.isWebGLAvailable()) {
            throw new Error('WEBGL_UNAVAILABLE');
        }
        this.polygons = geojson.features || [];

        this.globe = Globe()(this.container)
            .backgroundColor('rgba(0,0,0,0)')
            .globeImageUrl('https://unpkg.com/three-globe@2.31.1/example/img/earth-dark.jpg')
            .showAtmosphere(true)
            .atmosphereColor('#facc15')
            .atmosphereAltitude(0.14)
            .polygonsData(this.polygons)
            .polygonAltitude(d => (d.properties.iso === this.hoveredIso ? 0.045 : 0.012))
            .polygonCapColor(d => this.getCapColor(d))
            .polygonSideColor(() => 'rgba(255, 255, 255, 0.08)')
            .polygonStrokeColor(() => 'rgba(255, 255, 255, 0.28)')
            .onPolygonHover(d => {
                this.hoveredIso = d ? d.properties.iso : null;
                this.refreshPolygons();
                if (this.onHover) this.onHover(d ? d.properties : null);
            })
            .onPolygonClick(d => {
                if (d && this.onClick) this.onClick(d.properties);
            });

        this.globe.controls().autoRotate = true;
        this.globe.controls().autoRotateSpeed = 0.4;
        this.globe.controls().enableDamping = true;
        this.resize();
        window.addEventListener('resize', () => this.resize());
    }

    refreshPolygons() {
        if (!this.globe) return;
        this.globe
            .polygonAltitude(p => (p.properties.iso === this.hoveredIso ? 0.045 : 0.012))
            .polygonCapColor(p => this.getCapColor(p));
    }

    getCapColor(feature) {
        const iso = feature.properties.iso;
        if (this.colorMap.has(iso)) return this.colorMap.get(iso);
        if (iso === this.hoveredIso) return 'rgba(250, 204, 21, 0.72)';
        return 'rgba(30, 41, 59, 0.75)';
    }

    setCountryColor(iso, color) {
        this.colorMap.set(iso, color);
        this.refreshPolygons();
    }

    flashCountry(iso, color = '#f43f5e', durationMs = 850) {
        const prevColor = this.colorMap.get(iso);
        if (this.flashTimers.has(iso)) {
            clearTimeout(this.flashTimers.get(iso));
        }
        this.colorMap.set(iso, color);
        this.refreshPolygons();

        const timer = setTimeout(() => {
            if (prevColor) {
                this.colorMap.set(iso, prevColor);
            } else {
                this.colorMap.delete(iso);
            }
            this.flashTimers.delete(iso);
            this.refreshPolygons();
        }, durationMs);

        this.flashTimers.set(iso, timer);
    }

    resetColors() {
        for (const timer of this.flashTimers.values()) clearTimeout(timer);
        this.flashTimers.clear();
        this.colorMap.clear();
        this.refreshPolygons();
    }

    focusCountry(lat, lng, altitude = 1.55) {
        if (!this.globe) return;
        this.globe.controls().autoRotate = false;
        this.globe.pointOfView({ lat, lng, altitude }, 900);
    }

    setAutoRotate(enabled) {
        if (this.globe && this.globe.controls()) {
            this.globe.controls().autoRotate = Boolean(enabled);
        }
    }

    resize() {
        if (!this.globe || !this.container) return;
        const w = this.container.clientWidth;
        const h = this.container.clientHeight;
        if (w > 0 && h > 0) {
            this.globe.width(w);
            this.globe.height(h);
        }
    }
}