# OpenStreetMap data (ODbL)

`data/geo/tahoe-towns.json` is a derivative database of OpenStreetMap (buildings, ski runs, roads, land use, marinas, piers and place nodes round Lake Tahoe, fetched 2026-10-29 through the Overpass API; footprints reduced to oriented boxes, lines simplified, names dropped). `data/geo/lakeside-types.json` is another (2026-12-02: the centres of the motel, hotel and condo buildings near Lakeside Marina, from the Overpass API and Nominatim, names and ids dropped), read by the buildings' pack. `data/geo/tahoe-city-moorings.json` is a third (2026-12-02: the mooring buoys off Tahoe City, `seamark:type=mooring`, positions only, ids dropped). The files built from them keep the same terms:

- `v2/assets/night/lights.bin` (the town lights)
- `v2/assets/towns/` (`shore.vsh.gz`, `shore-phone.vsh.gz`, `mask.vtm.gz`, `mask-phone.vtm.gz`, `piers.json`, `landmarks.json`, `buildings-lake.vbd.gz`, `buildings-south.vbd.gz`, `buildings-north.vbd.gz`, `buildings-tahoecity.vbd.gz`)
- `v2/assets/night/lights-south.bin` (the south shore's facade and dock lights)

Map data © OpenStreetMap contributors, available under the Open Database License 1.0: https://opendatacommons.org/licenses/odbl/1-0/ (copyright and licence: https://www.openstreetmap.org/copyright).

These files are licensed under the ODbL 1.0, not under this repository's MIT licence. If you publicly use an adapted version of them, you must offer that adapted database under the ODbL too. The game credits "Map data © OpenStreetMap contributors" on its Credits page.
