// Apple の地図（MapKit JS 6）の代役。使うところだけ。ヘッドレスのテストでは本物を読めない（トークンが要る）ため。
// ふるまいは、本物を動かして見たとおり（2026-12-22。同じ確かめを本物と代役の両方に流す：scripts/mapkit-check.mjs）：
//  ・ピンのタップは、ピンの要素の click と select だけ（single-tap は来ない）。地図のタップは single-tap と deselect
//  ・padding の内側のまんなかが center。ロゴとボタンも padding の内側に出る
//  ・動かしている途中は何も知らせない。終わりに region-change-end
//  ・左右はつながっている。引きすぎない・北と南の端で止まる
(() => {
  const SIZE = 256, MAX_D = 9934310;
  const merc = (lat) => { const s = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  const unmerc = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
  const wrap = (x) => ((x % 1) + 1) % 1;
  const must = (ok, what) => { if (!ok) throw new TypeError(`[MapKit の代役] ${what}`); };
  class Coordinate { constructor(latitude = 0, longitude = 0) { must(Number.isFinite(latitude) && Number.isFinite(longitude), 'Coordinate は数'); Object.assign(this, { latitude, longitude }); } }
  class CoordinateSpan { constructor(latitudeDelta = 0, longitudeDelta = 0) { Object.assign(this, { latitudeDelta, longitudeDelta }); } }
  class CoordinateRegion { constructor(center, span) { must(center instanceof Coordinate && span instanceof CoordinateSpan, 'CoordinateRegion'); Object.assign(this, { center, span }); } }
  class Padding { constructor(top = 0, right = 0, bottom = 0, left = 0) { must([top, right, bottom, left].every(Number.isFinite), 'Padding は数'); Object.assign(this, { top, right, bottom, left }); } }
  const ev = (type, o = {}) => Object.assign(new Event(type), o);
  class Annotation extends EventTarget {
    constructor(coordinate, factory, options = {}) {
      super(); must(coordinate instanceof Coordinate, 'Annotation の場所');
      const known = ['size', 'anchorOffset', 'calloutEnabled', 'animates', 'accessibilityLabel', 'displayPriority', 'collisionMode', 'title', 'data'];
      Object.keys(options).forEach((k) => must(known.includes(k), `Annotation にない設定：${k}`));
      Object.assign(this, { coordinate, options, map: null, factory });
    }
    get element() { return (this.el ??= this.factory(this.coordinate, this.options)); }
  }
  const OPTIONS = ['colorScheme', 'isRotationEnabled', 'showsCompass', 'showsScale', 'showsMapTypeControl', 'showsZoomControl', 'tintColor', 'padding', 'region', 'center', 'cameraDistance'];
  class Map extends EventTarget {
    constructor(parent, options = {}) {
      super(); must(parent instanceof Element, '地図を入れる要素');
      Object.keys(options).forEach((k) => must(OPTIONS.includes(k), `Map にない設定：${k}`));
      must(started, 'init の前に地図を作った');
      const el = this.element = document.createElement('div'); el.className = 'mk-map-view';
      el.style.cssText = 'position:absolute;inset:0;overflow:hidden;background:#dfe6e3;touch-action:none;user-select:none';
      el.innerHTML = '<div class="mk-pins" style="position:absolute;inset:0"></div><div class="mk-controls-container" style="position:absolute;pointer-events:none"><b class="mk-logo" style="position:absolute;left:8px;bottom:6px;font:11px sans-serif">Apple Maps（代役）</b><div class="mk-zoom-control" style="position:absolute;right:8px;bottom:8px;pointer-events:auto"><button type="button" class="mk-zoom-in">＋</button><button type="button" class="mk-zoom-out">−</button></div></div>';
      if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
      parent.append(el);
      Object.assign(this, { annotations: [], pad: options.padding || new Padding(), cx: 0.5, cy: 0.5, d: MAX_D, parent });
      maps.push(this);
      if (options.region) this.region = options.region;
      if (options.center) this.center = options.center;
      if (options.cameraDistance) this.cameraDistance = options.cameraDistance;
      if (options.showsZoomControl === false) el.querySelector('.mk-zoom-control').remove();
      el.querySelector('.mk-zoom-in')?.addEventListener('click', () => this.zoom(0.5));
      el.querySelector('.mk-zoom-out')?.addEventListener('click', () => this.zoom(2));
      this.watch = new ResizeObserver(() => this.paint()); this.watch.observe(el);
      let from = null, moved = false;
      el.addEventListener('pointerdown', (e) => { if (!e.target.closest('.mk-controls-container')) { from = [e.clientX, e.clientY]; moved = false; } });
      const move = (e) => {
        if (!from || !this.element) return;
        const dx = e.clientX - from[0], dy = e.clientY - from[1];
        if (!moved && Math.hypot(dx, dy) < 6) return;
        if (!moved) { moved = true; this.dispatchEvent(ev('scroll-start')); this.dispatchEvent(ev('region-change-start')); }
        from = [e.clientX, e.clientY]; this.cx = wrap(this.cx - dx / this.world()); this.cy -= dy / this.world(); this.paint();
      };
      const up = () => { if (from && moved) { this.dispatchEvent(ev('region-change-end')); this.dispatchEvent(ev('scroll-end')); } from = null; };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
      this.off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
      el.addEventListener('click', (e) => {
        if (moved || e.target.closest('.mk-controls-container')) return;
        const a = this.annotations.find((x) => x.element.contains(e.target));
        if (a) { this.dispatchEvent(ev('select', { annotation: a })); return; }
        this.dispatchEvent(ev('single-tap', { pointOnPage: new DOMPoint(e.pageX, e.pageY), domEvents: [e] }));
        this.dispatchEvent(ev('deselect'));
      });
    }
    size() { const w = this.parent.clientWidth || 1, h = this.parent.clientHeight || 1; return { w, h, iw: Math.max(1, w - this.pad.left - this.pad.right), ih: Math.max(1, h - this.pad.top - this.pad.bottom) }; }
    world() { return SIZE * 4 * (MAX_D / this.d); }   // 世界の幅（px）。いちばん引いて 1024px
    changed() { this.paint(); setTimeout(() => this.element && this.dispatchEvent(ev('region-change-end')), 0); }
    zoom(k) { this.dispatchEvent(ev('zoom-start')); this.d = Math.min(MAX_D, this.d * k); this.changed(); this.dispatchEvent(ev('zoom-end')); }
    at(lat, lng) {   // 地図の枠の左上からの位置
      const s = this.size(), W = this.world(); let dx = wrap(lng / 360 + 0.5) - this.cx; dx -= Math.round(dx);
      return { x: this.pad.left + s.iw / 2 + dx * W, y: this.pad.top + s.ih / 2 + (merc(lat) - this.cy) * W };
    }
    paint() {
      if (!this.element) return;
      const s = this.size(), half = s.h / 2 / this.world();
      this.cy = Math.min(1 - half, Math.max(half, this.cy));
      const c = this.element.querySelector('.mk-controls-container'); c.style.inset = `${this.pad.top}px ${this.pad.right}px ${this.pad.bottom}px ${this.pad.left}px`;
      for (const a of this.annotations) {
        const p = this.at(a.coordinate.latitude, a.coordinate.longitude), o = a.options, off = o.anchorOffset || { x: 0, y: 0 }, { width: w, height: h } = o.size;
        a.element.style.position = 'absolute'; a.element.style.left = '0'; a.element.style.top = '0';
        a.element.style.transform = `translate(${(p.x - w / 2 - off.x).toFixed(1)}px, ${(p.y - h - off.y).toFixed(1)}px)`;
      }
    }
    get center() { return new Coordinate(unmerc(this.cy), (this.cx - 0.5) * 360); }
    set center(c) { this.cx = wrap(c.longitude / 360 + 0.5); this.cy = merc(c.latitude); this.changed(); }
    get cameraDistance() { return this.d; }
    set cameraDistance(d) { this.d = Math.min(MAX_D, d); this.changed(); }
    get padding() { return this.pad; }
    set padding(p) { must(p instanceof Padding, 'padding'); this.pad = p; this.changed(); }
    get region() {
      const s = this.size(), W = this.world(), y = s.ih / 2 / W;
      return new CoordinateRegion(this.center, new CoordinateSpan(unmerc(this.cy - y) - unmerc(this.cy + y), (s.iw / W) * 360));
    }
    set region(r) {
      must(r instanceof CoordinateRegion, 'region');
      const s = this.size(), { latitude: lat } = r.center, y = merc(lat - r.span.latitudeDelta / 2) - merc(lat + r.span.latitudeDelta / 2);
      const W = Math.min(s.iw / Math.max(r.span.longitudeDelta / 360, 1e-9), s.ih / Math.max(y, 1e-9));
      this.d = Math.min(MAX_D, MAX_D * SIZE * 4 / W); this.center = r.center;
    }
    addAnnotation(a) { must(a instanceof Annotation, 'addAnnotation'); if (!this.annotations.includes(a)) { this.annotations.push(a); a.map = this; this.element.querySelector('.mk-pins').append(a.element); this.paint(); } return a; }
    addAnnotations(l) { l.forEach((a) => this.addAnnotation(a)); return l; }
    removeAnnotation(a) { this.annotations = this.annotations.filter((x) => x !== a); a.map = null; a.element.remove(); return a; }
    showItems(list, { padding = new Padding(), minimumSpan = new CoordinateSpan() } = {}) {
      this.addAnnotations(list); if (!list.length) return list;
      const lat = list.map((a) => a.coordinate.latitude); let lng = list.map((a) => a.coordinate.longitude);
      if (Math.max(...lng) - Math.min(...lng) > 180) lng = lng.map((x) => (x < 0 ? x + 360 : x));
      const s = this.size(), y0 = merc(Math.max(...lat)), y1 = merc(Math.min(...lat)), x0 = Math.min(...lng) / 360, x1 = Math.max(...lng) / 360;
      const big = (o) => Math.max(...list.map((a) => a.options.size[o]));
      const W = Math.min((s.iw - padding.left - padding.right - big('width')) / Math.max(x1 - x0, minimumSpan.longitudeDelta / 360), (s.ih - padding.top - padding.bottom - big('height')) / Math.max(y1 - y0, minimumSpan.latitudeDelta / 360));
      this.d = Math.min(MAX_D, MAX_D * SIZE * 4 / Math.max(1, W));
      this.center = new Coordinate(unmerc((y0 + y1) / 2), (((x0 + x1) * 180 + 180) % 360) - 180);
      return list;
    }
    convertCoordinateToPointOnPage(c) { const p = this.at(c.latitude, c.longitude), r = this.element.getBoundingClientRect(); return new DOMPoint(p.x + r.left + window.scrollX, p.y + r.top + window.scrollY); }
    convertPointOnPageToCoordinate(p) {
      const s = this.size(), W = this.world(), r = this.element.getBoundingClientRect();
      const x = this.cx + (p.x - r.left - window.scrollX - this.pad.left - s.iw / 2) / W, y = this.cy + (p.y - r.top - window.scrollY - this.pad.top - s.ih / 2) / W;
      return new Coordinate(unmerc(y), (wrap(x) - 0.5) * 360);
    }
    destroy() { this.watch.disconnect(); this.off(); maps.splice(maps.indexOf(this), 1); this.element.remove(); this.element = null; }
  }
  let started = false;
  const maps = [];
  const mk = Object.assign(new EventTarget(), { version: '6 の代役', maps, Coordinate, CoordinateSpan, CoordinateRegion, Padding, language: '',
    init({ authorizationCallback, language }) {
      must(!started, 'init を2回呼んだ'); started = true; mk.language = language;
      authorizationCallback((t) => { must(typeof t === 'string', 'トークンは文字'); mk.token = t; mk.dispatchEvent(ev('configuration-change', { status: 'Initialized' })); });
    },
    // 読みこむまでは Map などがない（本物と同じ）
    async load(libs) { must(libs.every((l) => ['map', 'annotations'].includes(l)), `読まない部品：${libs}`); mk.Map = Map; mk.Annotation = Annotation; return mk; },
    refuse(status = 'Unauthorized') { mk.dispatchEvent(ev('error', { status })); },   // 代役だけ：Apple に断られたことにする
    ColorScheme: { Light: 'light' }, FeatureVisibility: { Hidden: 'hidden', Adaptive: 'adaptive', Visible: 'visible' },
    AnnotationDisplayPriority: { Low: 250, High: 750, Required: 1000 }, AnnotationCollisionMode: { Rectangle: 'rectangle', Circle: 'circle', None: 'none' } });
  window.mapkit = mk;
})();
