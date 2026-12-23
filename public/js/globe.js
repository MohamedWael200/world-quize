const DEFAULT_VIEW = { lat: 24, lng: 25 };

function computeMainPolygonBbox(geometry) {
    if (!geometry || !geometry.coordinates) return null;
    const polys = geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : (geometry.type === 'MultiPolygon' ? geometry.coordinates : []);

    let best = null;
    let bestBoxArea = -1;
    for (const poly of polys) {
        const outer = poly[0];
        if (!outer || !outer.length) continue;
        let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
        for (let i = 0; i < outer.length; i++) {
            const pt = outer[i];
            const lng = pt[0];
            const lat = pt[1];
            if (lng < minLng) minLng = lng;
            if (lng > maxLng) maxLng = lng;
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
        }
        const spanLng = maxLng - minLng;
        const spanLat = maxLat - minLat;
        const boxArea = spanLng * spanLat;
        if (boxArea > bestBoxArea) {
            bestBoxArea = boxArea;
            best = {
                minLng,
                maxLng,
                minLat,
                maxLat,
                spanLng,
                spanLat,
                cLat: (minLat + maxLat) * 0.5,
                cLng: (minLng + maxLng) * 0.5
            };
        }
    }
    return best;
}

function prefersReducedMotion() {
    try {
        return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
        return false;
    }
}

function shortestLngDelta(fromLng, toLng) {
    let delta = ((toLng - fromLng + 540) % 360) - 180;
    if (delta < -180) delta += 360;
    return delta;
}

export class GlobeController {
    constructor(containerEl, { onHover, onClick, onContextLost } = {}) {
        this.container = containerEl;
        this.onHover = onHover;
        this.onClick = onClick;
        this.onContextLost = onContextLost;
        this.globe = null;
        this.polygons = [];
        this.bboxesByIso = new Map();
        this.hoveredIso = null;
        this.colorMap = new Map();
        this.flashTimers = new Map();
        this.isMobile = GlobeController.detectMobile();
        this.isActive = true;
        this.isPaused = false;
        this._colorUpdatePending = false;
        this._resizeTimer = null;
        this._resizeObserver = null;
        this._cameraAnimId = null;
        this._cameraAnimToken = 0;
        this._controls = null;
        this._minAltitude = 0.22;
        this._maxAltitude = 3.4;
        this._boundControlsStart = () => {
            // Immediately yield camera control whenever user drags, rotates, or pinches
            this.cancelCameraAnimation();
            if (this._controls) this._controls.autoRotate = false;
        };
        this._boundWindowResize = () => this._scheduleResize();
        this._boundVisibilityChange = () => this._handleVisibilityChange();
        this._boundContextLost = e => {
            e.preventDefault();
            this.cancelCameraAnimation();
            this.pause();
            if (this.onContextLost) this.onContextLost();
        };
        this._canvasEl = null;
    }

    static detectMobile() {
        try {
            const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
            return Boolean(coarse || window.innerWidth <= 768);
        } catch {
            return false;
        }
    }

    static isWebGLAvailable() {
        try {
            const canvas = document.createElement('canvas');
            return !!(window.WebGLRenderingContext && (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')));
        } catch {
            return false;
        }
    }

    _indexCountryBboxes(features) {
        this.bboxesByIso.clear();
        for (const f of features) {
            const iso = String(f.properties?.iso || '').toUpperCase();
            if (!iso) continue;
            const bbox = computeMainPolygonBbox(f.geometry);
            if (bbox) this.bboxesByIso.set(iso, bbox);
        }
    }

    getAspect() {
        const w = this.container?.clientWidth || window.innerWidth || 1200;
        const h = this.container?.clientHeight || window.innerHeight || 800;
        return h > 0 ? w / h : 1.5;
    }

    getDefaultAltitude() {
        const aspect = this.getAspect();
        if (aspect < 0.85) return 2.95; // tall portrait mobile
        if (aspect < 1.15) return 2.65; // near-square tablet/mobile
        return 2.35;                    // desktop & landscape
    }

    computeFocusAltitude(bbox, { mode = 'default' } = {}) {
        const isFill = mode === 'fill';
        const aspect = this.getAspect();
        const minAlt = isFill ? 0.72 : 0.38;
        const maxAlt = Math.min(this._maxAltitude, aspect < 1 ? 3.1 : 2.6);

        if (!bbox) return Math.min(maxAlt, Math.max(minAlt, this.getDefaultAltitude() * 0.85));

        const cosLat = Math.max(0.35, Math.cos((bbox.cLat * Math.PI) / 180));
        const effLng = bbox.spanLng * cosLat;
        const effLat = bbox.spanLat;

        const vFovRad = (50 * Math.PI) / 180;
        const safeAspect = Math.max(0.55, Math.min(aspect || 1.5, 2.6));
        const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * safeAspect);

        // Smaller viewport fill ratio in Fill mode keeps surrounding borders/neighbors visible
        const fillRatio = isFill ? 0.24 : 0.32;
        const halfLat = (effLat * Math.PI) / 360;
        const halfLng = (effLng * Math.PI) / 360;

        const altFor = (halfSpan, halfFov) => {
            const padded = Math.max(halfSpan, 0.015);
            const clampedSpan = Math.min(padded, 1.05);
            const targetView = Math.max(0.06, halfFov * fillRatio);
            const dist = Math.cos(clampedSpan) + Math.sin(clampedSpan) / Math.tan(targetView);
            return dist - 1;
        };

        const rawAlt = Math.max(altFor(halfLat, vFovRad / 2), altFor(halfLng, hFovRad / 2));
        return Number(Math.max(minAlt, Math.min(maxAlt, rawAlt)).toFixed(2));
    }

    init(geojson) {
        if (!GlobeController.isWebGLAvailable()) {
            throw new Error('WEBGL_UNAVAILABLE');
        }
        if (this.globe) {
            this.resize();
            return;
        }

        this.isMobile = GlobeController.detectMobile();
        this.polygons = geojson.features || [];
        this._indexCountryBboxes(this.polygons);

        const rendererConfig = {
            antialias: !this.isMobile,
            alpha: true,
            powerPreference: this.isMobile ? 'default' : 'high-performance'
        };

        this.globe = Globe({ animateIn: false, rendererConfig })(this.container)
            .backgroundColor('rgba(0,0,0,0)')
            .globeImageUrl('https://unpkg.com/three-globe@2.31.1/example/img/earth-dark.jpg')
            .showAtmosphere(!this.isMobile)
            .atmosphereColor('#facc15')
            .atmosphereAltitude(0.14)
            .polygonsTransitionDuration(0)
            .polygonCapCurvatureResolution(this.isMobile ? 7 : 5)
            .polygonsData(this.polygons)
            .polygonAltitude(this.isMobile ? 0.008 : 0.012)
            .polygonCapColor(d => this.getCapColor(d))
            .polygonSideColor(() => (this.isMobile ? 'rgba(0, 0, 0, 0)' : 'rgba(255, 255, 255, 0.08)'))
            .polygonStrokeColor(() => 'rgba(255, 255, 255, 0.28)')
            .onPolygonHover(d => {
                // Skip hover polygon updates on touch/mobile devices to avoid GPU churn while dragging
                if (this.isMobile) return;
                const nextIso = d ? d.properties.iso : null;
                if (nextIso === this.hoveredIso) return;
                this.hoveredIso = nextIso;
                this.refreshColors();
                if (this.onHover) this.onHover(d ? d.properties : null);
            })
            .onPolygonClick(d => {
                if (d && this.onClick) this.onClick(d.properties);
            });

        // Cap pixel ratio to prevent extreme GPU fill-rate load on high-DPR mobile screens
        const renderer = typeof this.globe.renderer === 'function' ? this.globe.renderer() : null;
        if (renderer) {
            const maxDpr = this.isMobile ? 1.5 : 2;
            const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
            renderer.setPixelRatio(dpr);
            if (renderer.domElement) {
                this._canvasEl = renderer.domElement;
                this._canvasEl.style.touchAction = 'none';
                this._canvasEl.addEventListener('webglcontextlost', this._boundContextLost, false);
            }
        }

        const controls = this.globe.controls();
        if (controls) {
            this._controls = controls;
            const radius = typeof this.globe.getGlobeRadius === 'function' ? this.globe.getGlobeRadius() : 100;
            controls.minDistance = radius * (1 + this._minAltitude);
            controls.maxDistance = radius * (1 + this._maxAltitude);
            controls.enablePan = false;
            controls.rotateSpeed = this.isMobile ? 0.65 : 0.8;
            controls.zoomSpeed = this.isMobile ? 0.75 : 0.9;
            controls.autoRotate = !this.isMobile;
            controls.autoRotateSpeed = 0.4;
            controls.enableDamping = true;
            controls.dampingFactor = 0.08;
            controls.addEventListener('start', this._boundControlsStart);
        }

        this.resize();
        this.globe.pointOfView({
            lat: DEFAULT_VIEW.lat,
            lng: DEFAULT_VIEW.lng,
            altitude: this.getDefaultAltitude()
        }, 0);

        if (typeof ResizeObserver === 'function' && this.container) {
            this._resizeObserver = new ResizeObserver(() => this._scheduleResize());
            this._resizeObserver.observe(this.container);
        } else {
            window.addEventListener('resize', this._boundWindowResize, { passive: true });
        }

        document.addEventListener('visibilitychange', this._boundVisibilityChange);
        this._handleVisibilityChange();
    }

    isInitialized() {
        return Boolean(this.globe);
    }

    // Only update polygon cap colors (NEVER re-evaluate polygonAltitude, which rebuilds all 3D geometry)
    refreshColors() {
        if (!this.globe || this._colorUpdatePending) return;
        this._colorUpdatePending = true;
        requestAnimationFrame(() => {
            this._colorUpdatePending = false;
            if (!this.globe) return;
            this.globe.polygonCapColor(p => this.getCapColor(p));
        });
    }

    // Backwards-compatible alias
    refreshPolygons() {
        this.refreshColors();
    }

    getCapColor(feature) {
        const iso = feature.properties.iso;
        if (this.colorMap.has(iso)) return this.colorMap.get(iso);
        if (iso === this.hoveredIso) return 'rgba(250, 204, 21, 0.72)';
        return 'rgba(30, 41, 59, 0.75)';
    }

    setCountryColor(iso, color) {
        if (!color) {
            this.colorMap.delete(iso);
        } else {
            this.colorMap.set(iso, color);
        }
        this.refreshColors();
    }

    clearCountryColor(iso) {
        this.colorMap.delete(iso);
        this.refreshColors();
    }

    flashCountry(iso, color = '#f43f5e', durationMs = 850) {
        const prevColor = this.colorMap.get(iso);
        if (this.flashTimers.has(iso)) {
            clearTimeout(this.flashTimers.get(iso));
        }
        this.colorMap.set(iso, color);
        this.refreshColors();

        const timer = setTimeout(() => {
            if (prevColor) {
                this.colorMap.set(iso, prevColor);
            } else {
                this.colorMap.delete(iso);
            }
            this.flashTimers.delete(iso);
            this.refreshColors();
        }, durationMs);

        this.flashTimers.set(iso, timer);
    }

    resetColors() {
        for (const timer of this.flashTimers.values()) clearTimeout(timer);
        this.flashTimers.clear();
        this.colorMap.clear();
        this.hoveredIso = null;
        this.refreshColors();
    }

    cancelCameraAnimation() {
        this._cameraAnimToken += 1;
        if (this._cameraAnimId !== null) {
            cancelAnimationFrame(this._cameraAnimId);
            this._cameraAnimId = null;
        }
    }

    _animateTo(target, { durationMs = 650, onComplete = null } = {}) {
        if (!this.globe) return;
        this.cancelCameraAnimation();

        const clampedAlt = Math.max(this._minAltitude, Math.min(this._maxAltitude, target.altitude));
        const clampedLat = Math.max(-85, Math.min(85, target.lat));
        const goal = { lat: clampedLat, lng: target.lng, altitude: clampedAlt };

        const effectiveDuration = prefersReducedMotion() ? 0 : Math.max(0, durationMs);
        if (effectiveDuration === 0 || !this.isActive || document.hidden) {
            this.globe.pointOfView(goal, 0);
            if (typeof onComplete === 'function') onComplete({ cancelled: false });
            return;
        }

        const start = this.globe.pointOfView() || { lat: DEFAULT_VIEW.lat, lng: DEFAULT_VIEW.lng, altitude: this.getDefaultAltitude() };
        const dLat = goal.lat - start.lat;
        const dLng = shortestLngDelta(start.lng, goal.lng);
        const dAlt = goal.altitude - start.altitude;

        // Skip animation when camera is already essentially at the target
        if (Math.abs(dLat) < 0.25 && Math.abs(dLng) < 0.25 && Math.abs(dAlt) < 0.02) {
            this.globe.pointOfView(goal, 0);
            if (typeof onComplete === 'function') onComplete({ cancelled: false });
            return;
        }

        const token = this._cameraAnimToken;
        const t0 = performance.now();

        const step = now => {
            if (token !== this._cameraAnimToken || !this.globe) return;
            const elapsed = now - t0;
            const t = Math.min(1, elapsed / effectiveDuration);
            // Smooth ease-out cubic
            const eased = 1 - Math.pow(1 - t, 3);
            this.globe.pointOfView({
                lat: start.lat + dLat * eased,
                lng: start.lng + dLng * eased,
                altitude: start.altitude + dAlt * eased
            }, 0);

            if (t < 1) {
                this._cameraAnimId = requestAnimationFrame(step);
            } else {
                this._cameraAnimId = null;
                if (typeof onComplete === 'function') onComplete({ cancelled: false });
            }
        };

        this._cameraAnimId = requestAnimationFrame(step);
    }

    focusCountry(lat, lng, altitude = null, opts = {}) {
        if (!this.globe) return;
        const controls = this._controls || this.globe.controls();
        if (controls) controls.autoRotate = false;

        const cleanIso = opts.iso ? String(opts.iso).toUpperCase() : null;
        const bbox = cleanIso ? this.bboxesByIso.get(cleanIso) : null;
        const targetLat = bbox ? bbox.cLat : lat;
        const targetLng = bbox ? bbox.cLng : lng;
        const targetAlt = (typeof altitude === 'number' && Number.isFinite(altitude))
            ? altitude
            : this.computeFocusAltitude(bbox, { mode: opts.mode || 'default' });

        this._animateTo(
            { lat: targetLat, lng: targetLng, altitude: targetAlt },
            { durationMs: opts.durationMs ?? 650, onComplete: opts.onComplete || null }
        );
    }

    focusCountryByIso(iso, opts = {}) {
        const cleanIso = String(iso || '').toUpperCase();
        const bbox = this.bboxesByIso.get(cleanIso);
        if (!bbox) return;
        this.focusCountry(bbox.cLat, bbox.cLng, null, { ...opts, iso: cleanIso });
    }

    resetView({ durationMs = 600, immediate = false, resumeAutoRotate = false, onComplete = null } = {}) {
        if (!this.globe) return;
        const controls = this._controls || this.globe.controls();
        if (controls && !resumeAutoRotate) controls.autoRotate = false;

        this._animateTo(
            { lat: DEFAULT_VIEW.lat, lng: DEFAULT_VIEW.lng, altitude: this.getDefaultAltitude() },
            {
                durationMs: immediate ? 0 : durationMs,
                onComplete: info => {
                    if (controls && resumeAutoRotate && !this.isMobile) {
                        controls.autoRotate = true;
                    }
                    if (typeof onComplete === 'function') onComplete(info);
                }
            }
        );
    }

    setAutoRotate(enabled) {
        const controls = this._controls || (this.globe && this.globe.controls());
        if (controls) {
            controls.autoRotate = Boolean(enabled) && !this.isMobile;
        }
    }

    setActive(active) {
        this.isActive = Boolean(active);
        if (this.isActive && !document.hidden) {
            this.resume();
            this.resize();
        } else {
            this.cancelCameraAnimation();
            this.pause();
        }
    }

    pause() {
        if (!this.globe || this.isPaused) return;
        this.isPaused = true;
        this.cancelCameraAnimation();
        if (typeof this.globe.pauseAnimation === 'function') {
            this.globe.pauseAnimation();
        }
    }

    resume() {
        if (!this.globe || !this.isPaused) return;
        this.isPaused = false;
        if (typeof this.globe.resumeAnimation === 'function') {
            this.globe.resumeAnimation();
        }
    }

    _handleVisibilityChange() {
        if (document.hidden || !this.isActive) {
            this.pause();
        } else {
            this.resume();
        }
    }

    _scheduleResize() {
        if (this._resizeTimer) clearTimeout(this._resizeTimer);
        this._resizeTimer = setTimeout(() => {
            this._resizeTimer = null;
            this.resize();
        }, 120);
    }

    resize() {
        if (!this.globe || !this.container || !this.isActive) return;
        const w = this.container.clientWidth;
        const h = this.container.clientHeight;
        if (w > 0 && h > 0) {
            this.globe.width(w);
            this.globe.height(h);
        }
    }

    dispose() {
        this.cancelCameraAnimation();
        for (const timer of this.flashTimers.values()) clearTimeout(timer);
        this.flashTimers.clear();
        if (this._resizeTimer) clearTimeout(this._resizeTimer);
        if (this._resizeObserver) {
            this._resizeObserver.disconnect();
            this._resizeObserver = null;
        }
        window.removeEventListener('resize', this._boundWindowResize);
        document.removeEventListener('visibilitychange', this._boundVisibilityChange);
        if (this._controls) {
            this._controls.removeEventListener('start', this._boundControlsStart);
            this._controls = null;
        }
        if (this._canvasEl) {
            this._canvasEl.removeEventListener('webglcontextlost', this._boundContextLost);
            this._canvasEl = null;
        }
        this.pause();
        if (this.globe && typeof this.globe._destructor === 'function') {
            this.globe._destructor();
        }
        this.globe = null;
    }
}
