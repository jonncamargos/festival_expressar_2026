/**
 * FlipBook — Full-Area Vertical 3D Interactive Book Engine
 * Frame-by-frame (60fps rAF) physical page-turn physics:
 *  - Every page turn (tap, arrow button, keyboard, TOC jump, or finger drag)
 *    physically swings the solid page in 3D from 0deg -> -104deg around the left spine
 *  - Synchronized glossy paper bend highlight & sweeping cast shadow on the page underneath
 *  - Full-area vertical fill between top and bottom bars on smartphones
 */

const TURN_ANGLE = -104; // Swings cleanly past 90deg off the left edge

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class FlipBook {
  constructor(container, options) {
    this.container = container;
    this.viewport = container.closest('.book-viewport') || container.parentElement;
    this.pages = [...(options.pages || [])];
    this.aspectRatio = options.aspectRatio || 0.75; // Default 3:4 matching program artwork
    this.onChange = options.onChange || (() => {});
    this.onFlipStart = options.onFlipStart || (() => {});
    this.onHotspotClick = options.onHotspotClick || (() => {});

    this.currentPage = 0;
    this.pageEls = [];
    this.dragState = null;
    this.activeAnims = new Map(); // pageIndex -> rafId
    this.pageProgress = new Map(); // pageIndex -> current [0..1] turn progress
    this.isZoomed = false;
    this._cascadeTimers = [];

    this._onResize = this._measure.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);

    this._build();
    this._measure();

    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);

    if (typeof ResizeObserver !== 'undefined' && this.viewport) {
      this._resizeObserver = new ResizeObserver(() => this._measure());
      this._resizeObserver.observe(this.viewport);
    }

    this._emitChange(false);
  }

  setZoomed(zoomed) {
    this.isZoomed = Boolean(zoomed);
    if (this.isZoomed) {
      this._clearPeek();
    }
  }

  refreshLayout() {
    this._measure();
  }

  _build() {
    this.container.innerHTML = '';
    this.pageEls = [];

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
      const pageEl = this._createPageEl(page, index);
      pageEl.addEventListener('pointerdown', (e) => this._handlePointerDown(e, index));
      pageEl.addEventListener('pointermove', (e) => this._handleHover(e, index));
      pageEl.addEventListener('pointerleave', () => this._clearPeek(index));

      vbook.appendChild(pageEl);
      this.pageEls.push(pageEl);
    });

    this.container.appendChild(vbook);
    this._syncStaticRestState();
  }

  _createPageEl(page, pageIndex) {
    const el = document.createElement('div');
    el.className = `vpage page-type--${page.type || 'editorial'}`;
    el.dataset.page = String(pageIndex);

    const content = document.createElement('div');
    content.className = 'page-content';

    if (page.image) {
      const img = document.createElement('img');
      img.className = `page-art-img${page.imageFit === 'contain' ? ' page-art-img--contain' : ''}`;
      img.src = /^https?:\/\//i.test(page.image)
        ? page.image
        : `${import.meta.env.BASE_URL}${page.image.replace(/^\/+/, '')}`;
      img.alt = page.alt || page.title || `Página ${pageIndex + 1}`;
      img.loading = pageIndex <= 2 ? 'eager' : 'lazy';
      img.decoding = 'async';
      img.draggable = false;
      content.appendChild(img);
    } else {
      content.appendChild(this._renderPlaceholder(page));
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

    const grain = document.createElement('div');
    grain.className = 'vpage__paper-grain';
    el.appendChild(grain);

    const lighting = document.createElement('div');
    lighting.className = 'vpage__lighting';
    el.appendChild(lighting);

    const shade = document.createElement('div');
    shade.className = 'vpage__shade';
    el.appendChild(shade);

    const underShadow = document.createElement('div');
    underShadow.className = 'vpage__under-shadow';
    el.appendChild(underShadow);

    const corner = document.createElement('div');
    corner.className = 'vpage__corner-hint';
    el.appendChild(corner);

    if (page.showFolio !== false && page.type !== 'cover' && page.type !== 'back-cover' && page.theme !== 'endpaper') {
      const folio = document.createElement('span');
      const tone = page.folioTone === 'light' ? 'light' : 'dark';
      folio.className = `page-folio page-folio--${tone}`;
      folio.textContent = String(pageIndex).padStart(2, '0');
      el.appendChild(folio);
    }

    return el;
  }

  _renderPlaceholder(page) {
    const p = page.placeholder || {};
    const theme = page.theme || 'cream';
    const root = document.createElement('div');
    root.className = `editorial-page editorial-page--${theme}`;

    if (page.type === 'cover') {
      root.innerHTML = `
        <div>
          <div class="editorial-kicker">${p.kicker || 'Edição Interativa'}</div>
          <h1 class="editorial-display">${p.title || 'Festival<br>Expressar'}</h1>
          <p class="editorial-lead">${p.subtitle || ''}</p>
        </div>
        <div class="cover-ornament">
          <div class="cover-rings">
            <span class="cover-rings__label">${p.emblem || 'Arte • Voz • Movimento'}</span>
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <button type="button" class="cover-cta" data-action="open-book">
            <span>Abrir o livro</span>
            <span aria-hidden="true">→</span>
          </button>
          <span class="editorial-kicker">${p.footer || 'Capa Oficial'}</span>
        </div>
      `;
      const cta = root.querySelector('[data-action="open-book"]');
      if (cta) {
        cta.addEventListener('click', (e) => {
          e.stopPropagation();
          this.next();
        });
      }
      return root;
    }

    if (page.type === 'back-cover') {
      root.innerHTML = `
        <div>
          <div class="editorial-kicker">${p.kicker || 'Festival Expressar'}</div>
          <div class="editorial-divider"></div>
        </div>
        <div>
          <p class="editorial-quote">${p.quote || '“Onde cada página ganha vida.”'}</p>
          <p class="editorial-lead" style="margin-top:2.4cqh;">${p.lead || ''}</p>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <button type="button" class="cover-cta" data-action="restart-book">
            <span aria-hidden="true">↺</span>
            <span>Voltar à capa</span>
          </button>
          <span class="editorial-kicker">${p.footer || 'Contracapa'}</span>
        </div>
      `;
      const cta = root.querySelector('[data-action="restart-book"]');
      if (cta) {
        cta.addEventListener('click', (e) => {
          e.stopPropagation();
          this.goToPage(0);
        });
      }
      return root;
    }

    const listHtml = Array.isArray(p.items)
      ? `<ul class="editorial-list">${p.items
          .map((item) => `<li><strong>${item.name}</strong><span>${item.meta}</span></li>`)
          .join('')}</ul>`
      : '';

    const artFrameHtml = p.artSlot
      ? `
        <div class="art-placeholder-frame">
          <span class="art-placeholder-frame__tag">${p.artSlot.tag || 'Arte da Página'}</span>
          <h4 class="art-placeholder-frame__title">${p.artSlot.title || 'Espaço pronto para sua arte'}</h4>
          <p class="art-placeholder-frame__hint">${p.artSlot.hint || 'Substitua facilmente em src/data/pages.js'}</p>
        </div>
      `
      : '';

    root.innerHTML = `
      <div>
        <div class="editorial-kicker">${p.kicker || page.section || 'Festival Expressar'}</div>
        ${p.heading ? `<h2 class="editorial-heading">${p.heading}</h2>` : ''}
        ${p.heading ? '<div class="editorial-divider"></div>' : ''}
        ${p.lead ? `<p class="editorial-lead">${p.lead}</p>` : ''}
      </div>
      ${artFrameHtml}
      ${p.quote ? `<blockquote class="editorial-quote">${p.quote}</blockquote>` : ''}
      ${listHtml}
      <div class="editorial-kicker editorial-footer">${p.footer || ''}</div>
    `;
    return root;
  }

  _measure() {
    if (!this.viewport) return;
    const rect = this.viewport.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;

    // Fit exact artwork aspect ratio (3:4) at maximum size inside the viewport
    // so 100% of the ornate gold frame and dancers' names stay visible without cropping!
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
    return Boolean(target.closest('.hotspot-btn, button, a, input'));
  }

  _updateStackThickness() {
    const remaining = Math.max(0, this.pages.length - 1 - this.currentPage);
    const stackW = remaining > 0 ? Math.min(8, 2 + remaining * 0.7) : 0;
    if (this.stackEl) {
      this.stackEl.style.setProperty('--stack-w', `${stackW.toFixed(1)}px`);
      this.stackEl.style.opacity = stackW > 0 ? '1' : '0';
    }
  }

  /**
   * Renders the exact 3D physical pose of a turning page (progress 0 = flat, 1 = fully turned off left edge)
   * and synchronizes the cast shadow sweeping across the page underneath!
   */
  _applyTurnPose(pageIdx, progress, underIdx = pageIdx + 1) {
    const el = this.pageEls[pageIdx];
    if (!el) return;

    const p = Math.max(0, Math.min(1, progress));
    this.pageProgress.set(pageIdx, p);
    const angle = TURN_ANGLE * p;
    const lift = Math.sin(p * Math.PI); // Peaks right at mid-turn (0.5)
    const sheenPos = 88 - p * 54; // Glossy bend highlight travels from right edge toward spine
    const shade = lift * 0.85;

    el.classList.remove('is-hidden-turned', 'is-peeking');
    el.style.setProperty('--angle', `${angle.toFixed(2)}deg`);
    el.style.setProperty('--lift', lift.toFixed(3));
    el.style.setProperty('--shade', shade.toFixed(3));
    el.style.setProperty('--sheen-pos', `${sheenPos.toFixed(1)}%`);

    // Underneath page receives a realistic sweeping shadow cast by the turning sheet
    const underEl = this.pageEls[underIdx];
    if (underEl) {
      const shadowReach = Math.max(6, (1 - p) * 100);
      const underOpacity = Math.sin(Math.pow(1 - p, 0.75) * Math.PI * 0.92) * 0.85;
      underEl.style.setProperty('--shadow-reach', `${shadowReach.toFixed(1)}%`);
      underEl.style.setProperty('--under-shadow', underOpacity.toFixed(3));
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

  /**
   * Smooth 60fps physical page-turn animation between any two turn progresses [0..1]
   */
  _animatePageTurn(pageIdx, fromProgress, toProgress, duration = 640, onDone = null) {
    this._cancelAnim(pageIdx);
    const el = this.pageEls[pageIdx];
    if (!el) return;

    const total = this.pages.length;
    const underIdx = pageIdx + 1;
    el.classList.remove('is-hidden-turned', 'is-peeking');
    // Keep turning page stacked cleanly above underneath pages; higher pages stay on top in reverse
    el.style.zIndex = String(total + 40 - pageIdx);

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
        // Settle cleanly at rest
        const underEl = this.pageEls[underIdx];
        if (underEl) {
          underEl.style.setProperty('--under-shadow', '0');
        }
        if (toProgress >= 0.99) {
          el.classList.add('is-hidden-turned');
          el.style.setProperty('--angle', `${TURN_ANGLE}deg`);
          el.style.setProperty('--lift', '0');
          el.style.setProperty('--shade', '0');
        } else {
          el.classList.remove('is-hidden-turned');
          el.style.setProperty('--angle', '0deg');
          el.style.setProperty('--lift', '0');
          el.style.setProperty('--shade', '0');
          el.style.zIndex = String(total - pageIdx + 2);
        }
        if (onDone) onDone();
      }
    };

    const rafId = requestAnimationFrame(tick);
    this.activeAnims.set(pageIdx, rafId);
  }

  _syncStaticRestState() {
    const total = this.pages.length;
    this._updateStackThickness();

    this.pageEls.forEach((el, i) => {
      el.classList.remove('is-peeking', 'is-dragging');
      el.style.setProperty('--lift', '0');
      el.style.setProperty('--shade', '0');
      el.style.setProperty('--under-shadow', '0');

      if (i < this.currentPage) {
        this.pageProgress.set(i, 1);
        el.classList.add('is-hidden-turned');
        el.style.setProperty('--angle', `${TURN_ANGLE}deg`);
        el.style.zIndex = String(total + i);
      } else {
        this.pageProgress.set(i, 0);
        el.classList.remove('is-hidden-turned');
        el.style.setProperty('--angle', '0deg');
        el.style.zIndex = String(total - i + 2);
      }
    });
  }

  _handleHover(e, pageIndex) {
    if (e.pointerType === 'touch' || this.isZoomed || this.dragState || this.activeAnims.size > 0) return;
    if (pageIndex !== this.currentPage || this.currentPage >= this.pages.length - 1) return;

    const el = this.pageEls[pageIndex];
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);

    if (relX > 0.76) {
      el.classList.add('is-peeking');
      el.style.setProperty('--angle', '-11deg');
      el.style.setProperty('--shade', '0.24');
      el.style.setProperty('--lift', '0.22');
    } else {
      this._clearPeek(pageIndex);
    }
  }

  _clearPeek(pageIndex = null) {
    const targets = pageIndex !== null ? [pageIndex] : [this.currentPage];
    targets.forEach((idx) => {
      const el = this.pageEls[idx];
      if (!el || this.dragState || this.activeAnims.has(idx)) return;
      if (idx === this.currentPage) {
        el.classList.remove('is-peeking');
        el.style.setProperty('--angle', '0deg');
        el.style.setProperty('--shade', '0');
        el.style.setProperty('--lift', '0');
      }
    });
  }

  _handlePointerDown(e, pageIndex) {
    if (
      (e.pointerType === 'mouse' && e.button !== 0) ||
      this.isZoomed ||
      this._isInteractiveTarget(e.target) ||
      pageIndex !== this.currentPage
    ) {
      return;
    }

    e.preventDefault();
    this._clearCascadeTimers();

    const el = this.pageEls[pageIndex];
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }

    const rect = el.getBoundingClientRect();
    this.dragState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startRelX: (e.clientX - rect.left) / Math.max(1, rect.width),
      lastX: e.clientX,
      lastTime: performance.now(),
      velocity: 0,
      direction: null,
      activePageIdx: null,
      progress: 0,
      hasMoved: false,
    };

    el.classList.remove('is-peeking');
  }

  _handlePointerMove(e) {
    if (!this.dragState || e.pointerId !== this.dragState.pointerId) return;
    const ds = this.dragState;
    const dx = e.clientX - ds.startX;

    if (!ds.hasMoved && Math.abs(dx) > 6) {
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

      this._cancelAnim(ds.activePageIdx);
      const activeEl = this.pageEls[ds.activePageIdx];
      activeEl.classList.add('is-dragging');
      activeEl.classList.remove('is-hidden-turned');
      activeEl.style.zIndex = String(this.pages.length + 50);
    }

    if (!ds.hasMoved || ds.direction === 'none') return;

    const now = performance.now();
    const dt = Math.max(1, now - ds.lastTime);
    ds.velocity = (e.clientX - ds.lastX) / dt;
    ds.lastX = e.clientX;
    ds.lastTime = now;

    const span = Math.max(170, (this.bookW || 340) * 0.88);
    if (ds.direction === 'forward') {
      ds.progress = Math.max(0, Math.min(1, -dx / span));
      this._applyTurnPose(ds.activePageIdx, ds.progress, ds.activePageIdx + 1);
    } else if (ds.direction === 'backward') {
      // Starting at 1 (turned off left) and dragging right toward 0 (flat)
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

    const activeEl = this.pageEls[ds.activePageIdx];
    activeEl.classList.remove('is-dragging');

    const isHardcover =
      ds.activePageIdx === 0 || ds.activePageIdx === this.pages.length - 1;

    if (ds.direction === 'forward') {
      const commit = ds.progress > 0.24 || ds.velocity < -0.3;
      if (commit) {
        this.onFlipStart(isHardcover);
        this.currentPage += 1;
        this._updateStackThickness();
        this._emitChange(true);
        const remainingDur = Math.max(220, Math.round((1 - ds.progress) * 580));
        this._animatePageTurn(ds.activePageIdx, ds.progress, 1, remainingDur);
      } else {
        const backDur = Math.max(180, Math.round(ds.progress * 420));
        this._animatePageTurn(ds.activePageIdx, ds.progress, 0, backDur);
      }
    } else if (ds.direction === 'backward') {
      const commit = ds.progress < 0.76 || ds.velocity > 0.3;
      if (commit) {
        this.onFlipStart(isHardcover);
        this.currentPage -= 1;
        this._updateStackThickness();
        this._emitChange(true);
        const remainingDur = Math.max(220, Math.round(ds.progress * 580));
        this._animatePageTurn(ds.activePageIdx, ds.progress, 0, remainingDur);
      } else {
        const backDur = Math.max(180, Math.round((1 - ds.progress) * 420));
        this._animatePageTurn(ds.activePageIdx, ds.progress, 1, backDur);
      }
    }
  }

  _clearCascadeTimers() {
    this._cascadeTimers.forEach((id) => clearTimeout(id));
    this._cascadeTimers = [];
  }

  /* =========================================================
     Public Navigation API (All use 60fps physical 3D turns!)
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

    this._clearCascadeTimers();
    const diff = clamped - this.currentPage;
    const step = diff > 0 ? 1 : -1;
    const stepsCount = Math.abs(diff);

    if (stepsCount === 1) {
      if (step > 0) {
        const turningIdx = this.currentPage;
        const isHardcover = turningIdx === 0 || turningIdx === this.pages.length - 1;
        const startP = this.pageProgress.get(turningIdx) ?? 0;
        this.onFlipStart(isHardcover);
        this.currentPage += 1;
        this._updateStackThickness();
        this._emitChange(true);
        this._animatePageTurn(turningIdx, startP, 1, Math.max(260, Math.round((1 - startP) * 660)));
      } else {
        const turningIdx = this.currentPage - 1;
        const isHardcover = turningIdx === 0 || turningIdx === this.pages.length - 1;
        const startP = this.pageProgress.get(turningIdx) ?? 1;
        this.onFlipStart(isHardcover);
        this.currentPage -= 1;
        this._updateStackThickness();
        this._emitChange(true);
        this._animatePageTurn(turningIdx, startP, 0, Math.max(260, Math.round(startP * 660)));
      }
      return;
    }

    // Multi-page physical riffle cascade (each page visibly turns in 3D!)
    const staggerMs = Math.max(65, Math.min(110, Math.round(480 / stepsCount)));
    const perPageDur = 460;

    for (let s = 0; s < stepsCount; s++) {
      const timer = setTimeout(() => {
        if (step > 0) {
          const turningIdx = this.currentPage;
          const isHardcover = turningIdx === 0 || turningIdx === this.pages.length - 1;
          this.currentPage += 1;
          if (s === 0 || s === stepsCount - 1) this.onFlipStart(isHardcover);
          this._updateStackThickness();
          this._emitChange(true);
          this._animatePageTurn(turningIdx, 0, 1, perPageDur);
        } else {
          const turningIdx = this.currentPage - 1;
          const isHardcover = turningIdx === 0 || turningIdx === this.pages.length - 1;
          this.currentPage -= 1;
          if (s === 0 || s === stepsCount - 1) this.onFlipStart(isHardcover);
          this._updateStackThickness();
          this._emitChange(true);
          this._animatePageTurn(turningIdx, 1, 0, perPageDur);
        }
      }, s * staggerMs);
      this._cascadeTimers.push(timer);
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
    const total = this.pages.length;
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

  _preloadNearby() {
    for (let offset = -1; offset <= 2; offset++) {
      const idx = this.currentPage + offset;
      const el = this.pageEls[idx];
      const img = el?.querySelector('img');
      if (img && img.loading === 'lazy') {
        img.loading = 'eager';
      }
    }
  }

  _emitChange(userInitiated) {
    this._preloadNearby();
    this.onChange(this.getState(), userInitiated);
  }
}
