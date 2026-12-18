import './styles/main.css';
import './styles/book.css';

import { BOOK_CONFIG, PAGES } from './data/pages.js';
import { FlipBook } from './book/FlipBook.js';
import { PageSoundEngine } from './book/sound.js';

const deviceStageEl = document.getElementById('device-stage');
const phoneFrameEl = document.getElementById('phone-frame');
const previewLabelEl = document.getElementById('preview-label');
const previewDimEl = document.getElementById('preview-dim');
const btnSimPortrait = document.getElementById('btn-sim-portrait');
const btnSimFull = document.getElementById('btn-sim-full');

const sceneEl = document.getElementById('book-scene');
const viewportEl = document.getElementById('book-viewport');
const zoomLayerEl = document.getElementById('book-zoom-layer');
const stageHintEl = document.getElementById('stage-hint');

const pageIndicatorEl = document.getElementById('page-indicator');
const pageTotalEl = document.getElementById('page-total');
const pageRangeEl = document.getElementById('page-range');

const btnHome = document.getElementById('btn-home');
const btnFirst = document.getElementById('btn-first');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnLast = document.getElementById('btn-last');
const navPrevEdge = document.getElementById('nav-prev-edge');
const navNextEdge = document.getElementById('nav-next-edge');

const btnToc = document.getElementById('btn-toc');
const tocBackdrop = document.getElementById('toc-backdrop');
const btnTocClose = document.getElementById('btn-toc-close');
const tocGrid = document.getElementById('toc-grid');

const btnZoom = document.getElementById('btn-zoom');
const btnSound = document.getElementById('btn-sound');
const btnFullscreen = document.getElementById('btn-fullscreen');

const hotspotBackdrop = document.getElementById('hotspot-backdrop');
const btnHotspotClose = document.getElementById('btn-hotspot-close');
const hotspotTagEl = document.getElementById('hotspot-modal-tag');
const hotspotTitleEl = document.getElementById('hotspot-modal-title');
const hotspotDescEl = document.getElementById('hotspot-modal-desc');
const hotspotMetaEl = document.getElementById('hotspot-modal-meta');
const hotspotLinkEl = document.getElementById('hotspot-modal-link');

const sound = new PageSoundEngine();
let hasInteracted = false;

// =========================================================
// Desktop Phone Preview Controller
// =========================================================
function updatePreviewDimensions() {
  if (!previewDimEl || !phoneFrameEl) return;
  const rect = phoneFrameEl.getBoundingClientRect();
  previewDimEl.textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)}`;
}

function setPreviewMode(mode) {
  deviceStageEl.dataset.preview = mode;
  btnSimPortrait?.classList.toggle('is-active', mode === 'portrait');
  btnSimFull?.classList.toggle('is-active', mode === 'full');
  if (previewLabelEl) {
    previewLabelEl.textContent = mode === 'full' ? 'Tela Livre' : 'Celular Vertical';
  }
  requestAnimationFrame(() => {
    updatePreviewDimensions();
    book.refreshLayout();
  });
  setTimeout(() => {
    updatePreviewDimensions();
    book.refreshLayout();
  }, 320);
}

btnSimPortrait?.addEventListener('click', () => setPreviewMode('portrait'));
btnSimFull?.addEventListener('click', () => setPreviewMode('full'));

// =========================================================
// Zoom & Pan State
// =========================================================
let isZoomed = false;
let panX = 0;
let panY = 0;
let panDrag = null;

function applyZoomTransform() {
  if (!isZoomed) {
    zoomLayerEl.style.transform = 'translate(0px, 0px) scale(1)';
    viewportEl.classList.remove('is-zoomed', 'is-panning');
    zoomLayerEl.classList.remove('is-panning');
  } else {
    zoomLayerEl.style.transform = `translate(${panX}px, ${panY}px) scale(1.65)`;
    viewportEl.classList.add('is-zoomed');
  }
}

function setZoom(nextZoom) {
  isZoomed = Boolean(nextZoom);
  if (!isZoomed) {
    panX = 0;
    panY = 0;
  }
  btnZoom.classList.toggle('is-active', isZoomed);
  btnZoom.setAttribute('aria-pressed', String(isZoomed));
  book.setZoomed(isZoomed);
  applyZoomTransform();
}

// =========================================================
// Hotspot Modal
// =========================================================
function openHotspotModal(spot) {
  hotspotTagEl.textContent = spot.tag || 'Destaque';
  hotspotTitleEl.textContent = spot.title || spot.label || '';
  hotspotDescEl.textContent = spot.description || '';

  hotspotMetaEl.innerHTML = '';
  if (Array.isArray(spot.chips)) {
    spot.chips.forEach((chip) => {
      const span = document.createElement('span');
      span.className = 'hotspot-chip';
      span.textContent = chip;
      hotspotMetaEl.appendChild(span);
    });
  }

  if (spot.link) {
    hotspotLinkEl.href = spot.link;
    hotspotLinkEl.textContent = spot.linkLabel || 'Explorar mais →';
    hotspotLinkEl.hidden = false;
  } else {
    hotspotLinkEl.hidden = true;
  }

  hotspotBackdrop.hidden = false;
}

function closeHotspotModal() {
  hotspotBackdrop.hidden = true;
}

// =========================================================
// Table of Contents Drawer
// =========================================================
function renderToc() {
  const state = book.getState();
  const items = book.getPagesSummary();
  tocGrid.innerHTML = '';

  items.forEach(({ index, page, label, title }) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `toc-card${state.index === index ? ' is-current' : ''}`;

    const thumb = document.createElement('div');
    thumb.className = 'toc-card__thumb';

    if (page.image) {
      // Use lightweight 240x400 TOC thumbnails (~11 KB each) to prevent mobile VRAM spikes!
      const thumbPath = page.image.replace('/artes/', '/artes/thumbs/');
      const imgUrl = /^https?:\/\//i.test(thumbPath)
        ? thumbPath
        : `${import.meta.env.BASE_URL}${thumbPath.replace(/^\/+/, '')}`;
      const img = document.createElement('img');
      img.src = imgUrl;
      img.alt = title;
      img.loading = 'lazy';
      img.decoding = 'async';
      thumb.appendChild(img);
    } else {
      const bgMap = {
        cover: 'linear-gradient(155deg, #2b152a, #17121b)',
        back: 'linear-gradient(155deg, #241422, #151118)',
        'art-slot': 'linear-gradient(145deg, #1d1a28, #2b1d33)',
        endpaper: 'linear-gradient(155deg, #ebe0d0, #dfd1bc)',
        cream: 'linear-gradient(180deg, #faf5ec, #efe5d5)',
      };
      const isDark = page.theme === 'cover' || page.theme === 'back' || page.theme === 'art-slot';
      thumb.style.background = bgMap[page.theme] || bgMap.cream;
      thumb.style.color = isDark ? '#faf4ec' : '#251e22';
      thumb.textContent = title;
    }

    const meta = document.createElement('div');
    meta.className = 'toc-card__meta';
    meta.innerHTML = `
      <span class="toc-card__label">${label}</span>
      <span class="toc-card__name">${title}</span>
    `;

    card.appendChild(thumb);
    card.appendChild(meta);
    card.addEventListener('click', () => {
      if (isZoomed) setZoom(false);
      book.goToPage(index);
      closeToc();
    });

    tocGrid.appendChild(card);
  });
}

function openToc() {
  renderToc();
  tocBackdrop.hidden = false;
}

function closeToc() {
  tocBackdrop.hidden = true;
}

// =========================================================
// Initialize Vertical 3D FlipBook
// =========================================================
const book = new FlipBook(sceneEl, {
  pages: PAGES,
  aspectRatio: BOOK_CONFIG.pageAspectRatio,
  onFlipStart: (isHardcover) => {
    sound.playFlip(isHardcover);
  },
  onHotspotClick: (spot) => {
    openHotspotModal(spot);
  },
  onChange: (state, userInitiated) => {
    pageIndicatorEl.textContent = state.label;
    pageTotalEl.textContent = state.totalLabel;

    pageRangeEl.max = String(state.maxIndex);
    pageRangeEl.value = String(state.index);

    btnFirst.disabled = !state.canPrev;
    btnPrev.disabled = !state.canPrev;
    navPrevEdge.disabled = !state.canPrev;

    btnNext.disabled = !state.canNext;
    btnLast.disabled = !state.canNext;
    navNextEdge.disabled = !state.canNext;

    if (userInitiated && !hasInteracted) {
      hasInteracted = true;
      stageHintEl.classList.add('is-hidden');
    }

    if (!tocBackdrop.hidden) {
      renderToc();
    }
  },
});

if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => updatePreviewDimensions()).observe(phoneFrameEl);
}
window.addEventListener('resize', updatePreviewDimensions);
updatePreviewDimensions();

// =========================================================
// Navigation & Toolbar Bindings
// =========================================================
btnHome.addEventListener('click', () => {
  if (isZoomed) setZoom(false);
  book.goToPage(0);
});
btnFirst.addEventListener('click', () => {
  if (isZoomed) setZoom(false);
  book.goToPage(0);
});
btnPrev.addEventListener('click', () => {
  if (isZoomed) setZoom(false);
  book.prev();
});
navPrevEdge.addEventListener('click', () => {
  if (isZoomed) setZoom(false);
  book.prev();
});
btnNext.addEventListener('click', () => {
  if (isZoomed) setZoom(false);
  book.next();
});
navNextEdge.addEventListener('click', () => {
  if (isZoomed) setZoom(false);
  book.next();
});
btnLast.addEventListener('click', () => {
  if (isZoomed) setZoom(false);
  book.goToPage(book.getState().maxIndex);
});

pageRangeEl.addEventListener('input', (e) => {
  if (isZoomed) setZoom(false);
  book.goToPage(Number(e.target.value));
});

btnToc.addEventListener('click', openToc);
btnTocClose.addEventListener('click', closeToc);
tocBackdrop.addEventListener('click', (e) => {
  if (e.target === tocBackdrop) closeToc();
});

btnHotspotClose.addEventListener('click', closeHotspotModal);
hotspotBackdrop.addEventListener('click', (e) => {
  if (e.target === hotspotBackdrop) closeHotspotModal();
});

btnZoom.addEventListener('click', () => setZoom(!isZoomed));

btnSound.addEventListener('click', () => {
  const next = !sound.enabled;
  sound.setEnabled(next);
  btnSound.classList.toggle('is-active', next);
  btnSound.setAttribute('aria-pressed', String(next));
});

btnFullscreen.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) {
      const target = deviceStageEl.dataset.preview === 'full' ? document.documentElement : phoneFrameEl;
      await target.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  } catch {
    // ignore fullscreen errors
  }
});

// Zoom panning with touch/mouse
viewportEl.addEventListener('pointerdown', (e) => {
  if (!isZoomed || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('.hotspot-btn')) {
    return;
  }
  panDrag = {
    startX: e.clientX - panX,
    startY: e.clientY - panY,
  };
  viewportEl.classList.add('is-panning');
  zoomLayerEl.classList.add('is-panning');
});

window.addEventListener('pointermove', (e) => {
  if (!panDrag) return;
  panX = Math.max(-220, Math.min(220, e.clientX - panDrag.startX));
  panY = Math.max(-260, Math.min(260, e.clientY - panDrag.startY));
  applyZoomTransform();
});

window.addEventListener('pointerup', () => {
  if (!panDrag) return;
  panDrag = null;
  viewportEl.classList.remove('is-panning');
  zoomLayerEl.classList.remove('is-panning');
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;

  if (e.key === 'Escape') {
    if (!hotspotBackdrop.hidden) return closeHotspotModal();
    if (!tocBackdrop.hidden) return closeToc();
    if (isZoomed) return setZoom(false);
    return;
  }

  if (!hotspotBackdrop.hidden || !tocBackdrop.hidden) return;

  if (e.key === 'ArrowRight' || e.key === ' ') {
    e.preventDefault();
    if (isZoomed) setZoom(false);
    book.next();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    if (isZoomed) setZoom(false);
    book.prev();
  } else if (e.key === 'Home') {
    if (isZoomed) setZoom(false);
    book.goToPage(0);
  } else if (e.key === 'End') {
    if (isZoomed) setZoom(false);
    book.goToPage(book.getState().maxIndex);
  } else if (e.key.toLowerCase() === 'm') {
    openToc();
  } else if (e.key.toLowerCase() === 'z') {
    setZoom(!isZoomed);
  } else if (e.key.toLowerCase() === 's') {
    btnSound.click();
  } else if (e.key.toLowerCase() === 'f') {
    btnFullscreen.click();
  }
});
