// The graphics quality choices, one table for every surface that offers them: v2's Setup cards (homePages.js) and the in-game
// stats panel (v2/ui/perfHud.js). Auto · High · Battery; Battery pins the lightest tier (Low). Auto reads the device.
//   QUALITY_CARDS     [[key, label]] in order; the key is the settings store's 'quality' value
//   QICON             each key's icon: a 24-unit drawing, stroked in currentColor
//   qualityCard(v)    the stored value → the card that shows it (a Balanced pin shows on Battery)
export const QUALITY_CARDS = Object.freeze([['auto', 'Auto'], ['high', 'High'], ['low', 'Battery']]);
export const QICON = Object.freeze({
  auto: '<path d="M4.5 16a7.5 7.5 0 1 1 15 0"/><path d="M12 16l3.6-4.4"/><path d="M7 16h.01M17 16h.01M12 8.5v.01"/>',
  high: '<path d="M3 18l6-9 4 5.5 2.5-3L21 18Z"/><circle cx="17" cy="6.5" r="1.8"/>',
  low: '<rect x="3.5" y="8" width="15" height="8.5" rx="1.6"/><path d="M20.5 11v2.5"/><path d="M6.5 11v2.6"/>',
});
export const qualityCard = (v) => (v === 'balanced' ? 'low' : v);
