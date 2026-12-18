/**
 * FlipBook — Mobile-Hardened 60fps Vertical 3D Book Engine
 *
 * Designed specifically for smooth, crash-free performance across
 * iOS Safari, Android Chrome, and WhatsApp/Instagram in-app browsers:
 *  - Active 3-page DOM/GPU window (inactive pages set to display:none)
 *  - Only GPU-composited properties animated (transform & opacity) — ZERO CPU repaints!
 *  - Direct perspective() on each page (no nested preserve-3d WebKit z-fighting!)
 *  - Bulletproof touch/pointer recovery (primary-pointer guard, blur/cancel reset)
 *  - Smart single-turn jumps on slider scrubbing (never queues 16 overlapping animations)
 */

const TURN_ANGLE = -104;

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function resolveAsset(path) {
  if (!path) return '';
  return /^https?:\/\//i.test(path)
    ? path
    : `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
}

export class FlipBook {
  constructor(container, options) {
    this.container = container;
    this.viewport = container.closest('.book-viewport') || container.parentElement;
    this.pages = [...(options.pages || [])];
    this.aspectRatio = options.aspectRatio || 0.6;
    this.onChange = options.onChange || (() => {});
    this.onFlipStart = options.onFlipStart || (() => {});
    this.onHotspotClick = options.onHotspotClick || (() => {});

    this.currentPage = 0;
    this.pageRecords = []; // { el, shadeEl, underEl, imgEl, loaded }
    this.dragState = null;
    this.activeAnims = new Map(); // pageIndex -> rafId
    this.pageProgress = new Map(); // pageIndex -> [0..1]
    this.preloadedUrls = new Set();
    this.isZoomed = false;

    this._onResize = this._measure.bind(this);
    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onAbortDrag = this._abortDrag.bind(this);

    this._build();
    this._measure();

    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', () => setTimeout(() => this._measure(), 120));
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onAbortDrag);
    window.addEventListener('blur', this._onAbortDrag);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._onAbortDrag();
    });

    if (this.viewport) {
      this.viewport.addEventListener('pointerdown', this._onPointerDown);
    }

    if (typeof ResizeObserver !== 'undefined' && this.viewport) {
      this._resizeObserver = new ResizeObserver(() => this._measure());
      this._resizeObserver.observe(this.viewport);
    }

    this._emitChange(false);
  }

  setZoomed(zoomed) {
    this.isZoomed = Boolean(zoomed);
    if (this.isZoomed) {
      this._abortDrag();
      this._clearPeek();
    }
  }

  refreshLayout() {
    this._measure();
  }

  _build() {
    this.container.innerHTML = '';
    this.pageRecords = [];

    const vbook = document.createElement('div');
    vbook.className = 'vbook';
    this.bookEl = vbook;

    const shadow = document.createElement('div');
    shadow.className = 'vbook__shadow';
    vbook.appendChild(shadow);

    const stack = document.createElement('div');
    stack.className = 'vbook__stack';
    this.stackEl = stack;
    vbook.appendChild(stack);

    this.pages.forEach((page, index) => {
      const record = this._createPageRecord(page, index);
      record.el.addEventListener('pointermove', (e) => this._handleHover(e, index));
      record.el.addEventListener('pointerleave', () => this._clearPeek(index));
      vbook.appendChild(record.el);
      this.pageRecords.push(record);
    });

    this.container.appendChild(vbook);
    this._syncStaticRestState();
  }

  _createPageRecord(page, pageIndex) {
    const el = document.createElement('div');
    el.className = `vpage page-type--${page.type || 'art'}`;
    el.dataset.page = String(pageIndex);

    const content = document.createElement('div');
    content.className = 'page-content';

    let imgEl = null;
    if (page.image) {
      el.classList.add('is-loading');
      imgEl = document.createElement('img');
      imgEl.className = `page-art-img${page.imageFit === 'contain' ? ' page-art-img--contain' : ''}`;
      imgEl.alt = page.alt || page.title || `Página ${pageIndex + 1}`;
      imgEl.decoding = 'async';
      imgEl.draggable = false;

      const markLoaded = () => el.classList.remove('is-loading');
      imgEl.addEventListener('load', markLoaded, { once: true });
      imgEl.addEventListener('error', markLoaded, { once: true });

      // Only assign src immediately for the first 3 pages; others load on-demand!
      const resolvedUrl = resolveAsset(page.image);
      imgEl.dataset.src = resolvedUrl;
      if (pageIndex <= 2) {
        imgEl.src = resolvedUrl;
        if (imgEl.complete && imgEl.naturalWidth > 0) {
          el.classList.remove('is-loading');
        }
      }
      content.appendChild(imgEl);
    }

    if (Array.isArray(page.hotspots) && page.hotspots.length > 0) {
      const layer = document.createElement('div');
      layer.className = 'hotspot-layer';

      page.hotspots.forEach((spot) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hotspot-btn';
        btn.style.setProperty('--x', `${spot.x}%`);
        btn.style.setProperty('--y', `${spot.y}%`);
        btn.innerHTML = `<span class="hotspot-dot" aria-hidden="true"></span><span>${spot.label}</span>`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.onHotspotClick(spot, page);
        });
        layer.appendChild(btn);
      });

      content.appendChild(layer);
    }

    el.appendChild(content);

    const lighting = document.createElement('div');
    lighting.className = 'vpage__lighting';
    el.appendChild(lighting);

    const shadeEl = document.createElement('div');
    shadeEl.className = 'vpage__shade';
    el.appendChild(shadeEl);

    const underEl = document.createElement('div');
    underEl.className = 'vpage__under-shadow';
    el.appendChild(underEl);

    const corner = document.createElement('div');
    corner.className = 'vpage__corner-hint';
    el.appendChild(corner);

    return { el, shadeEl, underEl, imgEl, index: pageIndex };
  }

  _ensureImageLoaded(pageIdx) {
    const rec = this.pageRecords[pageIdx];
    if (!rec || !rec.imgEl) return;
    const url = rec.imgEl.dataset.src;
    if (url && !rec.imgEl.getAttribute('src')) {
      rec.imgEl.src = url;
    }
    if (url && !this.preloadedUrls.has(url)) {
      this.preloadedUrls.add(url);
      const pre = new Image();
      pre.decoding = 'async';
      pre.src = url;
    }
  }

  _preloadWindow() {
    for (let offset = -1; offset <= 2; offset++) {
      const idx = this.currentPage + offset;
      if (idx >= 0 && idx < this.pages.length) {
        this._ensureImageLoaded(idx);
      }
    }
  }

  /**
   * Keeps ONLY the active page, immediate neighbor(s), and any mid-animation page
   * in the active GPU render tree. All other pages get display:none to keep RAM/VRAM tiny!
   */
  _syncVisibilityWindow(extraVisibleIndices = []) {
    const visibleSet = new Set([
      this.currentPage,
      this.currentPage + 1,
      ...extraVisibleIndices,
      ...this.activeAnims.keys(),
    ]);

    if (this.dragState && this.dragState.activePageIdx !== null) {
      visibleSet.add(this.dragState.activePageIdx);
      visibleSet.add(this.dragState.activePageIdx + 1);
    }

    this.pageRecords.forEach((rec, i) => {
      const shouldShow = visibleSet.has(i);
      if (shouldShow) {
        rec.el.classList.remove('is-inactive');
        this._ensureImageLoaded(i);
      } else {
        rec.el.classList.add('is-inactive');
        rec.el.classList.remove('is-animating', 'is-peeking', 'is-dragging');
        rec.shadeEl.style.opacity = '0';
        rec.underEl.style.opacity = '0';
        rec.underEl.style.transform = 'scaleX(0)';
      }
    });
  }

  _measure() {
    if (!this.viewport) return;
    const rect = this.viewport.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;

    const stackReserve = 8;
    const maxW = rect.width - stackReserve;
    const maxH = rect.height - 6;

    let w = maxW;
    let h = w / this.aspectRatio;
    if (h > maxH) {
      h = maxH;
      w = h * this.aspectRatio;
    }

    this.bookW = Math.round(w);
    this.bookH = Math.round(h);
    this.container.style.setProperty('--vbook-w', `${this.bookW}px`);
    this.container.style.setProperty('--vbook-h', `${this.bookH}px`);
  }

  _isInteractiveTarget(target) {
    return Boolean(target && target.closest && target.closest('.hotspot-btn, button, a, input'));
  }

  _updateStackThickness() {
    const remaining = Math.max(0, this.pages.length - 1 - this.currentPage);
    const stackW = remaining > 0 ? Math.min(8, 2 + remaining * 0.65) : 0;
    if (this.stackEl) {
      this.stackEl.style.setProperty('--stack-w', `${stackW.toFixed(1)}px`);
      this.stackEl.style.opacity = stackW > 0 ? '1' : '0';
    }
  }

  /**
   * Pure GPU-composited 3D turn pose (ONLY transform & opacity — zero repaints!)
   */
  _applyTurnPose(pageIdx, progress, underIdx = pageIdx + 1) {
    const rec = this.pageRecords[pageIdx];
    if (!rec) return;

    const p = Math.max(0, Math.min(1, progress));
    this.pageProgress.set(pageIdx, p);
    const angle = TURN_ANGLE * p;
    const lift = Math.sin(p * Math.PI);

    rec.el.classList.remove('is-hidden-turned', 'is-inactive', 'is-peeking');
    rec.el.classList.add('is-animating');
    rec.el.style.transform = `perspective(1350px) rotateY(${angle.toFixed(2)}deg)`;
    rec.shadeEl.style.opacity = (lift * 0.85).toFixed(3);

    const underRec = this.pageRecords[underIdx];
    if (underRec) {
      underRec.el.classList.remove('is-inactive', 'is-hidden-turned');
      const scaleX = Math.max(0.05, 1 - p);
      const underOpacity = Math.sin(Math.pow(1 - p, 0.75) * Math.PI * 0.92) * 0.85;
      underRec.underEl.style.transform = `scaleX(${scaleX.toFixed(3)})`;
      underRec.underEl.style.opacity = underOpacity.toFixed(3);
    }
  }

  _cancelAnim(pageIdx) {
    const id = this.activeAnims.get(pageIdx);
    if (id !== undefined) {
      cancelAnimationFrame(id);
      this.activeAnims.delete(pageIdx);
    }
  }

  _cancelAllAnims() {
    this.activeAnims.forEach((id) => cancelAnimationFrame(id));
    this.activeAnims.clear();
  }

  _animatePageTurn(pageIdx, fromProgress, toProgress, duration = 560, underIdx = pageIdx + 1) {
    this._cancelAnim(pageIdx);
    const rec = this.pageRecords[pageIdx];
    if (!rec) return;

    const total = this.pages.length;
    this._ensureImageLoaded(pageIdx);
    if (underIdx >= 0 && underIdx < total) {
      this._ensureImageLoaded(underIdx);
    }

    this._syncVisibilityWindow([pageIdx, underIdx]);
    rec.el.classList.remove('is-hidden-turned', 'is-inactive', 'is-peeking');
    rec.el.classList.add('is-animating');
    rec.el.style.zIndex = String(total + 40);

    const underRec = this.pageRecords[underIdx];
    if (underRec) {
      underRec.el.classList.remove('is-inactive', 'is-hidden-turned');
      underRec.el.style.transform = 'perspective(1350px) rotateY(0deg)';
      underRec.el.style.zIndex = String(total + 20);
    }

    const startTime = performance.now();
    const tick = (now) => {
      const rawT = Math.min(1, (now - startTime) / Math.max(1, duration));
      const eased = easeInOutCubic(rawT);
      const currentP = fromProgress + (toProgress - fromProgress) * eased;

      this._applyTurnPose(pageIdx, currentP, underIdx);

      if (rawT < 1) {
        const rafId = requestAnimationFrame(tick);
        this.activeAnims.set(pageIdx, rafId);
      } else {
        this.activeAnims.delete(pageIdx);
        rec.el.classList.remove('is-animating');
        rec.shadeEl.style.opacity = '0';
        if (underRec) {
          underRec.underEl.style.opacity = '0';
          underRec.underEl.style.transform = 'scaleX(0)';
        }
        if (toProgress >= 0.99) {
          rec.el.classList.add('is-hidden-turned');
          rec.el.style.transform = `perspective(1350px) rotateY(${TURN_ANGLE}deg)`;
        } else {
          rec.el.classList.remove('is-hidden-turned');
          rec.el.style.transform = 'perspective(1350px) rotateY(0deg)';
        }
        if (this.activeAnims.size === 0 && !this.dragState) {
          this._syncStaticRestState();
        }
      }
    };

    const rafId = requestAnimationFrame(tick);
    this.activeAnims.set(pageIdx, rafId);
  }

  _syncStaticRestState() {
    const total = this.pages.length;
    this._updateStackThickness();

    this.pageRecords.forEach((rec, i) => {
      rec.el.classList.remove('is-peeking', 'is-dragging', 'is-animating');
      rec.shadeEl.style.opacity = '0';
      rec.underEl.style.opacity = '0';
      rec.underEl.style.transform = 'scaleX(0)';

      if (i < this.currentPage) {
        this.pageProgress.set(i, 1);
        rec.el.classList.add('is-hidden-turned');
        rec.el.style.transform = `perspective(1350px) rotateY(${TURN_ANGLE}deg)`;
        rec.el.style.zIndex = String(total + i);
      } else {
        this.pageProgress.set(i, 0);
        rec.el.classList.remove('is-hidden-turned');
        rec.el.style.transform = 'perspective(1350px) rotateY(0deg)';
        rec.el.style.zIndex = String(total - i + 2);
      }
    });

    this._syncVisibilityWindow();
  }

  _handleHover(e, pageIndex) {
    if (e.pointerType === 'touch' || this.isZoomed || this.dragState || this.activeAnims.size > 0) {
      return;
    }
    if (pageIndex !== this.currentPage || this.currentPage >= this.pages.length - 1) return;

    const rec = this.pageRecords[pageIndex];
    const rect = rec.el.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);

    if (relX > 0.78) {
      rec.el.classList.add('is-peeking');
      rec.el.style.transform = 'perspective(1350px) rotateY(-10deg)';
      rec.shadeEl.style.opacity = '0.22';
    } else {
      this._clearPeek(pageIndex);
    }
  }

  _clearPeek(pageIndex = null) {
    const targets = pageIndex !== null ? [pageIndex] : [this.currentPage];
    targets.forEach((idx) => {
      const rec = this.pageRecords[idx];
      if (!rec || this.dragState || this.activeAnims.has(idx)) return;
      if (idx === this.currentPage) {
        rec.el.classList.remove('is-peeking');
        rec.el.style.transform = 'perspective(1350px) rotateY(0deg)';
        rec.shadeEl.style.opacity = '0';
      }
    });
  }

  _abortDrag() {
    if (!this.dragState) return;
    this.dragState = null;
    this._cancelAllAnims();
    this._syncStaticRestState();
  }

  _handlePointerDown(e) {
    // Ignore secondary touches (pinch/multi-touch) and non-left mouse buttons
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (this.isZoomed || this._isInteractiveTarget(e.target)) return;

    // Auto-recover if a previous drag ever got interrupted
    if (this.dragState) {
      this._abortDrag();
    }

    const activeRec = this.pageRecords[this.currentPage];
    if (!activeRec) return;

    const rect = this.bookEl.getBoundingClientRect();
    if (
      e.clientX < rect.left - 16 ||
      e.clientX > rect.right + 16 ||
      e.clientY < rect.top - 16 ||
      e.clientY > rect.bottom + 16
    ) {
      return;
    }

    e.preventDefault();

    this.dragState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startRelX: (e.clientX - rect.left) / Math.max(1, rect.width),
      lastX: e.clientX,
      lastTime: performance.now(),
      velocity: 0,
      direction: null,
      activePageIdx: null,
      progress: 0,
      hasMoved: false,
    };

    activeRec.el.classList.remove('is-peeking');
  }

  _handlePointerMove(e) {
    if (!this.dragState || e.pointerId !== this.dragState.pointerId) return;
    const ds = this.dragState;
    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;

    if (!ds.hasMoved && (Math.abs(dx) > 8 || Math.abs(dy) > 12)) {
      if (Math.abs(dy) > Math.abs(dx) * 1.4) {
        // Vertical gesture — don't lock into a horizontal page drag
        return;
      }

      ds.hasMoved = true;

      if (dx < 0 && this.currentPage < this.pages.length - 1) {
        ds.direction = 'forward';
        ds.activePageIdx = this.currentPage;
      } else if (dx > 0 && this.currentPage > 0) {
        ds.direction = 'backward';
        ds.activePageIdx = this.currentPage - 1;
      } else {
        ds.direction = 'none';
        return;
      }

      this._cancelAllAnims();
      this._syncStaticRestState();
      this._syncVisibilityWindow([ds.activePageIdx, ds.activePageIdx + 1]);

      const activeRec = this.pageRecords[ds.activePageIdx];
      const underRec = this.pageRecords[ds.activePageIdx + 1];
      activeRec.el.classList.add('is-dragging', 'is-animating');
      activeRec.el.classList.remove('is-hidden-turned', 'is-inactive');
      activeRec.el.style.zIndex = String(this.pages.length + 50);
      if (underRec) {
        underRec.el.classList.remove('is-hidden-turned', 'is-inactive');
        underRec.el.style.zIndex = String(this.pages.length + 20);
      }
    }

    if (!ds.hasMoved || ds.direction === 'none') return;

    const now = performance.now();
    const dt = Math.max(1, now - ds.lastTime);
    ds.velocity = (e.clientX - ds.lastX) / dt;
    ds.lastX = e.clientX;
    ds.lastTime = now;

    const span = Math.max(160, (this.bookW || 320) * 0.85);
    if (ds.direction === 'forward') {
      ds.progress = Math.max(0, Math.min(1, -dx / span));
      this._applyTurnPose(ds.activePageIdx, ds.progress, ds.activePageIdx + 1);
    } else if (ds.direction === 'backward') {
      ds.progress = Math.max(0, Math.min(1, 1 - dx / span));
      this._applyTurnPose(ds.activePageIdx, ds.progress, ds.activePageIdx + 1);
    }
  }

  _handlePointerUp(e) {
    if (!this.dragState || e.pointerId !== this.dragState.pointerId) return;
    const ds = this.dragState;
    this.dragState = null;

    if (!ds.hasMoved) {
      if (ds.startRelX < 0.28) {
        this.prev();
      } else {
        this.next();
      }
      return;
    }

    if (ds.direction === 'none') return;

    const activeRec = this.pageRecords[ds.activePageIdx];
    activeRec?.el.classList.remove('is-dragging');

    const isHardcover =
      ds.activePageIdx === 0 || ds.activePageIdx === this.pages.length - 1;

    if (ds.direction === 'forward') {
      const commit = ds.progress > 0.22 || ds.velocity < -0.28;
      if (commit) {
        this.onFlipStart(isHardcover);
        this.currentPage += 1;
        this._updateStackThickness();
        this._emitChange(true);
        const remainingDur = Math.max(200, Math.round((1 - ds.progress) * 520));
        this._animatePageTurn(ds.activePageIdx, ds.progress, 1, remainingDur, ds.activePageIdx + 1);
      } else {
        const backDur = Math.max(160, Math.round(ds.progress * 380));
        this._animatePageTurn(ds.activePageIdx, ds.progress, 0, backDur, ds.activePageIdx + 1);
      }
    } else if (ds.direction === 'backward') {
      const commit = ds.progress < 0.78 || ds.velocity > 0.28;
      if (commit) {
        this.onFlipStart(isHardcover);
        this.currentPage -= 1;
        this._updateStackThickness();
        this._emitChange(true);
        const remainingDur = Math.max(200, Math.round(ds.progress * 520));
        this._animatePageTurn(ds.activePageIdx, ds.progress, 0, remainingDur, ds.activePageIdx + 1);
      } else {
        const backDur = Math.max(160, Math.round((1 - ds.progress) * 380));
        this._animatePageTurn(ds.activePageIdx, ds.progress, 1, backDur, ds.activePageIdx + 1);
      }
    }
  }

  /* =========================================================
     Public Navigation API
     ========================================================= */

  next() {
    if (this.currentPage >= this.pages.length - 1) return;
    this.goToPage(this.currentPage + 1);
  }

  prev() {
    if (this.currentPage <= 0) return;
    this.goToPage(this.currentPage - 1);
  }

  goToPage(target) {
    const clamped = Math.max(0, Math.min(this.pages.length - 1, target));
    if (clamped === this.currentPage) return;

    this.dragState = null;
    const prevPage = this.currentPage;
    const goingForward = clamped > prevPage;
    const isSingleStep = Math.abs(clamped - prevPage) === 1;

    // Cancel any prior animations and settle cleanly before starting the new turn
    const startP = isSingleStep
      ? this.pageProgress.get(goingForward ? prevPage : clamped) ?? (goingForward ? 0 : 1)
      : goingForward
        ? 0
        : 1;

    this._cancelAllAnims();
    this.currentPage = clamped;
    this._syncStaticRestState();

    const isHardcover = prevPage === 0 || clamped === 0 || clamped === this.pages.length - 1;
    this.onFlipStart(isHardcover);
    this._emitChange(true);

    // Always animate 1 crisp, buttery 3D turn (even on long jumps via TOC/slider!)
    // so mobile GPUs never choke on 15 simultaneous animations.
    if (goingForward) {
      const dur = Math.max(240, Math.round((1 - startP) * 560));
      this._animatePageTurn(prevPage, startP, 1, dur, clamped);
    } else {
      const dur = Math.max(240, Math.round(startP * 560));
      this._animatePageTurn(clamped, startP, 0, dur, prevPage);
    }
  }

  getState() {
    const page = this.pages[this.currentPage];
    const total = this.pages.length;
    const displayNum = this.currentPage + 1;
    let label = `Pág. ${displayNum}`;
    if (page?.type === 'cover') label = 'Capa';
    else if (page?.type === 'back-cover') label = 'Contracapa';

    return {
      index: this.currentPage,
      maxIndex: total - 1,
      canPrev: this.currentPage > 0,
      canNext: this.currentPage < total - 1,
      label,
      totalLabel: `/${total}`,
      section: page?.section || 'Festival Expressar',
      title: page?.title || '',
      page,
    };
  }

  getPagesSummary() {
    return this.pages.map((page, index) => ({
      index,
      page,
      label:
        page?.type === 'cover'
          ? 'Capa'
          : page?.type === 'back-cover'
            ? 'Contracapa'
            : `Página ${String(index + 1).padStart(2, '0')}`,
      title: page.title || `Página ${index + 1}`,
    }));
  }

  _emitChange(userInitiated) {
    this._preloadWindow();
    this.onChange(this.getState(), userInitiated);
  }
}
