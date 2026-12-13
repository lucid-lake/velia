// The layout of the drawn gust band, shared by the glider's gust field (sim/glider/gustField.js visible, which fills it) and the
// water and the terrain that draw it (render/gustDraw.js). It lives outside sim/glider/ so the boot path (the water and the
// terrain shaders) never imports the glider's code: that is fetched only on the glider's first pick.
//   PER         waves per wavenumber shell (two orthogonal triads)
//   VIS_FIRST   the first shell drawn (1.5 km)
//   VIS_SHELLS  the shells drawn (VIS_FIRST.. , down to 31 m)
//   VIS_WAVES   the waves drawn
//   VIS_ROWS    the band's rows of four floats: the waves (kx, ky, kz, phase), then their weights, two rows a shell
export const PER = 6;
export const VIS_FIRST = 5, VIS_SHELLS = 15, VIS_WAVES = VIS_SHELLS * PER, VIS_ROWS = VIS_WAVES + 2 * VIS_SHELLS;
