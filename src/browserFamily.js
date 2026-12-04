// A coarse browser family and the page, for the play counts only (src/metrics.js is the one importer; a test holds that).
// It answers one question: are bursts of load failures people or crawlers, and which browsers?
// This is reporting, not behaviour: no game code may branch on it (the repo rule: no user-agent sniffing for behaviour;
// device-dependent behaviour is a policy in src/core/features.js). No version, no full UA string, no OS version leaves the page.
export const BROWSERS = ['chrome', 'edge', 'safari', 'firefox', 'samsung', 'other', 'bot'];
export const PAGES = ['v2', 'classic'];
const BOT = /bot|crawl|spider|preview|facebookexternalhit|Slackbot|Discordbot|Twitterbot|WhatsApp|HeadlessChrome/i;

// nav: a navigator (or the loose facts of one): userAgentData.brands first, else a coarse match on userAgent
export function browserFamily(nav = {}) {
  try {
    const ua = String(nav?.userAgent ?? '');
    if (BOT.test(ua)) return 'bot';
    const brands = nav?.userAgentData?.brands;
    if (Array.isArray(brands) && brands.length) {
      const names = brands.map((b) => String(b?.brand ?? '').toLowerCase());
      if (names.some((n) => /headless/.test(n))) return 'bot';
      if (names.some((n) => /edge/.test(n))) return 'edge';
      if (names.some((n) => /samsung/.test(n))) return 'samsung';
      if (names.some((n) => /google chrome|^chromium$/.test(n))) return 'chrome';
      if (names.some((n) => /firefox/.test(n))) return 'firefox';
    }
    if (/SamsungBrowser/i.test(ua)) return 'samsung';
    if (/\b(Edg|EdgA|EdgiOS|Edge)\//.test(ua)) return 'edge';
    if (/\b(Firefox|FxiOS)\//.test(ua)) return 'firefox';
    if (/\b(Chrome|CriOS|Chromium)\//.test(ua)) return 'chrome';
    if (/\bSafari\//.test(ua) && /\bVersion\//.test(ua)) return 'safari';
    if (/\b(iPhone|iPad|iPod)\b/.test(ua) && /AppleWebKit/.test(ua)) return 'safari';   // an iOS web view / home-screen page
    return 'other';
  } catch { return 'other'; }
}
// the page that sent the event: the classic build lives under /classic/, everything else is v2
export const pageOf = (pathname = '') => (/^\/classic(\/|$)/.test(String(pathname)) ? 'classic' : 'v2');
