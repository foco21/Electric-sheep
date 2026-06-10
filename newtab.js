/* ── Film grain ─────────────────────────────────────────────────────────── */
(function initGrain() {
  const canvas = document.getElementById('grain');
  const ctx    = canvas.getContext('2d');

  // Offscreen buffer drawn at 1/3 resolution — scales up to ~3 px blobs,
  // which reads as organic film grain rather than digital noise.
  const buf  = document.createElement('canvas');
  const bctx = buf.getContext('2d');

  const SCALE = 1.5;  // finer pixels = tv static vs film grain
  const SIGMA = 52;   // higher contrast for static-like snap

  function resize() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
    buf.width     = Math.ceil(window.innerWidth  / SCALE);
    buf.height    = Math.ceil(window.innerHeight / SCALE);
  }
  resize();
  window.addEventListener('resize', resize);

  // Box-Muller transform — proper Gaussian distribution, much more
  // film-like than uniform random (which produces harsh flat noise).
  function gauss() {
    let u, v, s;
    do {
      u = Math.random() * 2 - 1;
      v = Math.random() * 2 - 1;
      s = u * u + v * v;
    } while (s >= 1 || s === 0);
    const f = Math.sqrt(-2 * Math.log(s) / s);
    // returns two independent N(0,1) values — use both to halve BM calls
    gauss._b = v * f;
    gauss._bReady = true;
    return u * f;
  }
  gauss._bReady = false;

  function nextGauss() {
    if (gauss._bReady) { gauss._bReady = false; return gauss._b; }
    return gauss();
  }

  function draw() {
    const w = buf.width, h = buf.height;
    const img = bctx.createImageData(w, h);
    const d   = img.data;

    for (let i = 0; i < d.length; i += 4) {
      // Near-monochromatic for TV static — single luminance value with
      // tiny colour jitter so it reads as static not colour noise.
      const lum = 128 + nextGauss() * SIGMA;
      d[i]   = Math.max(0, Math.min(255, lum + Math.random() * 6 - 3)) | 0;
      d[i+1] = Math.max(0, Math.min(255, lum + Math.random() * 6 - 3)) | 0;
      d[i+2] = Math.max(0, Math.min(255, lum + Math.random() * 6 - 3)) | 0;

      // Power-law alpha — keeps it subtle; occasional bright flashes
      const t = Math.random();
      d[i+3] = (t * t * 58) | 0;
    }

    bctx.putImageData(img, 0, 0);

    // Scale up with no smoothing — preserves the crisp grain-blob edges.
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf, 0, 0, canvas.width, canvas.height);
  }

  // Animate SVG grain filter on the greeting text in sync with canvas grain
  const tgTurb = document.getElementById('tg-turb');
  let tgSeed = 1;

  function drawAll() {
    draw();
    if (tgTurb) {
      tgSeed = (tgSeed % 999) + 1;
      tgTurb.setAttribute('seed', tgSeed);
    }
  }

  drawAll();
  setInterval(drawAll, 60); // ~16fps — fast enough for static flicker
})();


function setFooterCaption(text) {
  document.getElementById('footer-caption').textContent = text;
  const inp = document.getElementById('caption-input');
  if (inp) inp.value = text;
}

// ── Unsplash ─────────────────────────────────────────────────────────────
const UNSPLASH_KEY = 'iVIZ-5X3VU7uEnpWpVNexPcH5qM71yUbclodp97cDu8';

// Returns a string cache-bucket, or null = always fetch (every-tab mode)
function getUnsplashCacheKey() {
  const interval = localStorage.getItem('es_unsplash_interval') || 'daily';
  if (interval === 'tab') return null;
  if (interval === 'daily') return new Date().toDateString();
  if (interval === 'weekly') {
    const d    = new Date();
    const jan1 = new Date(d.getFullYear(), 0, 1);
    const week = Math.ceil(((d - jan1) / 86400000 + jan1.getDay() + 1) / 7);
    return `${d.getFullYear()}-W${week}`;
  }
  return 'manual'; // fixed key — never expires automatically
}

function setUnsplashStatus(msg) {
  const el = document.getElementById('unsplash-status');
  if (el) el.textContent = msg;
}

function applyBgUrl(url) {
  document.getElementById('bg').style.backgroundImage = `url(${url})`;
}

// ③ Photographer + Unsplash attribution (required by guidelines)
function setPhotoCredit(name, profileUrl) {
  const el = document.getElementById('photo-credit');
  if (!el || !name) { if (el) el.innerHTML = ''; return; }
  el.innerHTML =
    `photo by <a href="${profileUrl}" target="_blank" rel="noopener noreferrer">${name}</a>` +
    ` · <a href="https://unsplash.com" target="_blank" rel="noopener noreferrer">unsplash</a>`;
}

async function fetchUnsplashPhoto(key, collectionId) {
  const res = await fetch(
    `https://api.unsplash.com/photos/random` +
    `?collections=${collectionId}&orientation=landscape&client_id=${key}`
  );
  if (!res.ok) throw new Error(`api error ${res.status}`);
  const d = await res.json();

  // ① Trigger download as required by Unsplash API guidelines
  if (d.links?.download_location) {
    fetch(`${d.links.download_location}?client_id=${key}`).catch(() => {});
  }

  const loc     = d.location || {};
  const caption = [loc.city, loc.country]
    .filter(Boolean).map(s => s.toLowerCase()).join(' · ');

  return {
    url:         d.urls.regular,          // ② hotlink original URL — no re-hosting
    caption,
    credit:      d.user?.name        || '',
    profileUrl:  d.user?.links?.html  || 'https://unsplash.com',
  };
}

async function loadUnsplashBg(forceRefresh = false) {
  const coll = (localStorage.getItem('es_unsplash_coll') || '').trim();
  if (!coll) return false;

  const cacheKey = getUnsplashCacheKey();          // null = every-tab mode
  const cached   = JSON.parse(localStorage.getItem('es_unsplash_cache') || 'null');

  // Use cache when: not forced, not every-tab mode, and bucket matches
  if (!forceRefresh && cacheKey !== null && cached?.cacheKey === cacheKey && cached.url) {
    applyBgUrl(cached.url);
    setPhotoCredit(cached.credit, cached.profileUrl);
    const manual = localStorage.getItem('es_caption_manual');
    setFooterCaption(manual || cached.caption || '');
    setUnsplashStatus('cached');
    return true;
  }

  setUnsplashStatus('loading…');
  try {
    const photo = await fetchUnsplashPhoto(UNSPLASH_KEY, coll);
    localStorage.setItem('es_unsplash_cache', JSON.stringify({ cacheKey, ...photo }));
    applyBgUrl(photo.url);
    setPhotoCredit(photo.credit, photo.profileUrl);
    const manual = localStorage.getItem('es_caption_manual');
    setFooterCaption(manual || photo.caption || '');
    setUnsplashStatus('loaded');
    return true;
  } catch (err) {
    setUnsplashStatus(`error — ${err.message}`);
    return false;
  }
}

// Startup: Unsplash only
(async () => {
  await loadUnsplashBg();
})();

/* ── Settings ───────────────────────────────────────────────────────────── */
const settingsBtn   = document.getElementById('settings-btn');
const settingsPanel = document.getElementById('settings-panel');
const locationInput = document.getElementById('location-input');

// NOTE: never use `location` as a variable name — it shadows window.location
let timeFmt = localStorage.getItem('es_timefmt') || '24';
let cityLabel = localStorage.getItem('es_location') || 'washington, dc';

// Clear any previously stored local background
localStorage.removeItem('es_bg');
localStorage.removeItem('es_bgname');

// Pre-fill location input
locationInput.value = cityLabel;

// Time format toggles
document.querySelectorAll('.s-toggle').forEach(btn => {
  btn.classList.toggle('active', btn.dataset.fmt === timeFmt);
  btn.addEventListener('click', () => {
    timeFmt = btn.dataset.fmt;
    localStorage.setItem('es_timefmt', timeFmt);
    document.querySelectorAll('.s-toggle').forEach(b =>
      b.classList.toggle('active', b.dataset.fmt === timeFmt)
    );
    tick();
  });
});

// Panel open / close
function openPanel() {
  settingsPanel.classList.add('open');
  settingsBtn.classList.add('open');
}
function closePanel() {
  settingsPanel.classList.remove('open');
  settingsBtn.classList.remove('open');
}

settingsBtn.addEventListener('click', e => {
  e.stopPropagation();
  settingsPanel.classList.contains('open') ? closePanel() : openPanel();
});

document.addEventListener('click', e => {
  if (!settingsPanel.contains(e.target) && !settingsBtn.contains(e.target)) {
    closePanel();
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closePanel();
});

// Manual caption override in settings
const captionInput = document.getElementById('caption-input');
// Pre-fill with any saved manual caption
captionInput.value = localStorage.getItem('es_caption_manual') || '';

captionInput.addEventListener('input', () => {
  const val = captionInput.value.trim();
  localStorage.setItem('es_caption_manual', val); // empty = fall back to unsplash location
  if (val) {
    setFooterCaption(val);
    if (captionStatus) captionStatus.textContent = 'manual';
  } else {
    // cleared — reload from unsplash cache
    const cached = JSON.parse(localStorage.getItem('es_unsplash_cache') || 'null');
    setFooterCaption(cached?.caption || '');
    if (captionStatus) captionStatus.textContent = 'auto';
  }
});

// Unsplash settings
const unsplashCollInput  = document.getElementById('unsplash-coll');
const unsplashRefreshBtn = document.getElementById('unsplash-refresh');

unsplashCollInput.value = localStorage.getItem('es_unsplash_coll') || '';

unsplashCollInput.addEventListener('input', () => {
  localStorage.setItem('es_unsplash_coll', unsplashCollInput.value.trim());
});
unsplashRefreshBtn.addEventListener('click', () => {
  loadUnsplashBg(true); // force fresh fetch
});

// Photo change interval toggles
let unsplashInterval = localStorage.getItem('es_unsplash_interval') || 'daily';
document.querySelectorAll('.s-interval').forEach(btn => {
  btn.classList.toggle('active', btn.dataset.interval === unsplashInterval);
  btn.addEventListener('click', () => {
    unsplashInterval = btn.dataset.interval;
    localStorage.setItem('es_unsplash_interval', unsplashInterval);
    document.querySelectorAll('.s-interval').forEach(b =>
      b.classList.toggle('active', b.dataset.interval === unsplashInterval)
    );
  });
});

// Location label — saves as you type, updates subhead immediately
locationInput.addEventListener('input', () => {
  cityLabel = locationInput.value.trim() || 'washington, dc';
  localStorage.setItem('es_location', cityLabel);
  tick();
});


/* ── Clock + greeting ───────────────────────────────────────────────────── */
const DAYS   = ['sun','mon','tue','wed','thu','fri','sat'];
const MONTHS = ['jan','feb','mar','apr','may','jun',
                'jul','aug','sep','oct','nov','dec'];

function pad(n) { return String(n).padStart(2, '0'); }

// ── Greeting pools ────────────────────────────────────────────────────────
const POOLS = {
  // time-of-day
  deepNight:    ['[go to bed]','[seriously, sleep]','[close the laptop]',
                 '[why are you awake]','[lights out]','[dream something good]',
                 '[another late study session]','[close the tab]',
                 '[what if you larped as a person that slept on time]',
                 '[stop drinking soda]'],
  earlyMorning: ['[can\'t sleep?]','[early bird]','[the sun isn\'t up yet]',
                 '[rise and grind]','[you\'re up early]','[another late study session]'],
  morning:      ['[good morning]','[start working]','[let\'s get it]',
                 '[rise and shine]','[morning]','[coffee first]','[you got this]',
                 '[another day]','[make it count]','[get back to work]'],
  afternoon:    ['[good afternoon]','[keep going]','[halfway there]',
                 '[don\'t slack]','[push through]','[almost there]',
                 '[afternoon]','[stay focused]','[get back to work]',
                 '[stop looking at twitter]','[close the tab]'],
  evening:      ['[good evening]','[wind down]','[almost done]',
                 '[you made it]','[evening]','[sun\'s going down]',
                 '[one more thing]','[wrap it up]','[stop looking at twitter]'],
  lateNight:    ['[go to bed]','[lights out soon]','[rest up]',
                 '[call it a day]','[one last tab]','[you\'re done]',
                 '[tomorrow\'s a thing]','[another late study session]',
                 '[close the tab]','[stop drinking soda]',
                 '[what if you larped as a person that slept on time]'],

  // wildcard — pulled 15 % of the time on any non-holiday hour
  // these are the easter eggs, meta jokes, and random bits
  wildcard: [
    '[close the tab]',
    '[get back to work]',
    '[stop looking at twitter]',
    '[was machst du hier]',           // "what are you doing here" (DE)
    '[ich spreche kein englisch]',    // "I don't speak English" (DE)
    '[i don\'t speak english]',
    '[you said that in english though]',
    '[did you know this was meant to be an ai detector]',
    '[another late study session]',
    '[schmetterling]',                // "butterfly" — just a vibe
  ],

  // holidays (keyed by MM-DD)
  holidays: {
    '01-01': ['[happy new year]','[fresh start]','[new year, new tab]','[365 days]'],
    '02-14': ['[happy valentine\'s day]','[spread love]','[you matter]','[be mine]'],
    '03-17': ['[happy st. patrick\'s day]','[wearing green?]','[luck of the irish]'],
    '04-01': ['[april fools]','[gotcha]','[don\'t trust anyone today]'],
    '07-04': ['[happy fourth]','[happy independence day]','[land of the free]','[light it up]'],
    '10-31': ['[happy halloween]','[trick or treat]','[boo.]','[spooky tab]'],
    '11-01': ['[día de muertos]','[remember them]','[ofrendas y marigolds]'],
    '11-02': ['[día de muertos]','[all souls day]','[remember them]'],
    '12-24': ['[christmas eve]','[almost christmas]','[one more sleep]','[tonight\'s the night]'],
    '12-25': ['[merry christmas]','[ho ho ho]','[happy christmas]','[peace on earth]'],
    '12-31': ['[happy new year\'s eve]','[almost midnight]','[see you next year]','[last tab of the year]'],
  },
};

// 4th Thursday of November = Thanksgiving (US)
function getThanksgiving(year) {
  const nov1     = new Date(year, 10, 1).getDay(); // 0=Sun
  const firstThu = (4 - nov1 + 7) % 7 + 1;        // date of first Thursday
  return firstThu + 21;                             // + 3 weeks
}

// Cache so the greeting doesn't re-randomise every second —
// only changes when the hour (or holiday) actually changes.
const _greetCache = { key: null, text: '' };

function pickGreeting(now) {
  const h    = now.getHours();
  const mmdd = `${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const isTg = now.getMonth() === 10 && now.getDate() === getThanksgiving(now.getFullYear());

  let pool;
  if (isTg) {
    pool = ['[happy thanksgiving]','[grateful]','[gobble gobble]','[eat well]','[family time]'];
  } else if (POOLS.holidays[mmdd]) {
    pool = POOLS.holidays[mmdd];
  } else if (h >= 0  && h < 4)  pool = POOLS.deepNight;
  else if (h >= 4  && h < 7)  pool = POOLS.earlyMorning;
  else if (h >= 7  && h < 12) pool = POOLS.morning;
  else if (h >= 12 && h < 17) pool = POOLS.afternoon;
  else if (h >= 17 && h < 21) pool = POOLS.evening;
  else                         pool = POOLS.lateNight;

  const key = `${mmdd}-${h}${isTg ? '-tg' : ''}`;
  if (_greetCache.key !== key) {
    _greetCache.key = key;
    // 15 % chance to pull a wildcard on non-holiday hours
    const useWild = !isTg && !POOLS.holidays[mmdd] && Math.random() < 0.15;
    const active  = useWild ? POOLS.wildcard : pool;
    _greetCache.text = active[Math.floor(Math.random() * active.length)];
  }
  return _greetCache.text;
}

function formatTime(h, m, s) {
  if (timeFmt === '12') {
    const period = h >= 12 ? 'pm' : 'am';
    const h12    = h % 12 || 12;
    return {
      short: `${h12}:${pad(m)} ${period}`,
      long:  `${h12}:${pad(m)}:${pad(s)} ${period}`,
    };
  }
  return {
    short: `${pad(h)}:${pad(m)}`,
    long:  `${pad(h)}:${pad(m)}:${pad(s)}`,
  };
}

function tick() {
  const tz  = localStorage.getItem('es_timezone');
  const now = new Date();
  let h, m, s, date, month, year;

  if (tz) {
    const pts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hour12: false,
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      day: 'numeric', month: 'numeric', year: 'numeric'
    }).formatToParts(now).reduce((a, p) => ({ ...a, [p.type]: p.value }), {});
    h = parseInt(pts.hour) % 24;
    m = parseInt(pts.minute);
    s = parseInt(pts.second);
    date  = parseInt(pts.day);
    month = parseInt(pts.month) - 1;
    year  = parseInt(pts.year);
  } else {
    h = now.getHours(); m = now.getMinutes(); s = now.getSeconds();
    date = now.getDate(); month = now.getMonth(); year = now.getFullYear();
  }

  const { short, long } = formatTime(h, m, s);
  const city = localStorage.getItem('es_location') || 'washington, dc';

  // Synthetic date-like object so pickGreeting works with tz-adjusted values
  const greetNow = {
    getHours:    () => h,
    getMonth:    () => month,
    getDate:     () => date,
    getFullYear: () => year,
  };

  const mm = String(month + 1).padStart(2, '0');
  const dd = String(date).padStart(2, '0');
  const yy = String(year).slice(2);

  document.getElementById('toptime').textContent  = `${mm}/${dd}/${yy}`;
  document.getElementById('greeting').textContent = pickGreeting(greetNow);
  document.getElementById('subhead').textContent  = `${long} · ${city}`;
}

tick();
setInterval(tick, 1000);


/* ── Weather ────────────────────────────────────────────────────────────── */
const WMO = {
  0:'clear sky', 1:'mostly clear', 2:'partly cloudy', 3:'overcast',
  45:'fog', 48:'freezing fog',
  51:'light drizzle', 53:'drizzle', 55:'heavy drizzle',
  56:'freezing drizzle', 57:'heavy freezing drizzle',
  61:'light rain', 63:'rain', 65:'heavy rain',
  66:'freezing rain', 67:'heavy freezing rain',
  71:'light snow', 73:'snow', 75:'heavy snow', 77:'snow grains',
  80:'light showers', 81:'showers', 82:'heavy showers',
  85:'snow showers', 86:'heavy snow showers',
  95:'thunderstorm', 96:'thunderstorm w/ hail', 99:'severe thunderstorm',
};
const WIND_DIRS = ['N','NE','E','SE','S','SW','W','NW'];
function windDir(deg) { return WIND_DIRS[Math.round(deg / 45) % 8]; }

let weatherData = null;
let tempUnit    = localStorage.getItem('es_unit') || 'f';

function renderWeather() {
  if (!weatherData) return;
  const { tempC, code, windKph, windDeg } = weatherData;
  const cond    = WMO[code] || 'unknown';
  const dir     = windDir(windDeg);
  const tempStr = tempUnit === 'f'
    ? `${((tempC * 9/5) + 32).toFixed(0)}°F`
    : `${tempC.toFixed(0)}°C`;
  const windStr = tempUnit === 'f'
    ? `${(windKph * 0.621371).toFixed(0)} mph ${dir}`
    : `${windKph.toFixed(0)} km/h ${dir}`;
  document.getElementById('weather-text').textContent =
    `${tempStr} · ${cond} · ${windStr}`;
}

function setUnit(u) {
  tempUnit = u;
  localStorage.setItem('es_unit', u);
  document.querySelectorAll('.unit-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.unit === u)
  );
  renderWeather();
}

document.querySelectorAll('.unit-btn').forEach(btn => {
  btn.classList.toggle('active', btn.dataset.unit === tempUnit);
  btn.addEventListener('click', () => setUnit(btn.dataset.unit));
});

if (navigator.geolocation) {
  navigator.geolocation.getCurrentPosition(
    pos => {
      const { latitude: lat, longitude: lon } = pos.coords;
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m`)
        .then(r => r.json())
        .then(({ current: c }) => {
          weatherData = {
            tempC:   c.temperature_2m,
            code:    c.weather_code,
            windKph: c.wind_speed_10m,
            windDeg: c.wind_direction_10m,
          };
          renderWeather();
        })
        .catch(() => {
          document.getElementById('weather-text').textContent = '[weather unavailable]';
        });
    },
    () => { document.getElementById('weather-text').textContent = '[location denied]'; }
  );
} else {
  document.getElementById('weather-text').textContent = '[geolocation unavailable]';
}


/* ── Shortcut links ─────────────────────────────────────────────────────── */
function loadLinks() {
  try { return JSON.parse(localStorage.getItem('es_links') || '[]'); }
  catch { return []; }
}
function saveLinks(links) { localStorage.setItem('es_links', JSON.stringify(links)); }

function renderLinks() {
  const row   = document.getElementById('links-row');
  const links = loadLinks();
  row.innerHTML = '';
  links.forEach((link, i) => {
    const pill = document.createElement('div');
    pill.className = 'link-pill';
    const a = document.createElement('a');
    a.href = link.url; a.textContent = link.label;
    a.target = '_blank'; a.rel = 'noopener noreferrer';
    const del = document.createElement('button');
    del.className = 'del-btn'; del.textContent = '×';
    del.addEventListener('click', e => {
      e.preventDefault();
      const all = loadLinks(); all.splice(i, 1);
      saveLinks(all); renderLinks();
    });
    pill.appendChild(a); pill.appendChild(del);
    row.appendChild(pill);
  });
}
renderLinks();

const addBtn    = document.getElementById('add-btn');
const linkForm  = document.getElementById('link-form');
const cancelBtn = document.getElementById('cancel-btn');
const labelIn   = document.getElementById('link-label');
const urlIn     = document.getElementById('link-url');

function openForm()  { linkForm.classList.add('visible'); addBtn.style.display = 'none'; labelIn.focus(); }
function closeForm() { linkForm.classList.remove('visible'); addBtn.style.display = ''; linkForm.reset(); }

addBtn.addEventListener('click', openForm);
cancelBtn.addEventListener('click', closeForm);

linkForm.addEventListener('submit', e => {
  e.preventDefault();
  const label = labelIn.value.trim();
  let   url   = urlIn.value.trim();
  if (!label || !url) return;
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  const links = loadLinks();
  links.push({ label, url });
  saveLinks(links); renderLinks(); closeForm();
});


/* ── Weather click → Google search ──────────────────────────────────────── */
document.getElementById('weather-block').addEventListener('click', () => {
  const city = localStorage.getItem('es_location') || 'washington, dc';
  window.open(`https://www.google.com/search?q=weather+${encodeURIComponent(city)}`, '_blank');
});


/* ── Onboarding ─────────────────────────────────────────────────────────── */
(function initOnboarding() {
  const overlay = document.getElementById('onboarding');
  if (localStorage.getItem('es_onboarded')) {
    overlay.classList.add('hidden');
    return;
  }

  // Populate timezone dropdown, pre-select detected zone
  const tzSelect  = document.getElementById('ob-tz');
  const detected  = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones     = typeof Intl.supportedValuesOf === 'function'
    ? Intl.supportedValuesOf('timeZone')
    : ['America/New_York','America/Chicago','America/Denver','America/Los_Angeles',
       'America/Anchorage','Pacific/Honolulu','Europe/London','Europe/Paris',
       'Europe/Berlin','Europe/Moscow','Asia/Tokyo','Asia/Shanghai',
       'Asia/Kolkata','Asia/Dubai','Australia/Sydney','Pacific/Auckland'];

  zones.forEach(tz => {
    const opt = document.createElement('option');
    opt.value = tz;
    opt.textContent = tz.replace(/_/g, ' ');
    if (tz === detected) opt.selected = true;
    tzSelect.appendChild(opt);
  });

  // Pre-fill any already-saved values
  document.getElementById('ob-coll').value = localStorage.getItem('es_unsplash_coll') || '';
  document.getElementById('ob-loc').value  = localStorage.getItem('es_location')      || '';

  function dismiss() {
    overlay.classList.add('hidden');
    localStorage.setItem('es_onboarded', '1');
  }

  document.getElementById('ob-done').addEventListener('click', () => {
    const coll = document.getElementById('ob-coll').value.trim();
    const loc  = document.getElementById('ob-loc').value.trim();
    const tz   = tzSelect.value;

    if (coll) {
      localStorage.setItem('es_unsplash_coll', coll);
      const collInput = document.getElementById('unsplash-coll');
      if (collInput) collInput.value = coll;
    }
    if (loc) {
      localStorage.setItem('es_location', loc);
      const locInput = document.getElementById('location-input');
      if (locInput) locInput.value = loc;
    }
    if (tz) localStorage.setItem('es_timezone', tz);

    dismiss();
    if (coll) loadUnsplashBg(true);
    tick();
  });

  document.getElementById('ob-skip').addEventListener('click', dismiss);
})();
