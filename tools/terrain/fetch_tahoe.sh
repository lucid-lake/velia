#!/usr/bin/env bash
# Fetch the public-domain raw inputs for tools/terrain/build_tahoe.py into .cache/terrain/raw/ (git-ignored).
# USGS 3DEP Bare Earth DEM (dynamic service, the best source per pixel: 1 m lidar round the lake, 1/3" elsewhere),
# exported in UTM 10N (EPSG:26910, NAD83) metres, float32 GeoTIFF. Free, no key. Idempotent: skips files present.
#   bash tools/terrain/fetch_tahoe.sh [repo root]     (Python: .venv, see tools/terrain/README.md)
#   TAHOE_SETS=south bash tools/terrain/fetch_tahoe.sh    only the named sets (lake-wide: bay basin lake ring bathy nlcd
#                                                          island; the regions: south rubicon tahoecity incline sandharbor zephyr); default: the lake-wide ones
set -euo pipefail
ROOT="${1:-$(cd "$(dirname "$0")/../.." && pwd)}"
SETS=" ${TAHOE_SETS:-bay basin lake ring bathy nlcd island} "
want() { [[ "$SETS" == *" ${1} "* ]]; }
RAW="$ROOT/.cache/terrain/raw"; mkdir -p "$RAW"
SVC="https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"
dem() {   # name E0 N0 E1 N1 pixel_m: tiles of at most 2000 px a side (bigger exports fail), mosaicked by the build
  local name="$1" e0="$2" n0="$3" e1="$4" n1="$5" px="$6" T=2000
  local step=$(( T * px )) e n out w h
  for (( n = n0; n < n1; n += step )); do for (( e = e0; e < e1; e += step )); do
    local ee=$(( e + step < e1 ? e + step : e1 )) nn=$(( n + step < n1 ? n + step : n1 ))
    w=$(( (ee - e) / px )); h=$(( (nn - n) / px )); out="$RAW/${name}_${e}_${n}.tif"
    [ -s "$out" ] && continue
    echo "fetch $(basename "$out") ${w}x${h} @ ${px} m"
    curl -sf --retry 4 --retry-delay 5 -m 600 -o "$out.part" "$SVC?bbox=$e,$n,$ee,$nn&bboxSR=26910&imageSR=26910&size=$w,$h&format=tiff&pixelType=F32&noData=-9999&interpolation=RSP_BilinearInterpolation&f=image" \
      || { echo "FAILED $out"; rm -f "$out.part"; return 1; }
    mv "$out.part" "$out"
  done; done
}
# Fannette Island at E 751300, N 4315694 (UTM 10N).
want bay   && dem dem1m_bay   748200 4313600 754800 4317600 1      # Emerald Bay and its walls, 1 m (lidar)
want basin && dem dem10m_basin 739000 4303000 763000 4327000 10    # 24 km round the bay
want lake  && dem dem30m_lake 734000 4300000 782000 4362000 30     # the whole lake and its rim
want ring  && dem dem100m_ring 701000 4265000 801000 4365000 100   # the far Sierra ring, ±50 km
# The south region (build_tahoe.py --region south): South Lake Tahoe, world x 6,992 to 14,512, z -1,504 to 3,008, 1 m
# lidar with a 200 m margin; it also reads the lake-wide bathy and nlcd sets, and the 30 m lake DEM for its edges
want south && dem dem1m_south 758000 4312800 766000 4317800 1
# The Rubicon region (build_tahoe.py --region rubicon): Rubicon Point and D.L. Bliss on the west shore, world x -900 to 1,700,
# z -6,300 to -3,700, 1 m lidar with a 200 m margin (the same lake-wide bathy and nlcd sets)
want rubicon && dem dem1m_rubicon 749900 4319100 753100 4322300 1
# The north shore's two regions (build_tahoe.py --region tahoecity / incline), 1 m lidar with a 200 m margin, by the same rules:
# Tahoe City on the north-west shore (world x -4,600 to -1,400, z -25,000 to -22,400) and Incline Village on the north-east
# (world x 11,000 to 14,600, z -33,000 to -30,400)
want tahoecity && dem dem1m_tahoecity 745600 4337700 749400 4340900 1
want incline && dem dem1m_incline 761000 4346200 765100 4349400 1
# Sand Harbor on the east shore (build_tahoe.py --region sandharbor): world x 13,000 to 15,600, z -28,400 to -25,800, 1 m lidar
# with a 200 m margin, by the same rules
want sandharbor && dem dem1m_sandharbor 763100 4341600 766300 4344800 1
# Zephyr Cove on the east shore (build_tahoe.py --region zephyr: world x 11,000 to 16,600, z -8,400 to -4,400: the cove and the forested
# ridge behind it), the same rules
want zephyr && dem dem1m_zephyr 761800 4320200 767900 4324800 1
# USGS DDS-55 Lake Tahoe bathymetry (1998 multibeam, 10 m ArcInfo export grid, elevations in m), public domain
want bathy && { [ -s "$RAW/lt_bathy.e00.gz" ] || curl -sf --retry 3 -m 600 -o "$RAW/lt_bathy.e00.gz" https://pubs.usgs.gov/dds/dds-55/pacmaps/exports/lt_bathy.e00.gz
  [ -s "$RAW/lt_meta.htm" ] || curl -sf --retry 3 -m 60 -o "$RAW/lt_meta.htm" https://pubs.usgs.gov/dds/dds-55/pacmaps/lt_meta.htm; }
# NLCD 2021 land cover and impervious (MRLC WCS, Albers EPSG:5070, 30 m), public domain: the lake's box plus 1 km
WCS="https://www.mrlc.gov/geoserver/mrlc_download/wcs?service=WCS&version=2.0.1&request=GetCoverage&format=image/geotiff&subset=X(-2068904,-2003724)&subset=Y(2005957,2081416)"
want nlcd && for c in NLCD_2021_Land_Cover_L48 NLCD_2021_Impervious_L48; do
  [ -s "$RAW/nlcd_$c.tif" ] || curl -sf --retry 3 -m 600 -o "$RAW/nlcd_$c.tif" "$WCS&coverageid=mrlc_download__$c"
done
# Fannette Island's lidar points: the DEMs above lose the island (the lake's hydro-flattening polygon covers it)
PY="${PYTHON:-$ROOT/.venv/bin/python}"
want island && "$PY" -I "$(dirname "$0")/fetch_island_lidar.py" --raw "$RAW"
ls -la "$RAW"
