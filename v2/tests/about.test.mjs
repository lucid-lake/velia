// Help › About on v2 (2026-11-18: "Contact, Support and About should be consolidated into one page"). Behaviour of the pure
// parts: the page's hooks (the address, copy, Send feedback, the Ko-fi link), and the phone's Controls rows.
// The page itself: v2/tests/pages/about.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aboutHtml, ABOUT } from '../ui/aboutPage.js';
import { FLAT_ROWS } from '../ui/keyMap.js';

const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('About: Velia, Get in touch, Support Velia, Privacy and the version, with the old pages\' hooks; two panels (tabs on a phone)', () => {
  const h = aboutHtml({ versionLine: 'Version 0.7 · dev', playtest: true });
  const t = text(h.replace(/<span class="ab-nw">([^<]*)<\/span>/g, '$1'));   // the lead keeps "no sign-up" on one line
  for (const s of [ABOUT.lead, ABOUT.by, 'lucidlakelabs.com', 'Get in touch', 'contact@lucidlakelabs.com', 'Send feedback', 'Support Velia', 'Buy the skipper a coffee', 'Privacy', 'No cookies, no personal data.', 'Version 0.7', 'What’s new']) assert.ok(t.includes(s), s);
  assert.match(h, /<span class="mail">contact@lucidlakelabs\.com<\/span><button class="pbtn" type="button" data-act="copy">/, 'the address and copy (home.js copy())');
  assert.match(h, /href="mailto:contact@lucidlakelabs\.com"/);
  assert.match(h, /data-go="feedback"/);
  assert.match(h, /<a class="pbtn kl" href="https:\/\/ko-fi\.com\/lucidlake" target="_blank" rel="noopener" data-support="about">/, 'the Ko-fi link, counted as about');
  assert.match(h, /data-act="export-session"/, 'the playtest export when asked');
  assert.doesNotMatch(aboutHtml({}), /export-session/);
  assert.match(h, /data-go="news"/, 'What\'s new from the version line');
  assert.match(h, /role="tab"[^>]*data-tab="velia"/); assert.match(h, /data-tab="touch"/);
  assert.match(h, /data-tp="velia"[^>]*>[\s\S]*Privacy[\s\S]*stamp-b[\s\S]*data-tp="touch"[^>]*hidden>[\s\S]*Get in touch[\s\S]*Support Velia/, 'Velia, Privacy and the version in one panel; contact and support in the other');
});


test('the phone\'s Controls rows name its flat controls, never the cockpit\'s wheel, winch or lever', () => {
  const t = FLAT_ROWS.map(([a, b]) => `${a} ${b}`).join(' | ');
  assert.doesNotMatch(t, /wheel|winch|lever|helm strip/i);
  for (const s of ['left ring', 'right ring', 'bottom-left corner', 'bottom-right corner', '⋯', 'Cruise ⇄', 'Menu', 'chart']) assert.ok(t.includes(s), s);
});
