// The Boats tab's side sketches: clean line art in the book's ink (the strokes take currentColor), one per hull, small, drawn in the
// style of the approved boat sheets. Slot classes (hull, stripe, canvas) take their fills from the book's CSS.
// `ph` sketches are placeholders (dashed) until their sheets are approved. A sketch is one SVG string: bow to the right, water at y 40.
const svg = (cls, body) => `<svg class="bs ${cls}" viewBox="0 0 160 64" aria-hidden="true" focusable="false"><path class="wl" d="M2 42H158"/>${body}</svg>`;
export const SKETCHES = Object.freeze({
  runabout: svg('', '<path class="hull" d="M16 33L136 27Q146 26 152 24L138 44Q80 48 26 44L16 39Z"/><path class="stripe" d="M22 36L142 30"/><path class="cv" d="M52 7H100V10H52Z"/><path d="M57 10V28M95 10V28M104 28L112 18H120L124 27"/><path class="hull" d="M12 21H26V36H12Z"/><path d="M19 36V47M13 47H25M16 21V16"/>'),
  cruiser: svg('', '<path class="hull" d="M10 33L140 26Q148 25 154 22L140 44Q80 48 20 44L10 39Z"/><path class="stripe" d="M16 36L144 29"/><path class="cv" d="M46 6H110V10H46Z"/><path class="hull" d="M58 27V12H104L110 27Z"/><path d="M64 15H98L102 24H64ZM30 27L22 5M38 27V4M22 5L44 22M5 36H12M6 30H11V36"/>'),
  sailboat: svg('', '<path class="hull" d="M20 35L140 32Q146 32 150 30L136 42Q80 46 28 42Z"/><path class="stripe" d="M26 37L142 33"/><path d="M78 42L84 57H93L97 42"/><path d="M72 2V33M72 2L148 31M72 33H40"/><path class="cv" d="M70 5V32H36Z"/><path class="cv" d="M75 9L140 30H75Z"/>'),
  kayak: svg('', '<path class="hull" d="M8 36Q40 29 82 30Q124 29 152 36Q124 42 82 42Q40 42 8 36Z"/><path class="stripe" d="M14 36H146"/><path d="M62 30Q82 24 102 30M48 12L112 48"/><path class="cv" d="M44 10Q52 8 54 14Q48 17 44 10ZM106 46Q112 44 116 50Q110 53 106 46Z"/>'),
  pontoon: svg('ph', '<path d="M24 14H136V24M20 24H140M22 24V14M60 24V14M100 24V14"/><path class="hull" d="M14 34Q14 28 28 28H132Q148 28 148 34Q148 42 132 42H28Q14 42 14 34Z"/><path d="M40 24V10H84"/>'),
  paddlewheel: svg('ph', '<path class="hull" d="M10 38H150L142 46H20Z"/><path d="M26 38V28H130V38M36 28V18H116V28M52 18V10H100V18M60 10V2M92 10V2"/><circle cx="16" cy="32" r="13"/><path d="M16 19V45M3 32H29"/>'),
  sup: svg('', '<path class="hull" d="M8 40Q10 37 26 37H130Q148 37 154 39Q148 42 130 42H26Q10 42 8 40Z"/><path class="stripe" d="M20 39.5H140"/><path d="M78 37V19M78 19L72 9M78 19L84 11M84 11L98 4M98 4L104 8M66 24H90"/><circle class="cv" cx="74" cy="6" r="4"/>'),
  jetski: svg('ph', '<path class="hull" d="M30 36Q66 26 112 28L128 22L130 30Q110 42 66 41Q40 41 30 36Z"/><path d="M96 28L102 14H108M70 31H88"/>'),
});
