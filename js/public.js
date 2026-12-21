/* ==========================================================================
   FLEGREA FOOD LOVERS (FFL) — Logica Pagina Pubblica (Live Firestore)
   ========================================================================== */

import { db, isFirebaseConfigured } from './firebase-config.js';
import {
  SITE_ASSETS,
  applySiteAssets,
  initSeasonalEffect,
  formatItalianDate,
  downloadICSFile,
  normalizeImageUrl,
  attachImageFallback,
  initBackToTop,
  openPosterLightbox,
  openEventDetailsModal,
  isEventPast,
  isNoticeExpired,
  trackAnonymousVisit,
} from './utils.js';

import {
  collection,
  doc,
  setDoc,
  increment,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

let countdownInterval = null;
let hasReloadedAfterZero = false;

document.addEventListener('DOMContentLoaded', async () => {
  applySiteAssets();
  initSeasonalEffect();
  initMobileMenu();
  initScrollReveal();
  initCalendarButtons();
  initNewsletterForm();
  initBackToTop();

  if (isFirebaseConfigured()) {
    trackAnonymousVisit(db, { doc, setDoc, increment, serverTimestamp });
    await Promise.all([loadLiveNotices(), loadHeroNextEvent()]);
  } else {
    const cdTitle = document.getElementById('countdownEventTitle');
    if (cdTitle) cdTitle.textContent = 'Configura Firebase per gli eventi';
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

/* 2. Countdown Live */
function startCountdown(targetDateStr) {
  const daysEl = document.getElementById('cdDays');
  const hoursEl = document.getElementById('cdHours');
  const minutesEl = document.getElementById('cdMinutes');
  const secondsEl = document.getElementById('cdSeconds');
  if (!daysEl || !targetDateStr) return;

  if (countdownInterval) clearInterval(countdownInterval);

  const targetTime = new Date(targetDateStr).getTime();
  if (targetTime > Date.now()) {
    hasReloadedAfterZero = false;
  }
  const pad = (n) => String(Math.max(0, n)).padStart(2, '0');

  function update() {
    const diff = targetTime - Date.now();
    if (diff <= 0) {
      const cdBox = document.getElementById('countdownBox');
      if (cdBox) {
        cdBox.hidden = true;
        cdBox.style.display = 'none';
      }
      if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
      }
      if (!hasReloadedAfterZero) {
        hasReloadedAfterZero = true;
        loadHeroNextEvent();
      }
      return;
    }

    daysEl.textContent = pad(Math.floor(diff / (1000 * 60 * 60 * 24)));
    hoursEl.textContent = pad(Math.floor((diff / (1000 * 60 * 60)) % 24));
    minutesEl.textContent = pad(Math.floor((diff / (1000 * 60)) % 60));
    secondsEl.textContent = pad(Math.floor((diff / 1000) % 60));
  }

  update();
  countdownInterval = setInterval(update, 1000);
}

/* 3. Lettura Avvisi Reali da Firestore */
/* 3. Lettura Avvisi Reali da Firestore */
async function loadLiveNotices() {
  try {
    const qNotices = query(collection(db, 'notices'), orderBy('createdAt', 'desc'), limit(15));
    const snap = await getDocs(qNotices);

    const banner = document.getElementById('urgentBanner');
    const bannerBadge = document.getElementById('urgentBannerBadge');
    const bannerText = document.getElementById('urgentBannerText');
    const bannerLink = document.getElementById('urgentBannerLink');
    const container = document.getElementById('noticesContainer');

    const notices = [];
    snap.forEach((docSnap) => {
      const n = docSnap.data();
      if (!isNoticeExpired(n)) notices.push(n);
    });

    const urgent = notices.find((n) => n.isUrgent) || null;
    if (banner && bannerText) {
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
    }

    if (container) {
      container.innerHTML = '';
      notices.slice(0, 3).forEach((n) => {
        const article = document.createElement('article');
        article.className = n.isUrgent ? 'notice-item notice-item--urgent' : 'notice-item';

        const top = document.createElement('div');
        top.className = 'notice-item__top';

        const dateEl = document.createElement('span');
        dateEl.className = 'notice-item__date';
        const d = n.createdAt?.toDate ? n.createdAt.toDate() : new Date();
        dateEl.textContent = d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
        top.appendChild(dateEl);

        if (n.isUrgent) {
          const badge = document.createElement('span');
          badge.className = 'event-badge';
          badge.textContent = 'In evidenza';
          top.appendChild(badge);
        }

        const title = document.createElement('h3');
        title.className = 'notice-item__title';
        title.textContent = n.title;

        const body = document.createElement('p');
        body.textContent = n.message;

        article.append(top, title, body);
        container.appendChild(article);
      });
    }
  } catch (err) {
    console.error('Errore lettura avvisi:', err);
  }
}

/* 4. Popolamento Card Evento in Primo Piano nella Hero */
function updateHeroSpotlight(ev, isPast = false) {
  const media = document.getElementById('heroSpotlightMedia');
  const img = document.getElementById('heroSpotlightImg');
  const badge = document.getElementById('heroSpotlightBadge');
  const dateEl = document.getElementById('heroSpotlightDate');
  const titleEl = document.getElementById('heroSpotlightTitle');
  const locEl = document.getElementById('heroSpotlightLocation');
  const btn = document.getElementById('heroSpotlightBtn');

  if (!ev || !img || !titleEl) return;

  const rawCoverUrl =
    ev.coverUrl && ev.coverUrl.trim() ? ev.coverUrl.trim() : SITE_ASSETS.logo;
  const normalizedUrl = normalizeImageUrl(rawCoverUrl);

  attachImageFallback(img, rawCoverUrl);
  img.src = normalizedUrl;
  img.alt = ev.title;
  img.style.objectFit = '';
  img.style.padding = '';
  img.style.cursor = 'zoom-in';
  img.onclick = () => openPosterLightbox(rawCoverUrl, ev.title);

  if (media) {
    media.style.setProperty('--poster-bg', `url("${normalizedUrl}")`);
    media.classList.add('has-poster-bg');
  }

  if (badge) {
    badge.textContent = isPast ? 'Ultimo evento' : ev.category || 'In programma';
  }
  if (dateEl) {
    dateEl.textContent = formatItalianDate(ev.dateStart);
  }
  titleEl.textContent = ev.title;
  if (locEl) {
    locEl.textContent = `Luogo: ${ev.location || 'Monte di Procida'}`;
  }
  if (btn) {
    btn.hidden = false;
    btn.onclick = () => openEventDetailsModal(ev);
  }
}

/* 5. Caricamento Prossimo Evento per Hero Spotlight & Countdown */
async function loadHeroNextEvent() {
  try {
    const q = query(collection(db, 'events'), orderBy('dateStart', 'asc'));
    const snap = await getDocs(q);
    const cdBox = document.getElementById('countdownBox');

    if (snap.empty) {
      if (cdBox) {
        cdBox.hidden = true;
        cdBox.style.display = 'none';
      }
      return;
    }

    const now = Date.now();
    const allEvents = [];
    snap.forEach((docSnap) => {
      const ev = docSnap.data();
      if (ev && ev.dateStart) {
        allEvents.push({ id: docSnap.id, ...ev });
      }
    });

    if (!allEvents.length) {
      if (cdBox) {
        cdBox.hidden = true;
        cdBox.style.display = 'none';
      }
      return;
    }

    const nextIndex = allEvents.findIndex((ev) => !isEventPast(ev, now));
    if (nextIndex === -1) {
      if (cdBox) {
        cdBox.hidden = true;
        cdBox.style.display = 'none';
      }
      updateHeroSpotlight(allEvents[allEvents.length - 1], true);
    } else {
      if (cdBox) {
        cdBox.hidden = false;
        cdBox.style.display = '';
      }
      const nextEvent = allEvents[nextIndex];
      const cdTitle = document.getElementById('countdownEventTitle');
      if (cdTitle) cdTitle.textContent = nextEvent.title;
      startCountdown(nextEvent.dateStart);
      updateHeroSpotlight(nextEvent, false);
    }
  } catch (err) {
    console.error('Errore lettura prossimo evento:', err);
  }
}

/* 6. Animazione Rivelazione allo Scroll */
function initScrollReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );

  items.forEach((el) => observer.observe(el));
}

/* 7. Pulsanti Calendario */
function initCalendarButtons() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.js-download-ics');
    if (!btn) return;

    downloadICSFile({
      title: btn.dataset.title,
      start: btn.dataset.start,
      end: btn.dataset.end,
      location: btn.dataset.location,
      description: btn.dataset.desc,
      uid: btn.dataset.id || btn.dataset.uid,
    });
  });
}

/* 8. Salvataggio Iscritti Newsletter su Firestore */
function initNewsletterForm() {
  const form = document.getElementById('newsletterForm');
  const feedback = document.getElementById('newsletterFeedback');
  const submitBtn = document.getElementById('subSubmitBtn');
  if (!form || !feedback) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const honeypot = document.getElementById('subWebsite').value;
    if (honeypot) return;

    const name = document.getElementById('subName').value.trim();
    const email = document.getElementById('subEmail').value.trim().toLowerCase();
    const privacy = document.getElementById('subPrivacy').checked;

    feedback.className = 'form-feedback';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      feedback.textContent = 'Inserisci un indirizzo email valido.';
      feedback.classList.add('is-error');
      return;
    }

    if (!privacy) {
      feedback.textContent = 'Spunta la casella per acconsentire alla ricezione degli avvisi.';
      feedback.classList.add('is-error');
      return;
    }

    submitBtn.disabled = true;

    try {
      if (isFirebaseConfigured()) {
        const emailNormalizzata = email.trim().toLowerCase();
        await setDoc(doc(db, 'subscribers', emailNormalizzata), {
          email: emailNormalizzata,
          name,
          consent: true,
          consentAt: serverTimestamp(),
          subscribedAt: serverTimestamp(),
          consentTextVersion: 'v1',
          source: 'sito',
        });
      }

      feedback.textContent = 'Grazie! Iscrizione registrata correttamente.';
      feedback.classList.add('is-success');
      form.reset();
    } catch (err) {
      feedback.textContent = 'Impossibile completare l’iscrizione al momento. Riprova più tardi.';
      feedback.classList.add('is-error');
    } finally {
      submitBtn.disabled = false;
    }
  });
}
/* Illustrazioni home: appaiono scorrendo, come disegnate a mano */
(function initDrawPhotos() {
  const imgs = document.querySelectorAll('.draw-stage');
  if (!imgs.length) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let ticking = false;
  function update() {
    ticking = false;
    const vh = window.innerHeight || 1;
    imgs.forEach((img) => {
      const rect = img.getBoundingClientRect();
      const start = vh * 0.98;
      const end = vh * 0.32;
      const progress = Math.min(1, Math.max(0, (start - rect.top) / (start - end)));
      img.style.setProperty('--draw', progress.toFixed(3));
    });
  }
  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  }
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  update();
})();
