// Ordered list of selectors tried in sequence; first match wins.
// Reddit post body takes priority, then common article/blog selectors.
const SELECTORS = [
  // Reddit
  '[data-testid="post-container"] [data-click-id="text"]',
  '.Post [data-adclicklocation="text_body"]',
  'shreddit-post [id^="post-rtjson"]',
  '.usertext-body .md',

  // Standard article / blog
  'article',
  '[role="main"] article',
  '.article-body',
  '.article__body',
  '.post-content',
  '.entry-content',
  '.content-body',
  '.story-body',
  '.story__body',
  '.body-copy',
  'main p',
  '[itemprop="articleBody"]',
];

function extractText() {
  for (const sel of SELECTORS) {
    const el = document.querySelector(sel);
    if (el) {
      const text = el.innerText || el.textContent || '';
      if (text.trim().length > 40) return text;
    }
  }
  // Fallback: collect all <p> tags in <main> or <body>
  const container = document.querySelector('main') || document.body;
  const paragraphs = Array.from(container.querySelectorAll('p'));
  return paragraphs.map(p => p.textContent).join('\n');
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== 'SCAN_PAGE') return;

  const text = extractText();
  const result = scanText(text);   // defined in scanner.js, injected first
  result.url = location.href;
  result.title = document.title;
  result.rawText = text.slice(0, 6000); // cap size for IPC; background truncates further

  // Cache unicode result for this tab
  chrome.storage.session.set({ lastScan: result });

  sendResponse(result);
  return true;
});
