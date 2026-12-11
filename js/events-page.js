/* ==========================================================================
   FLEGREA FOOD LOVERS (FFL) — Logica Pagina Eventi e Galleria Lightbox
   ========================================================================== */

import {
  applySiteAssets,
  initSeasonalEffect,
  formatItalianDate,
  normalizeImageUrl,
  getOriginalDownloadUrl,
  attachImageFallback,
  initBackToTop,
  openPosterLightbox,
  openEventDetailsModal,
  isEventPast,
  isNoticeExpired,
  trackAnonymousVisit,
} from './utils.js';
import { db, isFirebaseConfigured } from './firebase-config.js';
import {
  collection,
  getDocs,
  doc,
  setDoc,
  increment,
  serverTimestamp,
  query,
  orderBy,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

/* Array dinamici correnti (popolati da Firestore) */
let activeTimelineEvents = [];
let activePastEvents = [];
let eventsLoadError = false;

/* Stato del Carosello Cronologico Orizzontale */
const timelineState = {
  slides: [],
  dates: [],
  activeIndex: 0,
  isBound: false,
  isAnimating: false,
  animTimer: null,
  scrollRaf: null,
};

/* Stato del Lightbox */
let currentAlbum = [];
let currentPhotoIndex = 0;
let lastFocusedElement = null;

document.addEventListener('DOMContentLoaded', async () => {
  applySiteAssets();
  initSeasonalEffect();
  initMobileMenu();
  initFilters();
  initLightbox();
  initBackToTop();

  if (isFirebaseConfigured()) {
    trackAnonymousVisit(db, { doc, setDoc, increment, serverTimestamp });
    await Promise.all([loadUrgentBanner(), loadEventsFromFirestore()]);
  } else {
    eventsLoadError = true;
    activeTimelineEvents = [];
    activePastEvents = [];
    renderEventsTimeline('all');
    renderPastEvents();
  }
});

/* 1. Menu Mobile */
function initMobileMenu() {
  const toggle = document.getElementById('menuToggle');
  const drawer = document.getElementById('mobileDrawer');
  if (!toggle || !drawer) return;

  toggle.addEventListener('click', () => {
    const isOpen = drawer.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(isOpen));
  });

  drawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      drawer.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
    });
  });
}

/* 2. Barra Avvisi Urgenti (da collezione "notices" Firestore) */
async function loadUrgentBanner() {
  try {
    const banner = document.getElementById('urgentBanner');
    const bannerBadge = document.getElementById('urgentBannerBadge');
    const bannerText = document.getElementById('urgentBannerText');
    const bannerLink = document.getElementById('urgentBannerLink');
    if (!banner || !bannerText) return;

    const q = query(collection(db, 'notices'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);

    const notices = [];
    snap.forEach((docSnap) => notices.push(docSnap.data()));

    const urgent = notices.find((n) => n.isUrgent && !isNoticeExpired(n));
    if (urgent) {
      banner.classList.remove('is-empty');
      if (bannerBadge) bannerBadge.hidden = false;
      if (bannerLink) bannerLink.hidden = false;
      bannerText.textContent = (urgent.title || '').replace(/[:\s]+$/, '');
    } else {
      banner.classList.add('is-empty');
      if (bannerBadge) bannerBadge.hidden = true;
      if (bannerLink) bannerLink.hidden = true;
      bannerText.textContent = '';
    }
  } catch (err) {
    console.error('Errore lettura barra avvisi urgenti:', err);
  }
}

/* 3. Lettura Eventi Reali da Firestore */
async function loadEventsFromFirestore() {
  try {
    const q = query(collection(db, 'events'), orderBy('dateStart', 'asc'));
    const snap = await getDocs(q);

    if (snap.empty) {
      activeTimelineEvents = [];
      activePastEvents = [];
      renderEventsTimeline('all');
      renderPastEvents();
      return;
    }

    const now = Date.now();
    const allEvents = [];
    const past = [];

    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const eventItem = {
        id: docSnap.id,
        ...data,
      };

      if (data.dateStart) {
        allEvents.push(eventItem);
      }

      if (isEventPast(eventItem, now)) {
        past.push(eventItem);
      }
    });

    past.sort((a, b) => new Date(b.dateStart).getTime() - new Date(a.dateStart).getTime());

    activeTimelineEvents = allEvents;

    activePastEvents = past.map((ev) => {
      const d = new Date(ev.dateStart);
      const dateLabel = !Number.isNaN(d.getTime())
        ? d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
        : '';

      const photos = Array.isArray(ev.gallery)
        ? ev.gallery.map((photoUrl) => ({
            url: photoUrl,
            alt: ev.title || 'Foto evento',
          }))
        : [];

      return {
        id: ev.id,
        title: ev.title,
        dateLabel,
        location: ev.location,
        summary: ev.description,
        photos,
      };
    });

    renderEventsTimeline('all');
    renderPastEvents();
  } catch (err) {
    console.error('Errore caricamento eventi da Firestore:', err);
    eventsLoadError = true;
    activeTimelineEvents = [];
    activePastEvents = [];
    renderEventsTimeline('all');
    renderPastEvents();
  }
}

/* 4. Carosello Cronologico Orizzontale Eventi */
function formatShortTimelineDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const days = ['DOM', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB'];
  const months = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'];
  return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function renderEventsTimeline(categoryFilter) {
  const nav = document.getElementById('eventsTimelineNav');
  const viewport = document.getElementById('eventsTimelineViewport');
  const track = document.getElementById('eventsTimelineTrack');
  const emptyContainer = document.getElementById('eventsTimelineEmpty');
  if (!track) return;

  track.innerHTML = '';

  const filtered =
    categoryFilter === 'all'
      ? activeTimelineEvents
      : activeTimelineEvents.filter((ev) => ev.category === categoryFilter);

  if (filtered.length === 0) {
    if (nav) nav.hidden = true;
    if (viewport) viewport.hidden = true;
    if (emptyContainer) {
      emptyContainer.hidden = false;
      emptyContainer.innerHTML = '';

      const emptyBox = document.createElement('div');
      emptyBox.style.textAlign = 'center';
      emptyBox.style.padding = '2.5rem 1rem';
      emptyBox.style.backgroundColor = 'var(--color-surface)';
      emptyBox.style.border = '1px solid var(--color-border)';
      emptyBox.style.borderRadius = 'var(--radius-md)';
      emptyBox.style.boxShadow = 'var(--shadow-card)';

      const emptyMsg = document.createElement('p');
      emptyMsg.style.fontSize = '1.1rem';
      emptyMsg.style.color = 'var(--color-primary)';
      emptyMsg.style.fontWeight = '600';
      emptyMsg.style.marginBottom = '1.25rem';
      emptyMsg.textContent = eventsLoadError
        ? 'Non riusciamo a caricare gli eventi in questo momento. Riprova tra qualche minuto.'
        : activeTimelineEvents.length === 0
          ? 'Nessun evento in programma al momento. Iscriviti agli avvisi per restare aggiornato!'
          : 'Nessun evento disponibile per questa categoria al momento.';

      const ctaBtn = document.createElement('a');
      ctaBtn.href = 'avvisi.html#newsletter';
      ctaBtn.className = 'btn btn--primary btn--sm';
      ctaBtn.textContent = 'Iscriviti alle notifiche';

      emptyBox.append(emptyMsg, ctaBtn);
      emptyContainer.appendChild(emptyBox);
    }
    return;
  }

  if (nav) nav.hidden = false;
  if (viewport) viewport.hidden = false;
  if (emptyContainer) {
    emptyContainer.hidden = true;
    emptyContainer.innerHTML = '';
  }

  const now = Date.now();
  let nextIndex = filtered.findIndex((ev) => !isEventPast(ev, now));
  if (nextIndex === -1) {
    nextIndex = filtered.length - 1;
  }

  filtered.forEach((ev, index) => {
    const isPast = isEventPast(ev, now);

    const slide = document.createElement('div');
    slide.className = index === nextIndex ? 'events-timeline__slide is-active' : 'events-timeline__slide is-side';
    slide.dataset.date = ev.dateStart;
    slide.dataset.index = String(index);

    const article = document.createElement('article');
    article.className = 'event-card';

    const media = document.createElement('div');
    media.className = 'event-card__media event-card__media--poster';
    const rawCoverUrl =
      ev.coverUrl && ev.coverUrl.trim()
        ? ev.coverUrl.trim()
        : 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=80';
    const normalizedUrl = normalizeImageUrl(rawCoverUrl);
    media.style.setProperty('--poster-bg', `url("${normalizedUrl}")`);

    const img = document.createElement('img');
    attachImageFallback(img, rawCoverUrl);
    img.src = normalizedUrl;
    img.alt = ev.title;
    img.loading = 'lazy';
    img.addEventListener('click', (e) => {
      if (timelineState.activeIndex !== index) return;
      e.stopPropagation();
      openPosterLightbox(rawCoverUrl, ev.title);
    });
    media.appendChild(img);

    const body = document.createElement('div');
    body.className = 'event-card__body';

    const meta = document.createElement('div');
    meta.className = 'event-card__meta';

    if (ev.category) {
      const badge = document.createElement('span');
      badge.className = 'event-badge';
      badge.textContent = ev.category;
      meta.appendChild(badge);
    }

    if (isPast) {
      const pastBadge = document.createElement('span');
      pastBadge.className = 'event-badge event-badge--past';
      pastBadge.textContent = 'Concluso';
      meta.appendChild(pastBadge);
    }

    const time = document.createElement('time');
    time.className = 'event-date';
    time.dateTime = ev.dateStart;
    time.textContent = formatItalianDate(ev.dateStart);
    meta.appendChild(time);

    if (ev.participationInfo && !isPast) {
      const partBadge = document.createElement('span');
      partBadge.className = 'event-badge';
      partBadge.style.backgroundColor = 'var(--color-accent-light)';
      partBadge.style.color = 'var(--color-accent-hover)';
      partBadge.textContent = ev.participationInfo;
      meta.appendChild(partBadge);
    }

    const title = document.createElement('h3');
    title.className = 'event-card__title';
    title.textContent = ev.title;

    const loc = document.createElement('p');
    loc.className = 'event-card__location';
    loc.textContent = `Luogo: ${ev.location || 'Monte di Procida'}`;

    const desc = document.createElement('p');
    desc.className = 'event-card__desc event-card__desc--clamped';
    desc.textContent = ev.description;

    const actions = document.createElement('div');
    actions.className = 'event-card__actions';

    const detailsBtn = document.createElement('button');
    detailsBtn.type = 'button';
    detailsBtn.className = isPast ? 'btn btn--secondary btn--sm' : 'btn btn--primary btn--sm';
    detailsBtn.textContent = isPast ? 'Dettagli e foto' : 'Maggiori info';
    detailsBtn.addEventListener('click', (e) => {
      if (timelineState.activeIndex !== index) return;
      e.stopPropagation();
      openEventDetailsModal(ev);
    });

    actions.appendChild(detailsBtn);
    body.append(meta, title, loc, desc, actions);
    article.append(media, body);
    slide.appendChild(article);
    track.appendChild(slide);
  });

  initEventsTimeline(nextIndex);
}

function updateTimelineUI(index) {
  const slides = timelineState.slides;
  const prevBtn = document.getElementById('eventsPrevBtn');
  const nextBtn = document.getElementById('eventsNextBtn');
  const prevDateBtn = document.getElementById('timelineDatePrev');
  const currentDateEl = document.getElementById('timelineDateCurrent');
  const nextDateBtn = document.getElementById('timelineDateNext');

  timelineState.activeIndex = index;

  slides.forEach((s, i) => {
    const isActive = i === index;
    s.classList.toggle('is-active', isActive);
    s.classList.toggle('is-side', !isActive);
    s.setAttribute('aria-hidden', String(!isActive));
  });

  const prevText = index > 0 ? formatShortTimelineDate(timelineState.dates[index - 1]) : '';
  const currText = formatShortTimelineDate(timelineState.dates[index]);
  const nextText = index < slides.length - 1 ? formatShortTimelineDate(timelineState.dates[index + 1]) : '';

  if (prevDateBtn) {
    prevDateBtn.textContent = prevText;
    prevDateBtn.style.visibility = prevText ? 'visible' : 'hidden';
    prevDateBtn.disabled = !prevText;
  }
  if (currentDateEl) {
    currentDateEl.textContent = currText;
  }
  if (nextDateBtn) {
    nextDateBtn.textContent = nextText;
    nextDateBtn.style.visibility = nextText ? 'visible' : 'hidden';
    nextDateBtn.disabled = !nextText;
  }

  if (prevBtn) prevBtn.disabled = index <= 0;
  if (nextBtn) nextBtn.disabled = index >= slides.length - 1;
}

function goToTimelineSlide(index, smooth = true) {
  const viewport = document.getElementById('eventsTimelineViewport');
  const slides = timelineState.slides;
  if (!viewport || !slides.length) return;

  const clamped = Math.max(0, Math.min(index, slides.length - 1));
  const targetSlide = slides[clamped];
  if (!targetSlide) return;

  updateTimelineUI(clamped);

  const viewportRect = viewport.getBoundingClientRect();
  const slideRect = targetSlide.getBoundingClientRect();
  const offsetInsideViewport = slideRect.left - viewportRect.left;
  const targetLeft = Math.max(
    0,
    viewport.scrollLeft + offsetInsideViewport - (viewport.clientWidth - slideRect.width) / 2
  );

  if (timelineState.animTimer) {
    clearTimeout(timelineState.animTimer);
    timelineState.animTimer = null;
  }

  if (!smooth) {
    timelineState.isAnimating = false;
    viewport.style.scrollSnapType = 'none';
    viewport.scrollLeft = targetLeft;
    requestAnimationFrame(() => {
      viewport.style.scrollSnapType = '';
    });
    return;
  }

  timelineState.isAnimating = true;
  viewport.style.scrollSnapType = 'none';
  viewport.scrollTo({
    left: targetLeft,
    behavior: 'smooth',
  });

  timelineState.animTimer = setTimeout(() => {
    timelineState.isAnimating = false;
    viewport.style.scrollSnapType = '';
  }, 480);
}

function initEventsTimeline(initialIndex = 0) {
  const timeline = document.getElementById('eventsTimeline');
  const viewport = document.getElementById('eventsTimelineViewport');
  const track = document.getElementById('eventsTimelineTrack');
  const prevBtn = document.getElementById('eventsPrevBtn');
  const nextBtn = document.getElementById('eventsNextBtn');
  const prevDateBtn = document.getElementById('timelineDatePrev');
  const nextDateBtn = document.getElementById('timelineDateNext');

  if (!timeline || !viewport || !track) return;

  const slides = Array.from(track.querySelectorAll('.events-timeline__slide'));
  if (!slides.length) return;

  timelineState.slides = slides;
  timelineState.dates = slides.map((s) => s.dataset.date || '');
  timelineState.activeIndex = Math.max(0, Math.min(initialIndex, slides.length - 1));

  slides.forEach((slide, idx) => {
    slide.addEventListener(
      'click',
      (e) => {
        if (idx !== timelineState.activeIndex) {
          e.preventDefault();
          e.stopPropagation();
          goToTimelineSlide(idx, true);
        }
      },
      true
    );
  });

  if (!timelineState.isBound) {
    timelineState.isBound = true;

    prevBtn?.addEventListener('click', () => goToTimelineSlide(timelineState.activeIndex - 1, true));
    nextBtn?.addEventListener('click', () => goToTimelineSlide(timelineState.activeIndex + 1, true));
    prevDateBtn?.addEventListener('click', () => goToTimelineSlide(timelineState.activeIndex - 1, true));
    nextDateBtn?.addEventListener('click', () => goToTimelineSlide(timelineState.activeIndex + 1, true));

    timeline.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToTimelineSlide(timelineState.activeIndex - 1, true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToTimelineSlide(timelineState.activeIndex + 1, true);
      }
    });

    viewport.addEventListener(
      'scroll',
      () => {
        if (timelineState.isAnimating) return;
        if (timelineState.scrollRaf) cancelAnimationFrame(timelineState.scrollRaf);

        timelineState.scrollRaf = requestAnimationFrame(() => {
          const currentSlides = timelineState.slides;
          if (!currentSlides.length) return;

          const viewportRect = viewport.getBoundingClientRect();
          const viewportCenter = viewportRect.left + viewportRect.width / 2;
          let closestIdx = 0;
          let minDist = Infinity;

          currentSlides.forEach((s, i) => {
            const rect = s.getBoundingClientRect();
            const slideCenter = rect.left + rect.width / 2;
            const dist = Math.abs(viewportCenter - slideCenter);
            if (dist < minDist) {
              minDist = dist;
              closestIdx = i;
            }
          });

          if (closestIdx !== timelineState.activeIndex) {
            updateTimelineUI(closestIdx);
          }
        });
      },
      { passive: true }
    );

    window.addEventListener('resize', () => {
      goToTimelineSlide(timelineState.activeIndex, false);
    });
  }

  requestAnimationFrame(() => {
    goToTimelineSlide(timelineState.activeIndex, false);
  });
}

/* 5. Filtri Categoria */
function initFilters() {
  const filterGroup = document.getElementById('eventFilters');
  if (!filterGroup) return;

  const buttons = filterGroup.querySelectorAll('.filter-pill');
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      buttons.forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('is-active');
      btn.setAttribute('aria-pressed', 'true');
      renderEventsTimeline(btn.dataset.category);
    });
  });
}

/* 6. Rendering Archivio Eventi Passati e Gallerie */
function renderPastEvents() {
  const container = document.getElementById('pastEventsList');
  if (!container) return;

  container.innerHTML = '';

  if (activePastEvents.length === 0) {
    const emptyMsg = document.createElement('p');
    emptyMsg.style.color = 'var(--color-text-muted)';
    emptyMsg.textContent = 'Nessun evento concluso archiviato al momento.';
    container.appendChild(emptyMsg);
    return;
  }

  activePastEvents.forEach((past) => {
    const block = document.createElement('article');
    block.className = 'past-event-block';

    const header = document.createElement('div');
    header.className = 'past-event-block__header';

    const meta = document.createElement('div');
    meta.className = 'past-event-block__meta';

    const dateSpan = document.createElement('span');
    dateSpan.className = 'event-date';
    dateSpan.textContent = past.dateLabel ? `${past.dateLabel} • ${past.location}` : past.location;

    const countBadge = document.createElement('span');
    countBadge.className = 'event-badge';
    const photoCount = Array.isArray(past.photos) ? past.photos.length : 0;
    countBadge.textContent = photoCount > 0 ? `${photoCount} foto` : 'Concluso';

    meta.append(dateSpan, countBadge);

    const title = document.createElement('h3');
    title.className = 'past-event-block__title';
    title.textContent = past.title;

    const summary = document.createElement('p');
    summary.className = 'past-event-block__summary';
    summary.textContent = past.summary;

    header.append(meta, title, summary);

    if (photoCount > 0) {
      const grid = document.createElement('div');
      grid.className = 'past-gallery-grid';

      past.photos.forEach((photo, idx) => {
        const thumbBtn = document.createElement('button');
        thumbBtn.type = 'button';
        thumbBtn.className = 'photo-thumb-btn';
        thumbBtn.setAttribute('aria-label', `Apri fotografia ${idx + 1} di ${photoCount}: ${past.title}`);

        const img = document.createElement('img');
        attachImageFallback(img, photo.url);
        img.src = normalizeImageUrl(photo.url);
        img.alt = photo.alt || past.title;
        img.loading = 'lazy';

        thumbBtn.appendChild(img);
        thumbBtn.addEventListener('click', () => openLightbox(past.photos, idx));
        grid.appendChild(thumbBtn);
      });

      block.append(header, grid);
    } else {
      block.append(header);
    }

    container.appendChild(block);
  });
}

/* 7. Controlli Lightbox a Schermo Intero (Archivio Foto) */
function initLightbox() {
  const lightbox = document.getElementById('photoLightbox');
  const closeBtn = document.getElementById('lightboxClose');
  const prevBtn = document.getElementById('lightboxPrev');
  const nextBtn = document.getElementById('lightboxNext');
  const stage = document.getElementById('lightboxStage');

  if (!lightbox) return;

  // Aggiunge il pulsante di download originale nella barra superiore del lightbox archivio
  const topbar = lightbox.querySelector('.lightbox__topbar');
  if (topbar && !document.getElementById('lightboxOriginalDownload')) {
    const dlLink = document.createElement('a');
    dlLink.id = 'lightboxOriginalDownload';
    dlLink.className = 'btn btn--primary btn--sm';
    dlLink.target = '_blank';
    dlLink.rel = 'noopener noreferrer';
    dlLink.setAttribute('download', '');
    dlLink.textContent = 'Scarica foto originale';
    topbar.insertBefore(dlLink, closeBtn);
  }

  closeBtn.addEventListener('click', closeLightbox);
  prevBtn.addEventListener('click', () => stepLightbox(-1));
  nextBtn.addEventListener('click', () => stepLightbox(1));

  stage.addEventListener('click', (e) => {
    if (e.target === stage) closeLightbox();
  });

  document.addEventListener('keydown', (e) => {
    if (lightbox.hidden) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') stepLightbox(-1);
    if (e.key === 'ArrowRight') stepLightbox(1);
  });
}

function openLightbox(photos, index) {
  const lightbox = document.getElementById('photoLightbox');
  const closeBtn = document.getElementById('lightboxClose');
  if (!lightbox) return;

  lastFocusedElement = document.activeElement;
  currentAlbum = photos;
  currentPhotoIndex = index;

  updateLightboxView();
  lightbox.hidden = false;
  document.body.style.overflow = 'hidden';
  closeBtn.focus();
}

function closeLightbox() {
  const lightbox = document.getElementById('photoLightbox');
  if (!lightbox) return;

  lightbox.hidden = true;
  document.body.style.overflow = '';
  if (lastFocusedElement) lastFocusedElement.focus();
}

function stepLightbox(delta) {
  if (!currentAlbum.length) return;
  currentPhotoIndex = (currentPhotoIndex + delta + currentAlbum.length) % currentAlbum.length;
  updateLightboxView();
}

function updateLightboxView() {
  const img = document.getElementById('lightboxImg');
  const counter = document.getElementById('lightboxCounter');
  const dlLink = document.getElementById('lightboxOriginalDownload');
  const current = currentAlbum[currentPhotoIndex];
  if (!img || !counter || !current) return;

  attachImageFallback(img, current.url);
  img.src = normalizeImageUrl(current.url);
  img.alt = current.alt;
  counter.textContent = `Foto ${currentPhotoIndex + 1} di ${currentAlbum.length}`;
  if (dlLink) {
    dlLink.href = getOriginalDownloadUrl(current.url);
  }
}