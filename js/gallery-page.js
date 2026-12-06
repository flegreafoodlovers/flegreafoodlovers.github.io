import { db, isFirebaseConfigured } from './firebase-config.js';
import {
  escapeHtml,
  normalizeImageUrl,
  attachImageFallback,
  isEventPast,
  trackAnonymousVisit,
} from './utils.js';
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

const yearFiltersEl = document.getElementById('galleryYearFilters');
const eventSelectEl = document.getElementById('galleryEventFilter');
const statusEl = document.getElementById('galleryStatus');
const albumsContainerEl = document.getElementById('galleryAlbumsContainer');

// Lightbox elements
const lightboxEl = document.getElementById('galleryLightbox');
const lbImageEl = document.getElementById('lbImage');
const lbCaptionEl = document.getElementById('lbCaption');
const lbCloseBtn = document.getElementById('lbCloseBtn');
const lbPrevBtn = document.getElementById('lbPrevBtn');
const lbNextBtn = document.getElementById('lbNextBtn');

let allAlbums = [];
let selectedYear = 'all';
let selectedEventId = 'all';
let currentAlbumPhotos = [];
let currentAlbumTitle = '';
let currentPhotoIndex = 0;

function parseEventDate(raw) {
  if (!raw) return null;
  if (typeof raw.toDate === 'function') return raw.toDate();
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateIT(dateObj) {
  if (!dateObj) return '';
  return dateObj.toLocaleDateString('it-IT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function extractPhotos(ev) {
  const list = [];
  if (Array.isArray(ev.gallery)) {
    ev.gallery.forEach((p) => {
      if (typeof p === 'string' && p.trim()) list.push(p.trim());
      else if (p && typeof p.url === 'string' && p.url.trim()) list.push(p.url.trim());
    });
  } else if (Array.isArray(ev.photos)) {
    ev.photos.forEach((p) => {
      if (typeof p === 'string' && p.trim()) list.push(p.trim());
      else if (p && typeof p.url === 'string' && p.url.trim()) list.push(p.url.trim());
    });
  }
  return list;
}

async function loadGallery() {
  if (!isFirebaseConfigured()) {
    statusEl.textContent = 'Configura Firebase per visualizzare la galleria fotografica.';
    return;
  }

  trackAnonymousVisit(db, { doc, setDoc, increment, serverTimestamp });

  try {
    const q = query(collection(db, 'events'), orderBy('dateStart', 'desc'));
    const snap = await getDocs(q);
    const now = Date.now();
    const albums = [];

    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const evObj = { id: docSnap.id, ...data };
      const startDate = parseEventDate(data.dateStart || data.date);
      const photos = extractPhotos(data);

      if (isEventPast(evObj, now) && photos.length > 0) {
        albums.push({
          id: docSnap.id,
          title: data.title || 'Evento Flegrea Food Lovers',
          location: data.location || 'Monte di Procida',
          category: data.category || 'Evento',
          story: (data.story || data.recap || '').trim(),
          dateObj: startDate,
          year: startDate ? String(startDate.getFullYear()) : 'Archivio',
          photos,
        });
      }
    });

    albums.sort((a, b) => (b.dateObj?.getTime() || 0) - (a.dateObj?.getTime() || 0));
    allAlbums = albums;

    if (allAlbums.length === 0) {
      statusEl.textContent = 'Nessuna galleria fotografica pubblicata al momento. Torna a trovarci dopo i prossimi eventi!';
      return;
    }

    statusEl.hidden = true;
    buildFilters();
    renderAlbums();

    // Se l'URL contiene #album-ID, scorre direttamente all'album richiesto
    if (window.location.hash && window.location.hash.startsWith('#album-')) {
      const targetEl = document.getElementById(window.location.hash.slice(1));
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  } catch (err) {
    console.error('Errore caricamento galleria:', err);
    statusEl.textContent = 'Non riusciamo a caricare la galleria in questo momento. Riprova tra qualche istante.';
  }
}

function buildFilters() {
  const years = [...new Set(allAlbums.map((a) => a.year))].sort((a, b) => b.localeCompare(a));

  years.forEach((year) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'filter-pill';
    btn.dataset.year = year;
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = year;
    yearFiltersEl.appendChild(btn);
  });

  yearFiltersEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-pill');
    if (!btn) return;
    selectedYear = btn.dataset.year;
    selectedEventId = 'all';

    yearFiltersEl.querySelectorAll('.filter-pill').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });

    populateEventSelect();
    renderAlbums();
  });

  populateEventSelect();

  eventSelectEl.addEventListener('change', () => {
    selectedEventId = eventSelectEl.value;
    renderAlbums();
  });
}

function populateEventSelect() {
  const filteredByYear = selectedYear === 'all'
    ? allAlbums
    : allAlbums.filter((a) => a.year === selectedYear);

  eventSelectEl.innerHTML = '<option value="all">Tutti gli eventi</option>';
  filteredByYear.forEach((album) => {
    const opt = document.createElement('option');
    opt.value = album.id;
    opt.textContent = `${album.title} (${album.year})`;
    eventSelectEl.appendChild(opt);
  });
  eventSelectEl.value = selectedEventId;
}

function renderAlbums() {
  albumsContainerEl.innerHTML = '';

  const visibleAlbums = allAlbums.filter((album) => {
    const matchYear = selectedYear === 'all' || album.year === selectedYear;
    const matchEvent = selectedEventId === 'all' || album.id === selectedEventId;
    return matchYear && matchEvent;
  });

  if (visibleAlbums.length === 0) {
    statusEl.hidden = false;
    statusEl.textContent = 'Nessun album trovato per i filtri selezionati.';
    return;
  }

  statusEl.hidden = true;

  visibleAlbums.forEach((album) => {
    const section = document.createElement('article');
    section.className = 'gallery-album-card';
    section.id = `album-${album.id}`;

    const safeTitle = escapeHtml(album.title);
    const safeLocation = escapeHtml(album.location);
    const safeCategory = escapeHtml(album.category);
    const formattedDate = formatDateIT(album.dateObj);
    const safeStory = escapeHtml(album.story).replace(/\n/g, '<br>');

    const photosHtml = album.photos
      .map(
        (_, idx) => `
          <button
            type="button"
            class="gallery-thumb-btn"
            data-album-id="${escapeHtml(album.id)}"
            data-photo-index="${idx}"
            aria-label="Apri foto ${idx + 1} di ${safeTitle}"
          >
            <img src="" alt="${safeTitle} — foto ${idx + 1}" loading="lazy">
          </button>
        `
      )
      .join('');

    section.innerHTML = `
      <header class="gallery-album-card__header">
        <div class="gallery-album-card__meta">
          <span class="event-badge">${safeCategory}</span>
          ${formattedDate ? `<span class="event-date">${escapeHtml(formattedDate)}</span>` : ''}
          <span class="gallery-count">${album.photos.length} foto</span>
        </div>
        <h2 class="gallery-album-card__title">${safeTitle}</h2>
        <p class="gallery-album-card__location">${safeLocation}</p>
        ${safeStory ? `<p class="gallery-album-card__story">${safeStory}</p>` : ''}
      </header>
      <div class="gallery-photos-grid">
        ${photosHtml}
      </div>
    `;

    // Collega il fallback Google Drive prima di impostare src
    section.querySelectorAll('.gallery-thumb-btn').forEach((btn) => {
      const idx = Number(btn.dataset.photoIndex);
      const rawUrl = album.photos[idx];
      const img = btn.querySelector('img');
      attachImageFallback(img, rawUrl);
      img.src = normalizeImageUrl(rawUrl);
    });

    albumsContainerEl.appendChild(section);
  });
}

// Apertura Lightbox
albumsContainerEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.gallery-thumb-btn');
  if (!btn) return;
  const album = allAlbums.find((a) => a.id === btn.dataset.albumId);
  if (!album) return;

  currentAlbumPhotos = album.photos;
  currentAlbumTitle = album.title;
  currentPhotoIndex = Number(btn.dataset.photoIndex) || 0;
  openLightbox();
});

function openLightbox() {
  updateLightboxImage();
  lightboxEl.hidden = false;
  document.body.style.overflow = 'hidden';
  lbCloseBtn.focus();
}

function closeLightbox() {
  lightboxEl.hidden = true;
  document.body.style.overflow = '';
}

function updateLightboxImage() {
  const rawUrl = currentAlbumPhotos[currentPhotoIndex];
  attachImageFallback(lbImageEl, rawUrl);
  lbImageEl.src = normalizeImageUrl(rawUrl);
  lbImageEl.alt = `${currentAlbumTitle} — foto ${currentPhotoIndex + 1}`;
  lbCaptionEl.textContent = `${currentAlbumTitle} (${currentPhotoIndex + 1} / ${currentAlbumPhotos.length})`;
  lbPrevBtn.hidden = currentAlbumPhotos.length <= 1;
  lbNextBtn.hidden = currentAlbumPhotos.length <= 1;
}

lbCloseBtn.addEventListener('click', closeLightbox);
lbPrevBtn.addEventListener('click', () => {
  currentPhotoIndex = (currentPhotoIndex - 1 + currentAlbumPhotos.length) % currentAlbumPhotos.length;
  updateLightboxImage();
});
lbNextBtn.addEventListener('click', () => {
  currentPhotoIndex = (currentPhotoIndex + 1) % currentAlbumPhotos.length;
  updateLightboxImage();
});

lightboxEl.addEventListener('click', (e) => {
  if (e.target === lightboxEl) closeLightbox();
});

document.addEventListener('keydown', (e) => {
  if (lightboxEl.hidden) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowLeft') lbPrevBtn.click();
  if (e.key === 'ArrowRight') lbNextBtn.click();
});

loadGallery();