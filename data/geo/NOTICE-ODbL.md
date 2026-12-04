# OpenStreetMap data (ODbL)

`data/geo/tahoe-towns.json` is a derivative database of OpenStreetMap (buildings, ski runs, roads, land use, marinas, piers and place nodes round Lake Tahoe, fetched 2026-10-29 through the Overpass API; footprints reduced to oriented boxes, lines simplified, names dropped). `data/geo/tahoe-seamarks.json` is another (2026-12-03: OpenSeaMap seamarks, rock and wreck nodes round the lake from the Overpass API, names dropped), read by `tools/v2-chart-sailor-bake.mjs`. `data/geo/lakeside-types.json` is another (2026-12-02: the centres of the motel, hotel and condo buildings near Lakeside Marina, from the Overpass API and Nominatim, names and ids dropped), read by the buildings' pack. The files built from them keep the same terms:

- `v2/assets/night/lights.bin` (the town lights)
- `v2/assets/towns/` (`shore.vsh.gz`, `shore-phone.vsh.gz`, `mask.vtm.gz`, `mask-phone.vtm.gz`, `piers.json`, `landmarks.json`, `buildings-lake.vbd.gz`, `buildings-south.vbd.gz`, `buildings-north.vbd.gz`, `buildings-tahoecity.vbd.gz`)
- `v2/assets/night/lights-south.bin` (the south shore's facade and dock lights)
- `v2/assets/chart/sailor.bin` (the chart's marks and hazards, with the bed's contours and soundings and TRPA's buoy positions in the same file)
- `v2/ui/chart/services.js` (the chart's Services layer: 20 marinas, ramps and the Coast Guard station, their positions from OpenStreetMap features read 2026-12-04 through the Overpass API, each row naming its feature; what each offers is from public facility lists)

Map data © OpenStreetMap contributors, available under the Open Database License 1.0: https://opendatacommons.org/licenses/odbl/1-0/ (copyright and licence: https://www.openstreetmap.org/copyright).

These files are licensed under the ODbL 1.0, not under this repository's MIT licence. If you publicly use an adapted version of them, you must offer that adapted database under the ODbL too. The game credits "Map data © OpenStreetMap contributors" on its Credits page.
