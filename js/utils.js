/* ==========================================================================
   FLEGREA FOOD LOVERS (FFL) — Funzioni di Utilità Condivise
   ========================================================================== */

/**
 * Converte null/undefined in stringa vuota ed esegue l'escape delle entità HTML
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Accetta solo URL che iniziano con http:// o https://, altrimenti restituisce stringa vuota
 */
export function safeUrl(value) {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

/**
 * Restituisce true se l'evento è concluso (usa dateEnd se valida, altrimenti dateStart + 3 ore)
 */
export function isEventPast(ev, now = Date.now()) {
  if (!ev) return false;
  if (ev.dateEnd) {
    const endMs = new Date(ev.dateEnd).getTime();
    if (!Number.isNaN(endMs)) return endMs < now;
  }
  if (ev.dateStart) {
    const startMs = new Date(ev.dateStart).getTime();
    if (!Number.isNaN(startMs)) return startMs + 3 * 60 * 60 * 1000 < now;
  }
  return false;
}

/**
 * Restituisce true se l'avviso ha una scadenza (expiresAt) già superata
 */
export function isNoticeExpired(notice, now = Date.now()) {
  if (!notice || !notice.expiresAt) return false;
  const expMs = new Date(`${notice.expiresAt}T23:59:59`).getTime();
  if (Number.isNaN(expMs)) return false;
  return expMs < now;
}

/**
 * Restituisce true dal 1° dicembre al 7 gennaio inclusi (a cavallo d'anno)
 */
export function isChristmasSeason(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return false;
  const month = d.getMonth();
  const day = d.getDate();
  return (month === 11 && day >= 1) || (month === 0 && day <= 7);
}

/**
 * Configurazione centralizzata delle risorse grafiche condivise (Single Source of Truth)
 */
export const SITE_ASSETS = {
  logo: isChristmasSeason()
    ? 'assets/img/logo-ffl-natalizio.png'
    : 'assets/img/logo-ffl.png',
  aboutPhoto: 'assets/img/foto-gruppo-chi-siamo.jpeg',
};

/**
 * Configurazione centralizzata di Menu, Contatti e Social (Single Source of Truth)
 * Modifica QUI per aggiornare in automatico tutte le pagine del sito.
 */
export const SITE_CONFIG = {
  brandName: 'Flegrea Food Lovers',
  brandSub: 'Monte di Procida • Campi Flegrei',
  footerSub: 'Associazione No-Profit',
  footerDesc:
    'Promozione della cultura gastronomica, dei prodotti tipici e della convivialità a Monte di Procida e nei Campi Flegrei.',
  address: 'Monte di Procida (NA), Campi Flegrei',
  email: 'flegreafoodlovers@gmail.com',
  whatsappUrl: 'https://whatsapp.com/channel/',
  instagramUrl: 'https://www.instagram.com/flegreafoodlovers?knvt=MWwwMmpjY2ZwcXIxMg==',
  facebookUrl: 'https://www.facebook.com/flegreafoodlovers/',
  copyright: '© 2026 Flegrea Food Lovers (FFL) — Monte di Procida. Tutti i diritti riservati.',
  navLinks: [
    { href: 'index.html', label: 'Home' },
    { href: 'chi-siamo.html', label: 'Chi siamo' },
    { href: 'eventi.html', label: 'Eventi' },
    { href: 'galleria.html', label: 'Galleria' },
    { href: 'parcheggi.html', label: 'Come arrivare' },
    { href: 'avvisi.html', label: 'Avvisi e Contatti' },
  ],
};

/**
 * Popola automaticamente Header e Footer sulle pagine pubbliche da un'unica sorgente
 */
export function renderSharedLayout() {
  const currentFile = window.location.pathname.split('/').pop() || 'index.html';
  if (currentFile === 'admin.html') return;

  const headerEl = document.querySelector('header.site-header');
  if (headerEl) {
    const desktopLinks = SITE_CONFIG.navLinks
      .map((item) => {
        const isCurrent = currentFile === item.href ? ' aria-current="page"' : '';
        return `<a href="${item.href}" class="nav-link"${isCurrent}>${item.label}</a>`;
      })
      .join('');

    const mobileLinks = SITE_CONFIG.navLinks
      .map((item) => {
        const isCurrent = currentFile === item.href ? ' aria-current="page"' : '';
        return `<li><a href="${item.href}" class="mobile-drawer__link"${isCurrent}>${item.label}</a></li>`;
      })
      .join('');

    headerEl.innerHTML = `
      <div class="wrap site-header__inner">
        <a href="index.html" class="brand" aria-label="Torna alla home di ${SITE_CONFIG.brandName}">
          <img
            src="${SITE_ASSETS.logo}"
            alt="Logo ${SITE_CONFIG.brandName}"
            class="brand__logo"
            data-site-asset="logo"
            onerror="this.style.display='none'"
          >
          <div>
            <span class="brand__name">${SITE_CONFIG.brandName}</span>
            <span class="brand__sub">${SITE_CONFIG.brandSub}</span>
          </div>
        </a>

        <nav class="nav-desktop" aria-label="Navigazione principale">
          ${desktopLinks}
        </nav>

        <div class="header-actions">
          <a
            href="${SITE_CONFIG.whatsappUrl}"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn--whatsapp btn--sm"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.17-4.94-4.36-.14-.19-1.18-1.57-1.18-3s.75-2.13 1.01-2.42c.27-.29.58-.36.78-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2.01.89 2.15.07.15.12.32.02.51-.1.19-.14.32-.29.49-.14.17-.3.38-.43.51-.14.14-.29.3-.13.58.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.14.48.22.55.34.07.12.07.69-.17 1.37z"/>
            </svg>
            <span>Canale WhatsApp</span>
          </a>

          <button
            type="button"
            class="menu-toggle"
            id="menuToggle"
            aria-label="Apri menu di navigazione"
            aria-expanded="false"
            aria-controls="mobileDrawer"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <line x1="4" y1="6" x2="20" y2="6"></line>
              <line x1="4" y1="12" x2="20" y2="12"></line>
              <line x1="4" y1="18" x2="20" y2="18"></line>
            </svg>
          </button>
        </div>
      </div>

      <div class="mobile-drawer" id="mobileDrawer">
        <ul class="mobile-drawer__list">
          ${mobileLinks}
        </ul>
        <a
          href="${SITE_CONFIG.whatsappUrl}"
          target="_blank"
          rel="noopener noreferrer"
          class="btn btn--whatsapp"
          style="width: 100%;"
        >
          <span>Unisciti al Canale WhatsApp</span>
        </a>
      </div>
    `;
  }

  const footerEl = document.querySelector('footer.site-footer');
  if (footerEl) {
    footerEl.innerHTML = `
      <div class="wrap">
        <div class="footer-grid">
          <div>
            <div class="brand" style="margin-bottom: 1rem;">
              <img
                src="${SITE_ASSETS.logo}"
                alt="Logo ${SITE_CONFIG.brandName}"
                class="brand__logo"
                data-site-asset="logo"
                onerror="this.style.display='none'"
              >
              <div>
                <span class="brand__name">${SITE_CONFIG.brandName}</span>
                <span class="brand__sub">${SITE_CONFIG.footerSub}</span>
              </div>
            </div>
            <p style="font-size: var(--text-sm); color: var(--color-text-muted); max-width: 38ch;">
              ${SITE_CONFIG.footerDesc}
            </p>
          </div>

          <div>
            <h3 class="footer-heading">Contatti Diretti</h3>
            <ul class="footer-list">
              <li><strong>Sede attività:</strong> ${SITE_CONFIG.address}</li>
              <li>
                <strong>Email:</strong>
                <a href="mailto:${SITE_CONFIG.email}" style="text-decoration: underline;">
                  ${SITE_CONFIG.email}
                </a>
              </li>
              <li>
                <strong>Canale Aggiornamenti:</strong>
                <a href="${SITE_CONFIG.whatsappUrl}" target="_blank" rel="noopener noreferrer" style="text-decoration: underline;">
                  WhatsApp Ufficiale FFL
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 class="footer-heading">Seguici sui Social</h3>
            <div class="footer-social-links">
              <a href="${SITE_CONFIG.instagramUrl}" target="_blank" rel="noopener noreferrer" class="social-pill">
                <span>Instagram</span>
              </a>
              <a href="${SITE_CONFIG.facebookUrl}" target="_blank" rel="noopener noreferrer" class="social-pill">
                <span>Facebook</span>
              </a>
              <a href="${SITE_CONFIG.whatsappUrl}" target="_blank" rel="noopener noreferrer" class="social-pill">
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </div>

        <div class="footer-bottom">
          <p>${SITE_CONFIG.copyright}</p>
          <a href="admin.html" class="admin-quiet-link">Area Direttivo</a>
        </div>
      </div>
    `;
  }
}

// Esegue subito al caricamento del modulo (prima di DOMContentLoaded)
renderSharedLayout();

/**
 * Applica dinamicamente i percorsi centralizzati di SITE_ASSETS a loghi, favicon e foto editoriali
 */
export function applySiteAssets() {
  document.querySelectorAll('img.brand__logo, img[data-site-asset="logo"]').forEach((img) => {
    if (img.getAttribute('src') !== SITE_ASSETS.logo) {
      img.src = SITE_ASSETS.logo;
    }
  });

  document
    .querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]')
    .forEach((link) => {
      if (link.getAttribute('href') !== SITE_ASSETS.logo) {
        link.href = SITE_ASSETS.logo;
      }
    });

  document.querySelectorAll('[data-site-asset]').forEach((el) => {
    const key = el.getAttribute('data-site-asset');
    if (key && key !== 'logo' && SITE_ASSETS[key] && el.tagName === 'IMG') {
      if (el.getAttribute('src') !== SITE_ASSETS[key]) {
        el.src = SITE_ASSETS[key];
      }
    }
  });

  if (!window.location.pathname.endsWith('admin.html')) {
    initPWAInstall();
  }
}

/**
 * Formatta una data ISO o oggetto Date in italiano leggibile (es. "Sabato 12 Dicembre 2026 • Ore 20:00")
 */
export function formatItalianDate(dateInput) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';

  const formatter = new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const timeFormatter = new Intl.DateTimeFormat('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const datePart = formatter.format(date);
  const capitalized = datePart.charAt(0).toUpperCase() + datePart.slice(1);
  return `${capitalized} • Ore ${timeFormatter.format(date)}`;
}

/**
 * Converte una data nel formato richiesto dallo standard iCalendar (.ics)
 */
function toICSDate(dateInput) {
  const d = new Date(dateInput);
  return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

/**
 * Genera e scarica un file .ics compatibile con Apple Calendar, Google Calendar e Outlook
 */
export function downloadICSFile({ title, start, end, location, description, uid }) {
  const dtStart = toICSDate(start);
  const dtEnd = end ? toICSDate(end) : toICSDate(new Date(new Date(start).getTime() + 3 * 60 * 60 * 1000));
  const now = toICSDate(new Date());

  const cleanText = (str = '') =>
    String(str)
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');

  const foldLine = (line) => {
    if (line.length <= 75) return line;
    const chunks = [line.slice(0, 75)];
    let i = 75;
    while (i < line.length) {
      chunks.push(' ' + line.slice(i, i + 74));
      i += 74;
    }
    return chunks.join('\r\n');
  };

  const slug =
    String(title || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'evento-ffl';

  const resolvedUid = uid
    ? `${uid}@flegreafoodlovers.it`
    : `${slug}-${dtStart}@flegreafoodlovers.it`;

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Flegrea Food Lovers//Eventi FFL//IT',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${resolvedUid}`,
    `DTSTAMP:${now}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${cleanText(title)}`,
    `LOCATION:${cleanText(location)}`,
    `DESCRIPTION:${cleanText(description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .map(foldLine)
    .join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Estrae l'ID file da qualsiasi formato URL di Google Drive
 * (/file/d/ID, ?id=ID, &id=ID, /d/ID).
 */
export function extractDriveFileId(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const url = rawUrl.trim();
  if (!url) return '';

  const fileIdMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileIdMatch && fileIdMatch[1]) {
    return fileIdMatch[1];
  }

  const queryIdMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (queryIdMatch && queryIdMatch[1]) {
    return queryIdMatch[1];
  }

  const shortDMatch = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (shortDMatch && shortDMatch[1]) {
    return shortDMatch[1];
  }

  return '';
}

/**
 * Restituisce l'URL per il download del file originale da Google Drive
 * oppure l'URL originale invariato.
 */
export function getOriginalDownloadUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const url = rawUrl.trim();
  if (!url) return '';

  const fileId = extractDriveFileId(url);
  if (fileId) {
    return `https://drive.google.com/uc?export=download&id=${fileId}`;
  }

  return url;
}

export function initSeasonalEffect() {
  if (!isChristmasSeason()) return;

  document.body.classList.add('is-christmas');

  // 1. Filo ondeggiante di lampadine natalizie sotto l'header
  const header = document.querySelector('header.site-header') || document.querySelector('header');
  if (header && !header.querySelector('.xmas-garland')) {
    const garland = document.createElement('div');
    garland.className = 'xmas-garland';
    garland.setAttribute('aria-hidden', 'true');

    // Filo curvo continuo in SVG
    const wireSvg = `
      <svg class="xmas-garland__wire" width="100%" height="22" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="xmasWirePattern" width="160" height="22" patternUnits="userSpaceOnUse">
            <path d="M0,2 Q40,16 80,4 Q120,16 160,2" fill="none" stroke="#351827" stroke-width="2" />
            <g transform="translate(80,4)">
              <path d="M-7,-2 Q-3,-6 0,0 Q-4,3 -7,-2 Z" fill="#2b6e3f" />
              <path d="M7,-2 Q3,-6 0,0 Q4,3 7,-2 Z" fill="#2b6e3f" />
              <circle cx="0" cy="0" r="2.2" fill="#d62828" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="22" fill="url(#xmasWirePattern)" />
      </svg>
    `;
    garland.innerHTML = wireSvg;

    // Lampadine dinamiche distribuite su tutta la larghezza con oscillazione e scintillio sfalsati
    const bulbsRow = document.createElement('div');
    bulbsRow.className = 'xmas-garland__bulbs';
    const bulbCount =
      window.innerWidth < 768
        ? Math.max(6, Math.floor(window.innerWidth / 56))
        : Math.max(24, Math.ceil(window.innerWidth / 44));
    const colors = ['red', 'gold', 'green', 'warm'];

    for (let i = 0; i < bulbCount; i++) {
      const color = colors[i % colors.length];
      const bulb = document.createElement('span');
      bulb.className = `xmas-bulb-item xmas-bulb-item--${color}`;
      bulb.style.animationDelay = `${((i % 5) * 0.45).toFixed(2)}s, ${((i % 4) * 0.6).toFixed(2)}s`;
      bulb.style.marginTop = i % 2 === 0 ? '4px' : '10px';
      bulbsRow.appendChild(bulb);
    }

    garland.appendChild(bulbsRow);
    header.appendChild(garland);
  }

  // 2. Effetto neve discreto
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (document.getElementById('snowContainer')) return;

  const container = document.createElement('div');
  container.id = 'snowContainer';
  container.className = 'snow-container';
  container.setAttribute('aria-hidden', 'true');

  const count = window.innerWidth < 768 ? 18 : 32;

  for (let i = 0; i < count; i++) {
    const flake = document.createElement('span');
    flake.className = 'snowflake';

    const size = (Math.random() * 5 + 4).toFixed(1);
    const left = (Math.random() * 100).toFixed(2);
    const duration = (Math.random() * 7 + 8).toFixed(2);
    const delay = (Math.random() * -15).toFixed(2);
    const opacity = (Math.random() * 0.45 + 0.5).toFixed(2);

    flake.style.width = `${size}px`;
    flake.style.height = `${size}px`;
    flake.style.left = `${left}%`;
    flake.style.opacity = opacity;
    flake.style.animationDuration = `${duration}s`;
    flake.style.animationDelay = `${delay}s`;

    container.appendChild(flake);
  }

  document.body.appendChild(container);
}

/**
 * Normalizza un URL immagine. Se è un link condiviso di Google Drive,
 * restituisce l'URL thumbnail ad alta risoluzione (https://drive.google.com/thumbnail?id=FILE_ID&sz=w1600).
 * Altrimenti restituisce l'URL originale invariato.
 */
export function normalizeImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const url = rawUrl.trim();
  if (!url) return '';

  const fileId = extractDriveFileId(url);
  if (fileId) {
    return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`;
  }

  return url;
}

const LOCAL_IMAGE_FALLBACK = SITE_ASSETS.logo;

/**
 * Collega una catena di fallback su un tag <img> prima di impostare src,
 * così le immagini di Google Drive vengono caricate anche se un endpoint viene bloccato.
 */
export function attachImageFallback(imgEl, rawUrl) {
  if (!imgEl) return;
  const fileId = extractDriveFileId(rawUrl);
  imgEl.dataset.fallbackStage = '0';
  imgEl.onerror = () => {
    const stage = Number(imgEl.dataset.fallbackStage || '0');
    if (stage === 0 && fileId) {
      imgEl.dataset.fallbackStage = '1';
      imgEl.src = `https://lh3.googleusercontent.com/d/${fileId}=w1600`;
      return;
    }
    if (stage === 1 && fileId) {
      imgEl.dataset.fallbackStage = '2';
      imgEl.src = `https://drive.google.com/uc?export=view&id=${fileId}`;
      return;
    }
    if (stage < 3) {
      imgEl.dataset.fallbackStage = '3';
      imgEl.onerror = null;
      imgEl.src = LOCAL_IMAGE_FALLBACK;
    }
  };
}

/**
 * Elenco ufficiale dei parcheggi di Monte di Procida
 */
export const DEFAULT_PARKINGS = [
  {
    id: 'comune',
    name: 'Parcheggio Comune di Monte di Procida',
    type: 'Gratuito (Strisce bianche)',
    badgeType: 'free',
    details: 'Sosta gratuita su strisce bianche nei pressi della sede comunale.',
    mapsUrl: 'https://maps.app.goo.gl/2vHzP7znwa1aXf8B7',
    siteUrl: '',
  },
  {
    id: 'il-faro',
    name: 'Parcheggio Il Faro — Piazza XXVII Gennaio',
    type: 'A pagamento (Custodito / Automatico)',
    badgeType: 'paid',
    details:
      'Auto: € 1,00 prima ora, poi € 1,00 ogni 30 min (€ 20,00/giorno). Moto: € 1,00/ora o frazione (€ 5,00/giorno senza navetta, € 10,00/giorno con navetta). Cassa automatica con inserimento targa in caso di smarrimento ticket.',
    mapsUrl: 'https://maps.google.com/?q=Parcheggio+Il+Faro+Piazza+XXVII+Gennaio+Monte+di+Procida',
    siteUrl: 'https://www.ilfaromdp.it/',
  },
  {
    id: 'pedecone',
    name: 'Parcheggio Comunale Via Pedecone',
    type: 'Strisce blu',
    badgeType: 'blue',
    details: 'Parcheggio comunale su strisce blu in Via Pedecone.',
    mapsUrl: 'https://maps.app.goo.gl/z35QqDrRfApD6QHK9',
    siteUrl: '',
  },
  {
    id: 'parco-benessere',
    name: 'Parcheggio Parco del Benessere',
    type: 'Strisce blu',
    badgeType: 'blue',
    details: 'Area di sosta comunale su strisce blu presso il Parco del Benessere.',
    mapsUrl: 'https://maps.app.goo.gl/753A9LRvVcw9MJW97',
    siteUrl: '',
  },
  {
    id: 'scialoia',
    name: 'Parcheggio Comunale Via Scialoia',
    type: 'Strisce blu',
    badgeType: 'blue',
    details: 'Parcheggio comunale su strisce blu in Via Scialoia.',
    mapsUrl: 'https://maps.app.goo.gl/HM2E5fJ9d3ZRgxSN7',
    siteUrl: '',
  },
  {
    id: 'sant-antonio',
    name: 'Parcheggio Comunale Sant’Antonio',
    type: 'Strisce blu',
    badgeType: 'blue',
    details: 'Parcheggio comunale su strisce blu in zona Sant’Antonio.',
    mapsUrl: 'https://maps.app.goo.gl/rReN5dWrZQuTWHG98',
    siteUrl: '',
  },
  {
    id: 'san-giuseppe',
    name: 'Parcheggio Chiesa San Giuseppe',
    type: 'Strisce blu',
    badgeType: 'blue',
    details: 'Parcheggio comunale su strisce blu nei pressi della Chiesa di San Giuseppe.',
    mapsUrl: 'https://maps.app.goo.gl/YzByTey3pMpvga6R6',
    siteUrl: '',
  },
];

/**
 * Apre la locandina o foto a schermo intero (Poster Lightbox) con download originale
 */
export function openPosterLightbox(imageUrl, altText = 'Locandina evento') {
  if (!imageUrl) return;

  let lightbox = document.getElementById('posterLightbox');
  if (!lightbox) {
    lightbox = document.createElement('div');
    lightbox.id = 'posterLightbox';
    lightbox.className = 'poster-lightbox';
    lightbox.setAttribute('role', 'dialog');
    lightbox.setAttribute('aria-modal', 'true');
    lightbox.setAttribute('aria-label', 'Ingrandimento immagine');

    lightbox.innerHTML = `
      <div class="poster-lightbox__backdrop"></div>
      <div class="poster-lightbox__topbar">
        <a
          class="btn btn--primary btn--sm"
          id="posterLightboxDownload"
          href="#"
          target="_blank"
          rel="noopener noreferrer"
          download
        >
          Scarica foto originale
        </a>
        <button type="button" class="poster-lightbox__close" id="posterLightboxClose" aria-label="Chiudi immagine">
          Chiudi &times;
        </button>
      </div>
      <div class="poster-lightbox__dialog">
        <img class="poster-lightbox__img" id="posterLightboxImg" src="" alt="">
      </div>
    `;

    document.body.appendChild(lightbox);

    const close = () => {
      lightbox.classList.remove('is-open');
      lightbox.hidden = true;
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKeyDown);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') close();
    };

    lightbox.querySelector('#posterLightboxClose').addEventListener('click', close);
    lightbox.querySelector('.poster-lightbox__backdrop').addEventListener('click', close);
    lightbox._close = close;
    lightbox._onKeyDown = onKeyDown;
  }

  const img = lightbox.querySelector('#posterLightboxImg');
  const downloadBtn = lightbox.querySelector('#posterLightboxDownload');
  attachImageFallback(img, imageUrl);
  img.src = normalizeImageUrl(imageUrl);
  img.alt = altText;
  if (downloadBtn) {
    downloadBtn.href = getOriginalDownloadUrl(imageUrl);
  }

  lightbox.hidden = false;
  requestAnimationFrame(() => lightbox.classList.add('is-open'));
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', lightbox._onKeyDown);
  lightbox.querySelector('#posterLightboxClose').focus();
}

/**
 * Apre la modale dei dettagli completi dell'evento
 */
export function openEventDetailsModal(ev) {
  if (!ev) return;

  let modal = document.getElementById('eventDetailsModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'eventDetailsModal';
    modal.className = 'event-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Dettagli evento');

    modal.innerHTML = `
      <div class="event-modal__backdrop"></div>
      <div class="event-modal__container">
        <div class="event-modal__content" id="eventModalContent"></div>
      </div>
    `;

    document.body.appendChild(modal);

    const close = () => {
      modal.classList.remove('is-open');
      modal.hidden = true;
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKeyDown);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') close();
    };

    modal.querySelector('.event-modal__backdrop').addEventListener('click', close);
    modal._close = close;
    modal._onKeyDown = onKeyDown;
  }

  const content = modal.querySelector('#eventModalContent');

  // Determina parcheggi selezionati
  const selectedParkings = [];
  if (Array.isArray(ev.parkings)) {
    ev.parkings.forEach((pId) => {
      const match = DEFAULT_PARKINGS.find((p) => p.id === pId);
      if (match) selectedParkings.push(match);
    });
  }

  const hasParkingInfo = selectedParkings.length > 0 || Boolean(ev.customParking);
  const rawCoverUrl =
    safeUrl(ev.coverUrl) ||
    'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=80';
  const galleryItems = Array.isArray(ev.gallery)
    ? ev.gallery.map((item) => safeUrl(item)).filter((item) => item !== '')
    : [];

  const safeTitle = escapeHtml(ev.title);
  const safeCategory = escapeHtml(ev.category || 'Evento');
  const safeParticipation = escapeHtml(ev.participationInfo);
  const safeDate = escapeHtml(formatItalianDate(ev.dateStart));
  const safeLocation = escapeHtml(ev.location);
  const safeDescHtml = ev.description ? escapeHtml(ev.description).replace(/\n/g, '<br>') : '';
  const safeCustomParking = escapeHtml(ev.customParking);
  const safeDownloadUrl = escapeHtml(safeUrl(getOriginalDownloadUrl(rawCoverUrl)));
  const safeMapsHref = escapeHtml(
    safeUrl(ev.mapsUrl) || `https://maps.google.com/?q=${encodeURIComponent(ev.location || '')}`
  );
  const safePhone = escapeHtml(ev.phone);
  const safePhoneHref = ev.phone ? escapeHtml(String(ev.phone).replace(/[^\d+]/g, '')) : '';

  content.innerHTML = `
    <button type="button" class="event-modal__close" id="eventModalClose" aria-label="Chiudi dettagli evento">&times;</button>
    
    <div class="event-modal__media-wrapper">
      <img
        id="eventModalCoverImg"
        src=""
        alt="${safeTitle}"
        class="event-modal__media"
        title="Clicca per ingrandire e scaricare la foto originale"
      >
      <span class="event-modal__zoom-hint">Clicca per ingrandire o scaricare</span>
    </div>

    <div class="event-modal__body">
      <div class="event-card__meta" style="margin-bottom: 0.65rem;">
        <span class="event-badge">${safeCategory}</span>
        ${
          ev.participationInfo
            ? `<span class="event-badge" style="background-color: var(--color-accent-light); color: var(--color-accent-hover);">${safeParticipation}</span>`
            : ''
        }
      </div>

      <h2 class="event-modal__title">${safeTitle}</h2>

      <div class="event-modal__info-list">
        <div class="event-modal__info-item">
          <span class="event-modal__info-label">Data e ora:</span>
          <strong>${safeDate}</strong>
        </div>
        <div class="event-modal__info-item">
          <span class="event-modal__info-label">Luogo:</span>
          <span>${safeLocation}</span>
        </div>
      </div>

      <div class="event-modal__desc">
        ${safeDescHtml ? `<p>${safeDescHtml}</p>` : ''}
      </div>

      ${
        hasParkingInfo
          ? `
        <div class="event-modal__parking-box">
          <h3 class="event-modal__section-heading">Dove parcheggiare per questo evento</h3>
          ${
            selectedParkings.length > 0
              ? `
            <ul class="event-modal__parking-list">
              ${selectedParkings
                .map(
                  (p) => `
                <li class="event-modal__parking-item">
                  <div>
                    <strong>${escapeHtml(p.name)}</strong>
                    <span class="parking-badge parking-badge--${escapeHtml(p.badgeType)}">${escapeHtml(p.type)}</span>
                    <p class="event-modal__parking-details">${escapeHtml(p.details)}</p>
                  </div>
                  <a href="${escapeHtml(safeUrl(p.mapsUrl))}" target="_blank" rel="noopener noreferrer" class="btn btn--secondary btn--xs" style="margin-top: 0.35rem;">
                    <span>Apri Maps</span>
                  </a>
                </li>
              `
                )
                .join('')}
            </ul>
          `
              : ''
          }
          ${
            ev.customParking
              ? `
            <p class="event-modal__custom-parking">
              <strong>Info extra parcheggio:</strong> ${safeCustomParking}
            </p>
          `
              : ''
          }
        </div>
      `
          : ''
      }

      ${
        galleryItems.length > 0
          ? `
        <div class="event-modal__gallery">
          <h3 class="event-modal__section-heading">Galleria foto dell'evento</h3>
          <div class="event-modal__gallery-grid">
            ${galleryItems
              .map(
                (photoUrl, index) => `
              <button
                type="button"
                class="event-modal__gallery-item"
                data-gallery-index="${index}"
                aria-label="Apri foto ${index + 1} di ${safeTitle}"
              >
                <img
                  src=""
                  alt="${safeTitle} — Foto ${index + 1}"
                  loading="lazy"
                >
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      `
          : ''
      }

      <div class="event-modal__actions">
        <a
          href="${safeDownloadUrl}"
          target="_blank"
          rel="noopener noreferrer"
          download
          class="btn btn--secondary btn--sm"
        >
          <span>Scarica locandina originale</span>
        </a>

        <a href="${safeMapsHref}" target="_blank" rel="noopener noreferrer" class="btn btn--secondary btn--sm">
          <span>Apri su Google Maps</span>
        </a>

        ${
          ev.phone
            ? `
          <a href="tel:${safePhoneHref}" class="btn btn--secondary btn--sm">
            <span>Chiama: ${safePhone}</span>
          </a>
        `
            : ''
        }

        <button type="button" class="btn btn--primary btn--sm" id="modalCalBtn">
          <span>Salva nel calendario</span>
        </button>

        <button type="button" class="btn btn--secondary btn--sm" id="modalShareBtn">
          <span>Condividi</span>
        </button>
      </div>
    </div>
  `;

  // Aggancia il gestore errori PRIMA di impostare src così nessun fallback viene saltato
  const coverImgEl = content.querySelector('#eventModalCoverImg');
  attachImageFallback(coverImgEl, rawCoverUrl);
  coverImgEl.src = normalizeImageUrl(rawCoverUrl);

  content.querySelectorAll('.event-modal__gallery-item').forEach((btn) => {
    const idx = Number(btn.dataset.galleryIndex);
    const rawPhotoUrl = galleryItems[idx];
    const galleryImg = btn.querySelector('img');
    attachImageFallback(galleryImg, rawPhotoUrl);
    galleryImg.src = normalizeImageUrl(rawPhotoUrl);
    btn.addEventListener('click', () => {
      openPosterLightbox(rawPhotoUrl, `${ev.title} — Foto ${idx + 1}`);
    });
  });

  content.querySelector('#eventModalClose').addEventListener('click', modal._close);
  content.querySelector('.event-modal__media-wrapper').addEventListener('click', () => {
    openPosterLightbox(rawCoverUrl, ev.title);
  });

  content.querySelector('#modalCalBtn').addEventListener('click', () => {
    downloadICSFile({
      title: `${ev.title} — FFL`,
      start: ev.dateStart,
      end: ev.dateEnd,
      location: ev.location,
      description: ev.description,
      uid: ev.id,
    });
  });

  content.querySelector('#modalShareBtn').addEventListener('click', async () => {
    const shareData = {
      title: ev.title,
      text: `${ev.title} — ${ev.location}`,
      url: window.location.href,
    };
    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
      } catch (err) {}
    } else {
      const waUrl = `https://wa.me/?text=${encodeURIComponent(`*${ev.title}*\nLuogo: ${ev.location}\n${window.location.href}`)}`;
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    }
  });

  modal.hidden = false;
  requestAnimationFrame(() => modal.classList.add('is-open'));
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', modal._onKeyDown);
  content.querySelector('#eventModalClose').focus();
}

/**
 * Inizializza il pulsante "Torna su" (Back to top) ad accesso rapido
 */
export function initBackToTop() {
  if (document.getElementById('backToTopBtn')) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'backToTopBtn';
  btn.className = 'back-to-top';
  btn.setAttribute('aria-label', "Torna all'inizio della pagina");
  btn.hidden = true;

  btn.innerHTML = `
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <line x1="12" y1="19" x2="12" y2="5"></line>
      <polyline points="5 12 12 5 19 12"></polyline>
    </svg>
  `;

  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  window.addEventListener(
    'scroll',
    () => {
      if (window.scrollY > 450) {
        btn.hidden = false;
      } else {
        btn.hidden = true;
      }
    },
    { passive: true }
  );

  document.body.appendChild(btn);
}

/**
 * Registra il Service Worker PWA e gestisce il pulsante discreto "Installa App"
 */
export function initPWAInstall() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  if (isStandalone || document.getElementById('pwaInstallBtn')) return;

  let deferredPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;

    const footerBottom = document.querySelector('.footer-bottom');
    if (!footerBottom || document.getElementById('pwaInstallBtn')) return;

    const installBtn = document.createElement('button');
    installBtn.type = 'button';
    installBtn.id = 'pwaInstallBtn';
    installBtn.className = 'btn btn--secondary btn--xs';
    installBtn.textContent = 'Installa App';
    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      installBtn.remove();
    });

    footerBottom.appendChild(installBtn);
  });
}

/**
 * Contatore visitatori anonimo senza cookie.
 * Conta 1 visita per dispositivo/browser al giorno: la data dell'ultima
 * visita è salvata in localStorage, quindi ricaricare la pagina, aprire
 * una nuova scheda o chiudere e riaprire il browser lo stesso giorno
 * NON incrementa più il contatore. Il giorno dopo conta di nuovo.
 * Dispositivi diversi (o browser diversi) hanno localStorage diversi,
 * quindi contano come visitatori diversi, come richiesto.
 * Prima usava sessionStorage (1 visita per sessione): bastava chiudere
 * la scheda per contare di nuovo, ed è quello che gonfiava il contatore.
 */
export async function trackAnonymousVisit(db, { doc, setDoc, increment, serverTimestamp }) {
  if (!db) return;
  try {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const monthKey = `${yyyy}-${mm}`;
    const dayKey = `${yyyy}-${mm}-${dd}`;

    const rawPath = window.location.pathname.split('/').pop() || 'index.html';
    const pageKey = rawPath.replace(/\.html$/i, '') || 'index';

    const ops = [];

    // 1 visita al giorno per dispositivo/browser
    const visitKey = 'ffl_visit_day';
    let alreadyCountedToday = false;
    try {
      alreadyCountedToday = localStorage.getItem(visitKey) === dayKey;
      if (!alreadyCountedToday) localStorage.setItem(visitKey, dayKey);
    } catch (e) {
      // localStorage non disponibile (navigazione privata): ripiega su sessione
      alreadyCountedToday = !!sessionStorage.getItem('ffl_visit_recorded');
      if (!alreadyCountedToday) sessionStorage.setItem('ffl_visit_recorded', '1');
    }
    if (!alreadyCountedToday) {
      ops.push(
        setDoc(doc(db, 'analytics', 'totals'), { total: increment(1), updatedAt: serverTimestamp() }, { merge: true }),
        setDoc(doc(db, 'analytics', `month_${monthKey}`), { count: increment(1), month: monthKey }, { merge: true }),
        setDoc(doc(db, 'analytics', `day_${dayKey}`), { count: increment(1), day: dayKey }, { merge: true })
      );
    }

    // 1 visualizzazione pagina al giorno per dispositivo/browser
    const pageDayKey = `ffl_page_${pageKey}_${dayKey}`;
    let pageAlreadyCounted = false;
    try {
      pageAlreadyCounted = !!localStorage.getItem(pageDayKey);
      if (!pageAlreadyCounted) localStorage.setItem(pageDayKey, '1');
    } catch (e) {
      pageAlreadyCounted = !!sessionStorage.getItem(`ffl_page_${pageKey}`);
      if (!pageAlreadyCounted) sessionStorage.setItem(`ffl_page_${pageKey}`, '1');
    }
    if (!pageAlreadyCounted) {
      ops.push(
        setDoc(doc(db, 'analytics', 'pages'), { [pageKey]: increment(1) }, { merge: true })
      );
    }

    if (ops.length > 0) {
      await Promise.all(ops);
    }
  } catch (err) {
    // Silenzioso: non blocca mai la navigazione pubblica
  }
}