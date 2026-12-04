// The four wind buoys of the NASA/JPL - UC Davis Lake Tahoe observatory, the only wind stations of the chart's Wind layer (the chart's
// arrows stand at these spots and read this game's wind there; no data from the buoys is used). Positions are each buoy's current mooring
// from the observatory's measurements page (https://laketahoe.jpl.nasa.gov/measurements, "to present" columns of its position table,
// read 2026-12-03): TB1 from 2015-07-27, TB2 from 2002-11-02, TB3 from 2002-10-31, TB4 from 2019-10-14. The same page lists the earlier
// moorings (TB1 39.1530 N 120.0003 W, TB2 39.1382 N, TB3 39.1383 N 120.0820 W: the two southern buoys moved south in 2002), which are not used.
import { lonLatToWorld } from '../../../src/sim/geo.js';

export const WIND_STATIONS = Object.freeze([
  { id: 'TB1', name: 'Buoy TB1', lat: 39.1553311, lon: -120.004269 },
  { id: 'TB2', name: 'Buoy TB2', lat: 39.108767, lon: -120.006167 },
  { id: 'TB3', name: 'Buoy TB3', lat: 39.111983, lon: -120.070617 },
  { id: 'TB4', name: 'Buoy TB4', lat: 39.155481, lon: -120.07074 },
].map((s) => { const [x, z] = lonLatToWorld(s.lon, s.lat); return Object.freeze({ ...s, x, z }); }));
