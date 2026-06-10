// ── DOM refs ──────────────────────────────────────────────────────────────────
const btn             = document.getElementById('scan-btn');
const statusEl        = document.getElementById('status');
const combinedWrap    = document.getElementById('combined-wrap');
const combinedScoreEl = document.getElementById('combined-score');
const combinedVerdict = document.getElementById('combined-verdict');
const unicodeCard     = document.getElementById('unicode-card');
const ucBadge         = document.getElementById('uc-badge');
const ucBody          = document.getElementById('uc-body');
const geminiCard      = document.getElementById('gemini-card');
const gmBadge         = document.getElementById('gm-badge');
const gmBody          = document.getElementById('gm-body');

// ── Gemini Nano — runs directly in popup (document context has window.ai) ─────

let _geminiSession = null;

async function geminiAvailability() {
  if (!('ai' in window))                    return { ok: false, reason: 'window.ai not found' };
  if (!('languageModel' in window.ai))      return { ok: false, reason: 'window.ai.languageModel not found' };
  const caps = await window.ai.languageModel.capabilities();
  if (caps.available === 'no')              return { ok: false, reason: 'Model unavailable on this device' };
  if (caps.available === 'after-download')  return { ok: true,  status: 'after-download' };
  return { ok: true, status: 'readily' };
}

async function ensureGeminiSession() {
  if (_geminiSession) return _geminiSession;
  _geminiSession = await window.ai.languageModel.create({
    systemPrompt:
      'You are an expert AI-generated text detector. ' +
      'Respond only with valid JSON — no prose, no markdown.',
  });
  return _geminiSession;
}

async function runGeminiScan(text) {
  const MAX_CHARS = 3500;
  const sample = text.length > MAX_CHARS ? text.slice(0, MAX_CHARS) : text;
  if (sample.trim().length < 80) throw new Error('TEXT_TOO_SHORT');

  const session = await ensureGeminiSession();

  const prompt = `Analyze whether this text was written by an AI language model.

Patterns to detect:
- Formulaic transitions: "Furthermore", "Moreover", "It is worth noting", "In conclusion"
- Uniform sentence rhythm and length
- Excessive hedging: "It is important to note", "It is worth mentioning"
- Generic content with no personal voice, anecdotes, or lived detail
- Unnaturally thorough coverage of all angles
- Absence of contractions, colloquialisms, or natural imperfections
- Templated structure: intro → supporting points → conclusion

Respond ONLY with this JSON (no other text):
{"score":<0-100>,"confidence":"<low|medium|high>","indicators":["<phrase>","..."]}

0 = definitely human written, 100 = definitely AI written. Up to 4 indicators.

TEXT:
${sample}`;

  let raw;
  try {
    raw = await session.prompt(prompt);
  } catch (err) {
    _geminiSession = null;
    throw new Error('GEMINI_ERROR: ' + err.message);
  }

  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) { _geminiSession = null; throw new Error('BAD_RESPONSE: ' + raw.slice(0, 100)); }

  let parsed;
  try { parsed = JSON.parse(match[0]); }
  catch { throw new Error('JSON_PARSE_ERROR'); }

  if (typeof parsed.score !== 'number') throw new Error('MISSING_SCORE');

  parsed.score      = Math.max(0, Math.min(100, Math.round(parsed.score)));
  parsed.indicators = Array.isArray(parsed.indicators) ? parsed.indicators.slice(0, 4).map(String) : [];
  parsed.confidence = ['low','medium','high'].includes(parsed.confidence) ? parsed.confidence : 'medium';
  return parsed;
}

// ── Score helpers ─────────────────────────────────────────────────────────────

function scoreClass(n) {
  if (n < 30) return 'low';
  if (n < 65) return 'medium';
  return 'high';
}

function verdictText(n) {
  if (n === 0) return 'No AI signals detected.';
  if (n < 30)  return 'Low suspicion — likely human-written.';
  if (n < 65)  return 'Moderate suspicion — may contain AI text.';
  return 'High suspicion — strong AI signals detected.';
}

function combinedFrom(u, g) {
  if (u !== null && g !== null) return Math.round(u * 0.3 + g * 0.7);
  return g ?? u ?? 0;
}

function setBadge(el, score) {
  el.textContent = score + '/100';
  el.className   = 'mc-badge ' + scoreClass(score);
}

function updateCombined(uScore, gScore) {
  const c = combinedFrom(uScore, gScore);
  combinedScoreEl.className = 'combined-score ' + scoreClass(c);
  combinedScoreEl.innerHTML = `${c}<span class="suffix">/100</span>`;
  combinedVerdict.textContent = verdictText(c);
  combinedWrap.style.display = 'flex';
}

// ── Render helpers ────────────────────────────────────────────────────────────

function renderUnicode(result) {
  const score  = result.suspicionScore ?? 0;
  setBadge(ucBadge, score);

  const unique = [...new Map((result.detected || []).map(d => [d.code, d])).values()];
  let html = `
    <div class="mc-row"><span>Fingerprint hits</span><span class="val">${result.count ?? 0}</span></div>
    <div class="mc-row"><span>Whitespace clusters</span><span class="val">${result.clusterCount ?? 0}</span></div>
    <div class="mc-row"><span>Text scanned</span><span class="val">${result.textLength ? result.textLength.toLocaleString() + ' chars' : '—'}</span></div>
  `;
  if (unique.length > 0) {
    html += '<div class="chars-wrap">' +
      unique.map(d => `<span class="char-tag" title="${d.name}">${d.code}</span>`).join('') +
      '</div>';
  }
  ucBody.innerHTML      = html;
  unicodeCard.style.display = 'block';
}

function renderGeminiLoading() {
  gmBody.innerHTML      = '<span class="spinner"></span> Analysing with Gemini Nano…';
  gmBadge.textContent   = '…';
  gmBadge.className     = 'mc-badge';
  geminiCard.style.display = 'block';
}

function renderGeminiUnavailable(reason) {
  const hints = {
    'window.ai not found':
      'Enable <strong>chrome://flags/#prompt-api-for-gemini-nano</strong> then restart Chrome.',
    'window.ai.languageModel not found':
      'Enable <strong>chrome://flags/#prompt-api-for-gemini-nano</strong> then restart Chrome.',
    'Model unavailable on this device':
      'Go to <strong>chrome://components</strong> → find <em>Optimization Guide On Device Model</em> → Check for update.',
  };
  const hint = hints[reason] || reason;
  gmBody.innerHTML    = `<span class="gemini-unavail">Gemini Nano unavailable.<br><small>${hint}</small></span>`;
  gmBadge.textContent = 'N/A';
  gmBadge.className   = 'mc-badge';
  geminiCard.style.display = 'block';
  return null;
}

function renderGeminiResult(result) {
  setBadge(gmBadge, result.score);
  let html = `<div class="mc-row"><span>Confidence</span><span class="val">${result.confidence}</span></div>`;
  if (result.indicators && result.indicators.length > 0) {
    html += '<ul class="indicator-list">' +
      result.indicators.map(i => `<li>${i}</li>`).join('') +
      '</ul>';
  }
  gmBody.innerHTML = html;
  return result.score;
}

// ── Main scan orchestration ───────────────────────────────────────────────────

async function runScan() {
  btn.disabled = false;
  statusEl.textContent          = 'Scanning…';
  combinedWrap.style.display    = 'none';
  unicodeCard.style.display     = 'none';
  geminiCard.style.display      = 'none';

  let unicodeScore = null;
  let geminiScore  = null;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['scanner.js', 'content.js'],
    }).catch(() => {});

    // ① Unicode scan — fast, runs in content script
    const unicodeResult = await chrome.tabs.sendMessage(tab.id, { type: 'SCAN_PAGE' });
    unicodeScore = unicodeResult.suspicionScore;
    renderUnicode(unicodeResult);
    updateCombined(unicodeScore, null);
    statusEl.textContent = `Scanned: ${unicodeResult.title || unicodeResult.url || 'this page'}`;

    // ② Gemini Nano — runs here in popup (window.ai available in document context)
    renderGeminiLoading();
    const avail = await geminiAvailability();

    if (!avail.ok) {
      geminiScore = renderGeminiUnavailable(avail.reason);
    } else {
      if (avail.status === 'after-download') {
        gmBody.innerHTML = '<span class="spinner"></span> Downloading Gemini Nano model…';
      }
      try {
        const gResult = await runGeminiScan(unicodeResult.rawText || '');
        geminiScore = renderGeminiResult(gResult);
        chrome.storage.session.set({ lastScan: { ...unicodeResult, gemini: gResult } });
      } catch (err) {
        console.error('[Electric Sheep] Gemini error:', err);
        geminiScore = renderGeminiUnavailable(err.message);
        chrome.storage.session.set({ lastScan: unicodeResult });
      }
    }

    updateCombined(unicodeScore, geminiScore);

  } catch (err) {
    statusEl.textContent = 'Could not scan this page. Try refreshing it.';
    console.error('[Electric Sheep]', err);
  } finally {
    btn.disabled = false;
  }
}

// ── Restore cached result on popup open ──────────────────────────────────────

chrome.storage.session.get('lastScan', ({ lastScan }) => {
  if (!lastScan) return;
  renderUnicode(lastScan);
  let gScore = null;
  if (lastScan.gemini) gScore = renderGeminiResult(lastScan.gemini);
  updateCombined(lastScan.suspicionScore, gScore);
  statusEl.textContent = `Last scan: ${lastScan.title || lastScan.url || 'previous page'}`;
});

btn.addEventListener('click', runScan);
