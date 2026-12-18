// Lake Tahoe Airport's runway 18/36 (world m: its two thresholds, OpenStreetMap's line; 8,541 ft × 150 ft, the FAA's airport data),
// read by the towns' format, the forest's clearings and the airfield (sim/airfieldGround.js, sim/glider/airfield.js). Its paint in the ground's shader
// (towns/wgsl.js townsPaint): the threshold's piano keys (12 stripes 5.75 ft wide, 150 ft long, 20 ft in), the aiming point's two
// bars (150 ft by 30 ft, 1,020 ft in), the centre line's dashes (120 ft, 80 ft gaps, 3 ft wide) and the side stripes (3 ft) in
// weathered white
export const RUNWAY = Object.freeze({ a: Object.freeze([8829, 7953]), b: Object.freeze([9408, 5416]), w: 45.7, paint: 0xcfcdc4,
  keys: Object.freeze({ n: 12, w: 1.75, len: 45.7, in: 6.1 }), aim: Object.freeze({ in: 310.9, len: 45.7, w: 9.1, off: 11 }),
  dash: Object.freeze({ len: 36.6, gap: 24.4, w: 0.9 }), side: 0.9 });
