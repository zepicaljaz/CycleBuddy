// Road heights from national high-resolution terrain models, for real routes (`lidar` in a
// routes.mjs config). The 30 m Terrain Tiles mix a lake, a cliff or the far side of a hairpin
// into a road; these models are 1-5 m and the road's own ground. Bare earth: bridges and tunnels
// are carried straight by the caller.
//
//   ign-fr  IGN RGE ALTI (1 m), Géoplateforme altimetry service, points. Licence Ouverte 2.0.
//   ign-fr-grid  the same RGE ALTI model as tiles for whole height grids: Géoplateforme WMS, raw
//           32-bit floats, 0.01° tiles at about 4 m, cached in data/dem-cache/ign-fr-grid.
//   ign-fr-2m  the same tiles read at about 2 m, cached in data/dem-cache/ign-fr: what the Col de la
//           Loze was built from. Keep it on this source, or a rebuild moves the ground it was ridden on.
//   ign-fr-hd  IGN LiDAR HD ground model (0.5 m survey), read as ~2.5 m tiles from the Géoplateforme
//           raster WMS, gaps filled from RGE ALTI; cached in data/dem-cache/ign-fr-hd. Licence
//           Ouverte 2.0. For whole height grids (`fine` in a config), where points are too slow.
//   ign-es  IGN/CNIG MDT05 (5 m), WCS 2.0 servicios.idee.es/wcs-inspire/mdt, 0.01° ArcGrid
//           tiles in lat/lon, cached in data/dem-cache/ign-es. CC BY 4.0 (scne.es / IGN).
//   rl-it   Regione Lombardia DTM 5x5 (2015), ArcGIS ImageServer getSamples, points.
//   wal-be  Wallonia lidar DTM 2021-2022 (0.5 m), MapServer identify, points. CC BY 4.0.
//   ahn-nl  AHN DTM 0.5 m (Netherlands), PDOK WCS, tiles. CC0.
//   ea-uk   Environment Agency LiDAR composite DTM 1 m (England), WCS, tiles. OGL v3.
//   usgs-3dep  USGS 3D Elevation Program, best available (1 m lidar in the Bay Area), the
//           national ImageServer's getSamples, points. Public domain.
//   veneto  Regione del Veneto DTM LIDAR 5M, 2 x 2 km ESRI ASCII tiles in the region's "Fuso 12"
//           (idt2.regione.veneto.it), cached in data/dem-cache/veneto-lidar5. IODL 2.0.
//   vic-10m Vicmap Elevation 10 m DEM (Victoria), the state's tiled ImageServer (LERC tiles,
//           level 15, ~4.8 m pixels), cached in data/dem-cache/vic-10m. CC BY 4.0. Needs the
//           `lerc` decoder package (devDependency). The 30 m tiles read the forest canopy on the
//           Dandenongs, up to 37 m above the road.
//   swiss-05, swiss-2  swisstopo swissALTI3D (0.5 m and 2 m), GeoTIFF tiles of 1 km in LV95 from
//           the federal STAC service, cached in data/dem-cache/swissalti3d. Free also for
//           commercial use, source reference mandatory ("©swisstopo").
//   veneto-it  Regione del Veneto DTM LIDAR 5M, ESRI ASCII tiles of 2 x 2 km in the region's "Fuso
//           12" (transverse Mercator on GRS80, 12° E, scale 1.0, false easting 3,000,000 m), zipped,
//           cached in data/dem-cache/veneto-lidar5. IODL 2.0. The tile ids are in
//           data/veneto-lidar5-tiles.json; the survey stops at the regional border.
//   trento-it  Provincia autonoma di Trento LiDAR DTM 2014/2018 (0.5 m), ESRI ASCII tiles of
//           500 x 500 m in UTM 32N (ETRS89), asked for in batches from the province's STEM service
//           and kept as 2.5 m means in data/dem-cache/trento-lidar. CC BY 4.0. Stops at the
//           provincial border.
//   tinitaly  TINITALY 1.1 (10 m, all Italy, INGV), WCS 2.0, tiles. CC BY 4.0. For the far side of a
//           regional border that a finer regional survey stops at.
//
// roadHeights(provider, pts) → Float64Array of metres (NaN where the model has no data) for
// pts = [[lon, lat], ...].
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const UA = { 'User-Agent': 'route-research/1.0' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function ignFr(pts) {
  const z = [];
  for (let a = 0; a < pts.length; a += 150) {
    const part = pts.slice(a, a + 150);
    const url = 'https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?resource=ign_rge_alti_wld&zonly=true'
      + `&lon=${part.map((p) => p[0].toFixed(6)).join('|')}&lat=${part.map((p) => p[1].toFixed(6)).join('|')}`;
    let ok = null;
    for (let k = 0; k < 6 && !ok; k++) {
      try { const r = await fetch(url, { headers: UA }); if (r.ok) ok = (await r.json()).elevations; } catch { /* retry */ }
      if (!ok) await wait(2000 + 2000 * k);
    }
    if (!ok || ok.length !== part.length) throw new Error('RGE ALTI service did not answer; try again later');
    z.push(...ok.map((v) => (v > -1000 ? v : NaN)));
  }
  return Float64Array.from(z);
}

/** RGE ALTI as raw float tiles: thousands of points at a time, where the point service is slow. */
async function ignFrGrid(pts, cacheDir) {
  const dir = path.join(cacheDir, 'ign-fr-grid');
  fs.mkdirSync(dir, { recursive: true });
  // One pixel of overlap on each side, so a point near a tile's edge still has four neighbours.
  const T = 0.01, W = 200, H = 278, sx = T / W, sy = T / H;
  const keyOf = ([lon, lat]) => `${Math.floor(lat / T)}_${Math.floor(lon / T)}`;
  const load = async (key) => {
    const file = path.join(dir, `${key}.bil`);
    const bytes = (W + 2) * (H + 2) * 4;
    if (!fs.existsSync(file)) {
      const [ty, tx] = key.split('_').map(Number);
      const box = [ty * T - sy, tx * T - sx, (ty + 1) * T + sy, (tx + 1) * T + sx].map((v) => v.toFixed(7)).join(',');
      const url = 'https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=&CRS=EPSG:4326'
        + `&BBOX=${box}&WIDTH=${W + 2}&HEIGHT=${H + 2}&FORMAT=${encodeURIComponent('image/x-bil;bits=32')}`;
      let buf = null;
      for (let k = 0; k < 6 && !buf; k++) {
        try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) }); const b = Buffer.from(await r.arrayBuffer()); if (r.ok && b.length === bytes) buf = b; } catch { /* retry */ }
        if (!buf) await wait(2000 + 2000 * k);
      }
      if (!buf) throw new Error('RGE ALTI tiles did not answer; try again later');
      fs.writeFileSync(file, buf);
    }
    const b = fs.readFileSync(file);
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  };
  const keys = [...new Set(pts.map(keyOf))].filter((k) => !frTiles.has(k));
  // Four at a time: quick, and light on a public server.
  await Promise.all([0, 1, 2, 3].map(async (n) => { for (let i = n; i < keys.length; i += 4) frTiles.set(keys[i], await load(keys[i])); }));
  return Float64Array.from(pts, (p) => {
    const g = frTiles.get(keyOf(p));
    const fx = (p[0] - Math.floor(p[0] / T) * T) / sx + 0.5, fy = ((Math.floor(p[1] / T) + 1) * T - p[1]) / sy + 0.5;
    const c = Math.max(0, Math.min(W, Math.floor(fx))), r = Math.max(0, Math.min(H, Math.floor(fy))), tx = fx - c, ty = fy - r;
    const at = (a, b) => g[b * (W + 2) + a];
    const q = [at(c, r), at(c + 1, r), at(c, r + 1), at(c + 1, r + 1)];
    // No data (outside France) comes as a large negative number or 0.
    return q.some((v) => !(v > -100) || v === 0) ? NaN : (q[0] * (1 - tx) + q[1] * tx) * (1 - ty) + (q[2] * (1 - tx) + q[3] * tx) * ty;
  });
}
const frTiles = new Map();

// RGE ALTI as float rasters: rows from the north, pixel centres half a pixel in.
const ignFr2mTiles = new Map();
async function ignFr2m(pts, cacheDir) {
  const dir = path.join(cacheDir, 'ign-fr');
  fs.mkdirSync(dir, { recursive: true });
  const T = 0.01, W = 390, H = 556, PAD = 2, w = W + 2 * PAD, h = H + 2 * PAD, dx = T / W, dy = T / H;
  const load = async (key) => {
    const file = path.join(dir, `${key}.bil`);
    if (!fs.existsSync(file)) {
      const [ty, tx] = key.split('_').map(Number);
      const box = [ty * T - PAD * dy, tx * T - PAD * dx, (ty + 1) * T + PAD * dy, (tx + 1) * T + PAD * dx].map((v) => v.toFixed(8)).join(',');
      const url = 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=normal'
        + `&CRS=EPSG:4326&BBOX=${box}&WIDTH=${w}&HEIGHT=${h}&FORMAT=image/x-bil;bits=32`;
      let buf = null;
      for (let k = 0; k < 6 && !buf; k++) {
        try { const b = Buffer.from(await (await fetch(url, { headers: UA })).arrayBuffer()); if (b.length === w * h * 4) buf = b; } catch { /* retry */ }
        if (!buf) await wait(1500 + 2000 * k);
      }
      if (!buf) throw new Error('RGE ALTI raster service did not answer; try again later');
      fs.writeFileSync(file, buf);
    }
    const b = fs.readFileSync(file);
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  };
  const keyOf = ([lon, lat]) => `${Math.floor(lat / T)}_${Math.floor(lon / T)}`;
  const need = [...new Set(pts.map(keyOf))].filter((k) => !ignFr2mTiles.has(k));
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next < need.length) { const k = need[next++]; ignFr2mTiles.set(k, await load(k)); } }));
  return Float64Array.from(pts, (p) => {
    const v = ignFr2mTiles.get(keyOf(p)), ty = Math.floor(p[1] / T), tx = Math.floor(p[0] / T);
    const fx = (p[0] - tx * T) / dx + PAD - 0.5, fy = ((ty + 1) * T - p[1]) / dy + PAD - 0.5;
    const c = Math.floor(fx), r = Math.floor(fy), a = fx - c, b = fy - r;
    const q = [v[r * w + c], v[r * w + c + 1], v[(r + 1) * w + c], v[(r + 1) * w + c + 1]];
    return q.some((z) => !(z > -1000)) ? NaN : (q[0] * (1 - a) + q[1] * a) * (1 - b) + (q[2] * (1 - a) + q[3] * a) * b;
  });
}

// LiDAR HD as raster tiles (32-bit BIL, EPSG:4326, row 0 at the north): 0.01° tiles, 2.5 m cells.
// A server-side cut has no overlap problem: each tile is asked with a PAD round it.
async function ignFrHd(pts, cacheDir) {
  const dir = path.join(cacheDir, 'ign-fr-hd');
  fs.mkdirSync(dir, { recursive: true });
  const T = 0.01, PAD = 0.0004, W = 352, H = 480, tiles = new Map();
  const LAYERS = ['IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93', 'ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES'];
  const fetchLayer = async (layer, ty, tx) => {
    const s = ty * T - PAD, n = (ty + 1) * T + PAD, w = tx * T - PAD, e = (tx + 1) * T + PAD;
    const url = `https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${layer}&STYLES=&CRS=EPSG:4326`
      + `&BBOX=${s.toFixed(5)},${w.toFixed(5)},${n.toFixed(5)},${e.toFixed(5)}&WIDTH=${W}&HEIGHT=${H}&FORMAT=image/x-bil;bits=32`;
    for (let k = 0; k < 6; k++) {
      try {
        const r = await fetch(url, { headers: UA });
        const b = Buffer.from(await r.arrayBuffer());
        if (r.ok && b.length === W * H * 4) return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
      } catch { /* retry */ }
      await wait(2000 + 2000 * k);
    }
    throw new Error(`IGN raster service did not answer for ${layer}; try again later`);
  };
  const tileOf = async (ty, tx) => {
    const key = `${ty}_${tx}`;
    if (tiles.has(key)) return tiles.get(key);
    const file = path.join(dir, `${key}.f32`);
    let v;
    if (fs.existsSync(file)) { const b = fs.readFileSync(file); v = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
    else {
      v = await fetchLayer(LAYERS[0], ty, tx);
      const bad = (q) => !Number.isFinite(q) || q < -1000;
      if (v.some(bad)) { const f = await fetchLayer(LAYERS[1], ty, tx); v = v.map((q, i) => (bad(q) ? f[i] : q)); }
      fs.writeFileSync(file, Buffer.from(v.buffer));
    }
    tiles.set(key, v);
    return v;
  };
  const out = new Float64Array(pts.length), cw = (T + 2 * PAD) / W, ch = (T + 2 * PAD) / H;
  for (let i = 0; i < pts.length; i++) {
    const [lon, lat] = pts[i], ty = Math.floor(lat / T), tx = Math.floor(lon / T);
    const v = await tileOf(ty, tx);
    const fx = (lon - (tx * T - PAD)) / cw - 0.5, fy = ((ty + 1) * T + PAD - lat) / ch - 0.5;
    const c = Math.floor(fx), r = Math.floor(fy), a = fx - c, b = fy - r;
    const q = [v[r * W + c], v[r * W + c + 1], v[(r + 1) * W + c], v[(r + 1) * W + c + 1]];
    out[i] = q.some((z) => !Number.isFinite(z) || z < -1000) ? NaN : (q[0] * (1 - a) + q[1] * a) * (1 - b) + (q[2] * (1 - a) + q[3] * a) * b;
  }
  return out;
}

function parseAsc(text) {
  const at = text.indexOf('ncols');
  const lines = text.slice(at).split('\n');
  const head = {};
  let k = 0;
  for (; k < lines.length; k++) { const m = lines[k].trim().match(/^([a-zA-Z_]+)\s+(-?[\d.eE+-]+)$/); if (!m) break; head[m[1].toLowerCase()] = +m[2]; }
  const vals = lines.slice(k).join(' ').split(/\s+/).filter((s) => s && !s.startsWith('--')).map(Number);
  const { ncols: w, nrows: h, cellsize: cs } = head;
  const x0 = head.xllcorner ?? head.xllcenter - cs / 2, y0 = head.yllcorner ?? head.yllcenter - cs / 2;
  const nodata = head.nodata_value ?? -9999;
  if (!(w > 0 && h > 0) || vals.length < w * h) throw new Error('bad ArcGrid tile');
  return { w, h, x0, y0, cs, nodata, v: Float64Array.from(vals.slice(0, w * h)) };
}

async function ignEs(pts, cacheDir) {
  const dir = path.join(cacheDir, 'ign-es');
  fs.mkdirSync(dir, { recursive: true });
  const T = 0.01, PAD = 0.0003, tiles = new Map();
  const tileOf = async (ty, tx) => {
    const key = `${ty}_${tx}`;
    if (tiles.has(key)) return tiles.get(key);
    const file = path.join(dir, `${key}.asc`);
    if (!fs.existsSync(file)) {
      const s = ty * T - PAD, n = (ty + 1) * T + PAD, w = tx * T - PAD, e = (tx + 1) * T + PAD;
      const url = 'https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=Elevacion4258_5&FORMAT=ArcGrid'
        + `&SUBSET=Lat(${s.toFixed(4)},${n.toFixed(4)})&SUBSET=Long(${w.toFixed(4)},${e.toFixed(4)})`;
      let text = '';
      for (let k = 0; k < 6 && !text.includes('ncols'); k++) {
        try { text = await (await fetch(url, { headers: UA })).text(); } catch { /* retry */ }
        if (!text.includes('ncols')) await wait(2000 + 2000 * k);
      }
      if (!text.includes('ncols')) throw new Error('IGN-ES WCS did not answer; try again later');
      fs.writeFileSync(file, text.slice(text.indexOf('ncols')).split('\n--')[0]);
    }
    const g = parseAsc(fs.readFileSync(file, 'utf8'));
    tiles.set(key, g);
    return g;
  };
  const out = new Float64Array(pts.length);
  for (let i = 0; i < pts.length; i++) {
    const [lon, lat] = pts[i];
    const g = await tileOf(Math.floor(lat / T), Math.floor(lon / T));
    // cell centres: column c at x0 + (c + 0.5) cs, row r (from the top) at y0 + (h - r - 0.5) cs
    const fx = (lon - g.x0) / g.cs - 0.5, fy = g.h - (lat - g.y0) / g.cs - 0.5;
    const c = Math.max(0, Math.min(g.w - 2, Math.floor(fx))), r = Math.max(0, Math.min(g.h - 2, Math.floor(fy)));
    const tx = Math.max(0, Math.min(1, fx - c)), ty = Math.max(0, Math.min(1, fy - r));
    const q = [g.v[r * g.w + c], g.v[r * g.w + c + 1], g.v[(r + 1) * g.w + c], g.v[(r + 1) * g.w + c + 1]];
    out[i] = q.some((v) => v === g.nodata || v < -1000) ? NaN : (q[0] * (1 - tx) + q[1] * tx) * (1 - ty) + (q[2] * (1 - tx) + q[3] * tx) * ty;
  }
  return out;
}

// ETRS89 lon/lat to Veneto's "Fuso 12": transverse Mercator on GRS80, 12° E, scale 1, false
// easting 3,000,000 m. Within 0.3 m of the region's own heights at the points checked.
function toFuso12(lon, lat) {
  const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), EP2 = E2 / (1 - E2);
  const phi = (lat * Math.PI) / 180, l = ((lon - 12) * Math.PI) / 180;
  const s = Math.sin(phi), c = Math.cos(phi), t = Math.tan(phi), e4 = E2 * E2, e6 = e4 * E2;
  const N = A / Math.sqrt(1 - E2 * s * s), T = t * t, C = EP2 * c * c, m = l * c;
  const M = A * ((1 - E2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi - ((3 * E2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi)
    + ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) - ((35 * e6) / 3072) * Math.sin(6 * phi));
  return {
    e: 3000000 + N * (m + ((1 - T + C) * m ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * EP2) * m ** 5) / 120),
    n: M + N * t * ((m * m) / 2 + ((5 - T + 9 * C + 4 * C * C) * m ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * EP2) * m ** 6) / 720),
  };
}

// Veneto's LiDAR model. The tile index is the region's WFS layer rv:c0101071_lidar5m; a tile
// downloads by its `id_pol`. Points off the survey (the regional border) stay NaN.
const VENETO = { wfs: 'https://idt2-geoserver.regione.veneto.it/geoserver/ows', tile: 'https://idt2.regione.veneto.it/idt/download/layerDownload/downloadDtmLidar5?dataDtmLidarId=' };
const venetoTiles = new Map();
async function venetoGet(url) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(25000) });
      if (r.ok) return Buffer.from(await r.arrayBuffer());
    } catch { /* retry */ }
    if (k === 5) throw new Error('the Veneto geoportal did not answer; try again later');
    await wait(1500 + 1500 * k);
  }
}
async function venetoTile(pt, dir) {
  const [lon, lat] = pt, { e, n } = toFuso12(lon, lat);
  const k = `${Math.floor(e / 2000)}_${Math.floor(n / 2000)}`;
  if (venetoTiles.has(k)) return venetoTiles.get(k);
  const file = path.join(dir, `${k}.asc`);
  if (!fs.existsSync(file)) {
    const q = `${VENETO.wfs}?service=WFS&version=1.1.0&request=GetFeature&typeName=rv:c0101071_lidar5m&srsName=EPSG:4326&outputFormat=application/json&bbox=${lon - 1e-6},${lat - 1e-6},${lon + 1e-6},${lat + 1e-6},EPSG:4326`;
    const hit = JSON.parse((await venetoGet(q)).toString('utf8')).features ?? [];
    let text = '';
    for (const f of hit) {
      const t = unzipOne(await venetoGet(VENETO.tile + f.properties.id_pol)), g = parseAsc(t);
      // The index outlines overlap a little: take the tile the point is really in.
      if (Math.floor((g.x0 + 100) / 2000) === Math.floor(e / 2000) && Math.floor((g.y0 + 100) / 2000) === Math.floor(n / 2000)) text = t;
    }
    fs.writeFileSync(file, text);
  }
  const text = fs.readFileSync(file, 'utf8');
  const g = text ? parseAsc(text) : null;
  venetoTiles.set(k, g);
  return g;
}
/** The first file in a zip (stored or deflated): the tiles hold one .asc each. */
function unzipOne(b) {
  const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error('Veneto: the tile download is not a zip');
  const dir = b.readUInt32LE(end + 16), at = b.readUInt32LE(dir + 42), size = b.readUInt32LE(dir + 20);
  const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), body = b.subarray(from, from + size);
  return (b.readUInt16LE(dir + 10) === 8 ? zlib.inflateRawSync(body) : body).toString('utf8');
}
async function venetoLidar(pts, cacheDir) {
  const dir = path.join(cacheDir, 'veneto-lidar5');
  fs.mkdirSync(dir, { recursive: true });
  const cell = (c, r) => {
    // c, r count 5 m cells from the projection's origin, so a point between two tiles reads both.
    const g = venetoTiles.get(`${Math.floor(c / 400)}_${Math.floor(r / 400)}`);
    if (!g) return NaN;
    const v = g.v[(g.h - 1 - (r - Math.floor(r / 400) * 400)) * g.w + (c - Math.floor(c / 400) * 400)];
    return v === g.nodata || !(v > -1000) ? NaN : v;
  };
  const out = new Float64Array(pts.length);
  for (let i = 0; i < pts.length; i++) {
    const { e, n } = toFuso12(...pts[i]);
    const fx = e / 5 - 0.5, fy = n / 5 - 0.5, c = Math.floor(fx), r = Math.floor(fy), tx = fx - c, ty = fy - r;
    await venetoTile(pts[i], dir);
    const q = [cell(c, r), cell(c + 1, r), cell(c, r + 1), cell(c + 1, r + 1)];
    // At a tile's edge the neighbour may not be read yet: the cells that are there carry it.
    const w = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
    let s = 0, sw = 0;
    q.forEach((v, k) => { if (Number.isFinite(v)) { s += v * w[k]; sw += w[k]; } });
    out[i] = sw > 0.2 ? s / sw : NaN;
  }
  return out;
}

// An ArcGIS ImageServer with getSamples (points in lon/lat, bilinear): Lombardy's DTM 5x5.
function imageServer(base) {
  return async (pts) => {
    const z = [];
    for (let a = 0; a < pts.length; a += 200) {
      const part = pts.slice(a, a + 200);
      const geometry = JSON.stringify({ points: part.map((p) => [+p[0].toFixed(6), +p[1].toFixed(6)]), spatialReference: { wkid: 4326 } });
      const body = new URLSearchParams({ geometry, geometryType: 'esriGeometryMultipoint', returnFirstValueOnly: 'true', interpolation: 'RSP_BilinearInterpolation', f: 'json' });
      let ok = null;
      for (let k = 0; k < 6 && !ok; k++) {
        try {
          const r = await fetch(`${base}/getSamples`, { method: 'POST', body, headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' } });
          const j = await r.json();
          if (Array.isArray(j.samples)) {
            const v = new Array(part.length).fill(NaN);
            for (const s of j.samples) { const x = parseFloat(s.value); if (Number.isFinite(x) && x > -1000) v[s.locationId] = x; }
            ok = v;
          }
        } catch { /* retry */ }
        if (!ok) await wait(2000 + 2000 * k);
      }
      if (!ok) throw new Error(`${base} did not answer; try again later`);
      z.push(...ok);
    }
    return Float64Array.from(z);
  };
}

// A WCS 2.0 that cuts and reprojects to lon/lat GeoTIFF (float): 0.005° tiles round the road,
// cached in data/dem-cache/<key>. AHN (Netherlands), the Environment Agency's LiDAR composite.
function wcsTiff(key, url, coverage, T = 0.005) {
  return async (pts, cacheDir) => {
    const { fromArrayBuffer } = await import('geotiff');
    const dir = path.join(cacheDir, key);
    fs.mkdirSync(dir, { recursive: true });
    const PAD = 0.0002, tiles = new Map();
    const tileOf = async (ty, tx) => {
      const k = `${ty}_${tx}`;
      if (tiles.has(k)) return tiles.get(k);
      const file = path.join(dir, `${k}.tif`);
      if (!fs.existsSync(file)) {
        const s = ty * T - PAD, n = (ty + 1) * T + PAD, w = tx * T - PAD, e = (tx + 1) * T + PAD;
        const crs = 'http://www.opengis.net/def/crs/EPSG/0/4326';
        const q = `${url}?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=${coverage}&FORMAT=image/tiff&SUBSETTINGCRS=${crs}&OUTPUTCRS=${crs}`
          + `&SUBSET=Lat(${s.toFixed(5)},${n.toFixed(5)})&SUBSET=Long(${w.toFixed(5)},${e.toFixed(5)})`;
        let buf = null;
        for (let a = 0; a < 8 && !buf; a++) {
          try {
            const r = await fetch(q, { headers: UA });
            const b = Buffer.from(await r.arrayBuffer());
            if (r.ok && (b[0] === 0x49 || b[0] === 0x4d)) buf = b;
          } catch { /* retry */ }
          if (!buf) await wait(3000 + 4000 * a);
        }
        if (!buf) throw new Error(`${key} WCS did not answer; try again later`);
        fs.writeFileSync(file, buf);
      }
      const b = fs.readFileSync(file);
      const tif = await fromArrayBuffer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
      const im = await tif.getImage();
      const [ox, oy] = im.getOrigin(), [rx, res] = im.getResolution();
      // TINITALY's server gives the row step without its sign; the origin says which end row 0 is.
      const ry = oy > (ty + 0.5) * T ? -Math.abs(res) : Math.abs(res);
      const g = { w: im.getWidth(), h: im.getHeight(), ox, oy, rx, ry, nodata: im.getGDALNoData(), v: (await im.readRasters())[0] };
      tiles.set(k, g);
      return g;
    };
    const out = new Float64Array(pts.length);
    for (let i = 0; i < pts.length; i++) {
      const [lon, lat] = pts[i];
      const g = await tileOf(Math.floor(lat / T), Math.floor(lon / T));
      const fx = (lon - g.ox) / g.rx - 0.5, fy = (lat - g.oy) / g.ry - 0.5;
      const c = Math.max(0, Math.min(g.w - 2, Math.floor(fx))), r = Math.max(0, Math.min(g.h - 2, Math.floor(fy)));
      const tx = Math.max(0, Math.min(1, fx - c)), ty = Math.max(0, Math.min(1, fy - r));
      const q = [g.v[r * g.w + c], g.v[r * g.w + c + 1], g.v[(r + 1) * g.w + c], g.v[(r + 1) * g.w + c + 1]];
      out[i] = q.some((v) => !Number.isFinite(v) || v === g.nodata || v < -1000 || v > 1e30) ? NaN : (q[0] * (1 - tx) + q[1] * tx) * (1 - ty) + (q[2] * (1 - tx) + q[3] * tx) * ty;
    }
    return out;
  };
}

// An ArcGIS MapServer raster layer read with identify, one point a request (6 at a time):
// Wallonia's 2021-2022 lidar DTM. Outside its area it answers no value.
function mapServerIdentify(base) {
  return async (pts) => {
    const out = new Float64Array(pts.length).fill(NaN);
    let next = 0;
    const one = async (i) => {
      const [lon, lat] = pts[i];
      const q = `${base}/identify?geometry=${lon.toFixed(6)},${lat.toFixed(6)}&geometryType=esriGeometryPoint&sr=4326&tolerance=0`
        + `&mapExtent=${(lon - 0.01).toFixed(6)},${(lat - 0.01).toFixed(6)},${(lon + 0.01).toFixed(6)},${(lat + 0.01).toFixed(6)}&imageDisplay=400,400,96&layers=all&returnGeometry=false&f=json`;
      for (let a = 0; a < 6; a++) {
        try {
          const j = await (await fetch(q, { headers: UA })).json();
          if (Array.isArray(j.results)) {
            const v = parseFloat(j.results[0]?.attributes?.['Stretch.Pixel Value'] ?? j.results[0]?.attributes?.['Pixel Value']);
            if (Number.isFinite(v) && v > -1000) out[i] = v;
            return;
          }
        } catch { /* retry */ }
        await wait(1500 + 2000 * a);
      }
      throw new Error(`${base} did not answer; try again later`);
    };
    await Promise.all(Array.from({ length: 6 }, async () => { while (next < pts.length) await one(next++); }));
    return out;
  };
}

// An ArcGIS tiled ImageServer with LERC tiles in Web Mercator (Vicmap's 10 m DEM): level-15
// tiles cached in data/dem-cache/<key>, read bilinear.
function lercTiles(key, base, Z = 15) {
  return async (pts, cacheDir) => {
    let Lerc;
    try { Lerc = (await import('lerc')).default; } catch { throw new Error(`${key} needs the lerc package: npm i -D lerc@3`); }
    const dir = path.join(cacheDir, key);
    fs.mkdirSync(dir, { recursive: true });
    const R = 6378137, O = 20037508.342787, res = (2 * O) / 256 / 2 ** Z, tiles = new Map();
    const tileOf = async (r, c) => {
      const k = `${Z}_${r}_${c}`;
      if (tiles.has(k)) return tiles.get(k);
      const file = path.join(dir, `${k}.lerc`);
      if (!fs.existsSync(file)) {
        let buf = null;
        for (let a = 0; a < 6 && !buf; a++) {
          try {
            const res2 = await fetch(`${base}/tile/${Z}/${r}/${c}`, { headers: UA });
            if (res2.ok) buf = Buffer.from(await res2.arrayBuffer());
            else if (res2.status === 404) buf = Buffer.alloc(0);
          } catch { /* retry */ }
          if (!buf) await wait(2000 + 3000 * a);
        }
        if (!buf) throw new Error(`${key} tiles did not answer; try again later`);
        fs.writeFileSync(file, buf);
      }
      const b = fs.readFileSync(file);
      const t = b.length ? Lerc.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) : null;
      tiles.set(k, t);
      return t;
    };
    const at = async (gx, gy) => {
      const c = Math.floor(gx / 256), r = Math.floor(gy / 256), t = await tileOf(r, c);
      if (!t) return NaN;
      const i = gy - r * 256, j = gx - c * 256, ok = !t.maskData || t.maskData[i * t.width + j];
      return ok ? t.pixels[0][i * t.width + j] : NaN;
    };
    const out = new Float64Array(pts.length);
    for (let i = 0; i < pts.length; i++) {
      const [lon, lat] = pts[i];
      const x = (lon * Math.PI / 180) * R, y = Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * R;
      const fx = (x + O) / res - 0.5, fy = (O - y) / res - 0.5, gx = Math.floor(fx), gy = Math.floor(fy), tx = fx - gx, ty = fy - gy;
      const q = [await at(gx, gy), await at(gx + 1, gy), await at(gx, gy + 1), await at(gx + 1, gy + 1)];
      out[i] = q.some((v) => !Number.isFinite(v) || v < -1000) ? NaN : (q[0] * (1 - tx) + q[1] * tx) * (1 - ty) + (q[2] * (1 - tx) + q[3] * tx) * ty;
    }
    return out;
  };
}

// WGS84 lon/lat to the Swiss grid LV95, swisstopo's rigorous formulas (geocentric shift to the
// Bessel ellipsoid, then the oblique Mercator projection): 2-3 cm off their REFRAME service,
// where their short approximation is up to a metre off.
export function toLV95(lon, lat) {
  const D = Math.PI / 180, la = lat * D, lo = lon * D;
  const aW = 6378137, e2W = 0.00669437999014, N = aW / Math.sqrt(1 - e2W * Math.sin(la) ** 2);
  const X = N * Math.cos(la) * Math.cos(lo) - 674.374, Y = N * Math.cos(la) * Math.sin(lo) - 15.056, Z = N * (1 - e2W) * Math.sin(la) - 405.346;
  const a = 6377397.155, E2 = 0.006674372230614, E = Math.sqrt(E2), p = Math.hypot(X, Y);
  let phi = Math.atan2(Z, p * (1 - E2));
  for (let k = 0; k < 6; k++) { const n = a / Math.sqrt(1 - E2 * Math.sin(phi) ** 2); phi = Math.atan2(Z + E2 * n * Math.sin(phi), p); }
  const lam = Math.atan2(Y, X), phi0 = (46 + 57 / 60 + 8.66 / 3600) * D, lam0 = (7 + 26 / 60 + 22.5 / 3600) * D;
  const R = (a * Math.sqrt(1 - E2)) / (1 - E2 * Math.sin(phi0) ** 2);
  const al = Math.sqrt(1 + (E2 / (1 - E2)) * Math.cos(phi0) ** 4), b0 = Math.asin(Math.sin(phi0) / al);
  const iso = (f) => Math.log(Math.tan(Math.PI / 4 + f / 2)) - (E / 2) * Math.log((1 + E * Math.sin(f)) / (1 - E * Math.sin(f)));
  const K = Math.log(Math.tan(Math.PI / 4 + b0 / 2)) - al * iso(phi0);
  const b = 2 * (Math.atan(Math.exp(al * iso(phi) + K)) - Math.PI / 4), l = al * (lam - lam0);
  const lb = Math.atan2(Math.sin(l), Math.sin(b0) * Math.tan(b) + Math.cos(b0) * Math.cos(l));
  const bb = Math.asin(Math.cos(b0) * Math.sin(b) - Math.sin(b0) * Math.cos(b) * Math.cos(l));
  return [2600000 + R * lb, 1200000 + (R / 2) * Math.log((1 + Math.sin(bb)) / (1 - Math.sin(bb)))];
}

// swissALTI3D: the newest flight of each 1 km tile, at `res` metres (0.5 or 2). Outside
// Switzerland there is no tile and the answer is NaN.
function swissAlti(res) {
  const tiles = new Map();
  return async (pts, cacheDir) => {
    const { fromArrayBuffer } = await import('geotiff');
    const dir = path.join(cacheDir, 'swissalti3d');
    fs.mkdirSync(dir, { recursive: true });
    const load = async (te, tn, lon, lat) => {
      const file = path.join(dir, `${te}-${tn}_${res}.tif`);
      if (!fs.existsSync(file)) {
        const d = 1e-4;
        const url = `https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox=${[lon - d, lat - d, lon + d, lat + d].map((v) => v.toFixed(5)).join(',')}`;
        let href = null, buf = null;
        for (let k = 0; k < 6 && !buf; k++) {
          try {
            if (href === null) {
              const r = await fetch(url, { headers: UA });
              if (!r.ok) throw new Error(String(r.status));
              const all = (await r.json()).features.flatMap((f) => Object.values(f.assets).map((a) => a.href))
                .filter((h) => h.includes(`_${te}-${tn}_${res}_`) && h.endsWith('.tif')).sort();
              href = all.at(-1) ?? '';
            }
            if (!href) { buf = Buffer.alloc(0); break; }
            const r = await fetch(href, { headers: UA });
            if (r.ok) buf = Buffer.from(await r.arrayBuffer());
          } catch { /* retry */ }
          if (!buf) await wait(2000 + 2000 * k);
        }
        if (!buf) throw new Error('swisstopo did not answer; try again later');
        fs.writeFileSync(file, buf);
      }
      const b = fs.readFileSync(file);
      if (!b.length) return null;
      const im = await (await fromArrayBuffer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))).getImage();
      const [ox, oy] = im.getOrigin();
      return { w: im.getWidth(), h: im.getHeight(), ox, oy, v: (await im.readRasters())[0] };
    };
    const tileOf = (te, tn, lon, lat) => {
      const k = `${te}-${tn}`;
      if (!tiles.has(k)) tiles.set(k, load(te, tn, lon, lat));
      return tiles.get(k);
    };
    // The tiles these points need, a few at a time, before reading them one by one.
    const need = new Map();
    const en = pts.map(([lon, lat]) => {
      const [e, n] = toLV95(lon, lat), te = Math.floor(e / 1000), tn = Math.floor(n / 1000);
      if (!tiles.has(`${te}-${tn}`)) need.set(`${te}-${tn}`, [te, tn, lon, lat]);
      return [e, n];
    });
    const list = [...need.values()];
    await Promise.all(Array.from({ length: 6 }, async () => { while (list.length) await tileOf(...list.pop()); }));
    const out = new Float64Array(pts.length);
    for (let i = 0; i < pts.length; i++) {
      const [e, n] = en[i];
      const g = await tileOf(Math.floor(e / 1000), Math.floor(n / 1000), pts[i][0], pts[i][1]);
      if (!g) { out[i] = NaN; continue; }
      const fx = (e - g.ox) / res - 0.5, fy = (g.oy - n) / res - 0.5;
      const c = Math.max(0, Math.min(g.w - 2, Math.floor(fx))), r = Math.max(0, Math.min(g.h - 2, Math.floor(fy)));
      const tx = Math.max(0, Math.min(1, fx - c)), ty = Math.max(0, Math.min(1, fy - r));
      const q = [g.v[r * g.w + c], g.v[r * g.w + c + 1], g.v[(r + 1) * g.w + c], g.v[(r + 1) * g.w + c + 1]];
      out[i] = q.some((v) => !(v > -1000)) ? NaN : (q[0] * (1 - tx) + q[1] * tx) * (1 - ty) + (q[2] * (1 - tx) + q[3] * tx) * ty;
    }
    return out;
  };
}

// France's Géoplateforme WMS serves its terrain models as raw 32-bit float tiles (BIL): 0.01°
// squares at about 2.5 m, cached in data/dem-cache/<key>. Fast enough for a whole terrain grid,
// where the point service (ign-fr) takes hours.
function ignWms(key, layer) {
  return async (pts, cacheDir) => {
    const dir = path.join(cacheDir, key);
    fs.mkdirSync(dir, { recursive: true });
    const T = 0.01, W = 330, H = 440, tiles = new Map();
    const load = async (k) => {
      const [ty, tx] = k.split('_').map(Number), file = path.join(dir, `${k}.bil`);
      if (!fs.existsSync(file)) {
        // One cell of overlap on every side, so a bilinear read never needs the next tile.
        const px = T / (W - 2), py = T / (H - 2);
        const s = ty * T - py, n = (ty + 1) * T + py, w = tx * T - px, e = (tx + 1) * T + px;
        const url = `https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${layer}&STYLES=&FORMAT=image/x-bil;bits=32&CRS=EPSG:4326`
          + `&BBOX=${s.toFixed(8)},${w.toFixed(8)},${n.toFixed(8)},${e.toFixed(8)}&WIDTH=${W}&HEIGHT=${H}`;
        let buf = null;
        for (let a = 0; a < 8 && !buf; a++) {
          try {
            const r = await fetch(url, { headers: UA });
            const b = Buffer.from(await r.arrayBuffer());
            if (r.ok && b.length === W * H * 4) buf = b;
          } catch { /* retry */ }
          if (!buf) await wait(1500 + 2000 * a);
        }
        if (!buf) throw new Error(`${key}: the Géoplateforme did not answer; try again later`);
        fs.writeFileSync(file, buf);
      }
      const b = fs.readFileSync(file);
      tiles.set(k, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
    };
    const keyOf = ([lon, lat]) => `${Math.floor(lat / T)}_${Math.floor(lon / T)}`;
    const need = [...new Set(pts.map(keyOf))];
    for (let i = 0; i < need.length; i += 4) await Promise.all(need.slice(i, i + 4).map(load));
    return Float64Array.from(pts, (p) => {
      const k = keyOf(p), v = tiles.get(k), [ty, tx] = k.split('_').map(Number);
      const fx = (p[0] / T - tx) * (W - 2) + 0.5, fy = (ty + 1 - p[1] / T) * (H - 2) + 0.5;
      const c = Math.min(W - 2, Math.floor(fx)), r = Math.min(H - 2, Math.floor(fy)), a = fx - c, b = fy - r;
      const q = [v[r * W + c], v[r * W + c + 1], v[(r + 1) * W + c], v[(r + 1) * W + c + 1]];
      return q.some((z) => !(z > -100 && z < 5000)) ? NaN : (q[0] * (1 - a) + q[1] * a) * (1 - b) + (q[2] * (1 - a) + q[3] * a) * b;
    });
  };
}

// The same survey as `veneto`, by the list of tiles in data/veneto-lidar5-tiles.json. `veneto` looks a
// tile up by one point of it, which finds nothing on most of the tiles round Passo Fedaia.
const venetoIndexTiles = new Map();
async function venetoIt(pts, cacheDir) {
  const dir = path.join(cacheDir, 'veneto-lidar5');
  fs.mkdirSync(dir, { recursive: true });
  const index = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data/veneto-lidar5-tiles.json');
  const { tiles } = JSON.parse(fs.readFileSync(index, 'utf8'));
  const load = async ([id, name]) => {
    if (venetoIndexTiles.has(name)) return venetoIndexTiles.get(name);
    const file = path.join(dir, `${name}.asc`);
    if (!fs.existsSync(file)) {
      let asc = null;
      for (let k = 0; k < 6 && !asc; k++) {
        try {
          const r = await fetch(`https://idt2.regione.veneto.it/idt/download/layerDownload/downloadDtmLidar5?dataDtmLidarId=${id}`, { headers: UA });
          const text = r.ok ? unzipOne(Buffer.from(await r.arrayBuffer())) : '';
          if (text.toLowerCase().startsWith('ncols')) asc = text;
        } catch { /* retry */ }
        if (!asc) await wait(2000 + 2000 * k);
      }
      if (!asc) throw new Error(`Veneto tile ${name} did not download; try again later`);
      fs.writeFileSync(file, asc);
    }
    const text = fs.readFileSync(file, 'latin1');
    const head = {};
    let at = 0;
    for (let k = 0; k < 6; k++) { const nl = text.indexOf('\n', at); const [a, b] = text.slice(at, nl).trim().split(/\s+/); head[a.toLowerCase()] = +b; at = nl + 1; }
    const v = Float32Array.from(text.slice(at).trim().split(/\s+/), Number), cs = head.cellsize;
    if (v.length !== head.ncols * head.nrows) throw new Error(`${name}: ${v.length} of ${head.ncols * head.nrows} values`);
    for (let i = 0; i < v.length; i++) if (v[i] === head.nodata_value || v[i] < -1000) v[i] = NaN;
    const g = { w: head.ncols, h: head.nrows, cs, v, e0: head.xllcenter ?? head.xllcorner + cs / 2, n1: (head.yllcenter ?? head.yllcorner + cs / 2) + (head.nrows - 1) * cs };
    venetoIndexTiles.set(name, g);
    return g;
  };
  const out = new Float64Array(pts.length).fill(NaN);
  for (let i = 0; i < pts.length; i++) {
    const [lon, lat] = pts[i];
    let p = null;
    for (const tile of tiles) {
      if (lon < tile[2] - 1e-4 || lon > tile[4] + 1e-4 || lat < tile[3] - 1e-4 || lat > tile[5] + 1e-4) continue;
      const g = await load(tile);
      p ??= toFuso12(lon, lat);
      const fx = (p.e - g.e0) / g.cs, fy = (g.n1 - p.n) / g.cs;
      // Half a cell past the outer cell centres still belongs to the tile (else every seam is a gap).
      if (fx < -0.6 || fy < -0.6 || fx > g.w - 0.4 || fy > g.h - 0.4) continue;
      const c = Math.max(0, Math.min(g.w - 2, Math.floor(fx))), r = Math.max(0, Math.min(g.h - 2, Math.floor(fy)));
      const tx = Math.max(0, Math.min(1, fx - c)), ty = Math.max(0, Math.min(1, fy - r)), k = r * g.w + c;
      const z = (g.v[k] * (1 - tx) + g.v[k + 1] * tx) * (1 - ty) + (g.v[k + g.w] * (1 - tx) + g.v[k + g.w + 1] * tx) * ty;
      if (Number.isFinite(z)) { out[i] = z; break; }
    }
  }
  return out;
}

// ETRS89 latitude/longitude to UTM zone 32N.
function toUtm32(lon, lat) {
  const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), EP2 = E2 / (1 - E2), K0 = 0.9996;
  const phi = (lat * Math.PI) / 180, l = ((lon - 9) * Math.PI) / 180;
  const s = Math.sin(phi), c = Math.cos(phi), t = Math.tan(phi), N = A / Math.sqrt(1 - E2 * s * s);
  const T = t * t, C = EP2 * c * c, a = l * c, e4 = E2 * E2, e6 = e4 * E2;
  const M = A * ((1 - E2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi - ((3 * E2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi)
    + ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) - ((35 * e6) / 3072) * Math.sin(6 * phi));
  return {
    e: 500000 + K0 * N * (a + ((1 - T + C) * a ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * EP2) * a ** 5) / 120),
    n: K0 * (M + N * t * ((a * a) / 2 + ((5 - T + 9 * C + 4 * C * C) * a ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * EP2) * a ** 6) / 720)),
  };
}

/** Every file in a zip archive: [name, bytes]. */
function unzipAll(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error('not a zip file');
  const out = [];
  let dir = buf.readUInt32LE(end + 16);
  for (let k = buf.readUInt16LE(end + 10); k > 0; k--) {
    const method = buf.readUInt16LE(dir + 10), size = buf.readUInt32LE(dir + 20), at = buf.readUInt32LE(dir + 42);
    const nl = buf.readUInt16LE(dir + 28), xl = buf.readUInt16LE(dir + 30), cl = buf.readUInt16LE(dir + 32);
    const from = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), raw = buf.subarray(from, from + size);
    out.push([buf.toString('latin1', dir + 46, dir + 46 + nl), method === 0 ? raw : zlib.inflateRawSync(raw)]);
    dir += 46 + nl + xl + cl;
  }
  return out;
}

// The province's tiles: 1000 x 1000 cells of 0.5 m. Kept as 200 x 200 means of 5 x 5 cells (2.5 m),
// Float32, the first row the northernmost. An empty file marks a tile the province does not have.
const TN_SIDE = 500, TN_N = 200, TN_CELL = TN_SIDE / TN_N;
const trentoTiles = new Map();
const tnName = (tx, ty) => `5h${tx * 5}${ty * 5}`;
async function trentoFetch(names, dir) {
  const base = 'https://siat.provincia.tn.it/stem/services';
  const json = { ...UA, 'Content-Type': 'application/json' };
  const files = names.map((n) => `/mnt/share/stemdata/IDT/raster/lidar/2014_pat/dtm/asc_zip/${n}_DTM.asc.zip`);
  let zip = null, why = '';
  // The server limits how often it is asked (429): every request goes through here, 3 s apart at
  // least, and a refusal waits as long as the server says (a minute where it does not).
  const ask = async (url, init, ms) => {
    for (let k = 0; k < 12; k++) {
      await wait(3000);
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
      if (r.status !== 429) return r;
      await wait(1000 * (Number(r.headers.get('retry-after')) || 60));
    }
    throw new Error('429 for twelve minutes');
  };
  for (let k = 0; k < 3 && !zip; k++) {
    try {
      const job = await (await ask(`${base}/merge`, { method: 'POST', headers: json, body: JSON.stringify({ files }) }, 60000)).json();
      if (!job.id) throw new Error(JSON.stringify(job).slice(0, 200));
      const q = `id=${job.id}&token=${job.token}`;
      await wait(4000);
      for (let w = 0, state = 0; w < 30 && state !== 1; w++) {
        const info = await (await ask(`${base}/file/info?${q}`, { headers: json }, 30000)).json();
        state = info.state;
        if (state === 1) { const b = Buffer.from(await (await ask(`${base}/file?${q}`, { headers: UA }, 240000)).arrayBuffer()); if (b[0] === 0x50) zip = b; else throw new Error('no zip'); }
        else if (state) throw new Error(JSON.stringify(info).slice(0, 200));
        else await wait(5000);
      }
      if (!zip) why = 'still waiting after four minutes';
    } catch (e) { why = String(e); }
  }
  if (!zip) {
    // One bad tile stops its whole batch: halve it until the bad one is alone.
    console.log(`Trento LiDAR: ${names.length} tiles (${names[0]}...) failed: ${why}`);
    if (names.length === 1) throw new Error('the Trento LiDAR service did not answer; try again later');
    const half = names.length >> 1;
    await trentoFetch(names.slice(0, half), dir);
    await trentoFetch(names.slice(half), dir);
    return;
  }
  for (const [name, inner] of unzipAll(zip)) {
    const text = unzipOne(inner);
    const out = new Float32Array(TN_N * TN_N), cnt = new Uint16Array(TN_N * TN_N);
    let at = 0;
    for (let k = 0; k < 6; k++) at = text.indexOf('\n', at) + 1;
    // Read number by number: splitting a million-value text into strings took ten times the memory.
    let i = 0, v = 0, frac = 0, neg = false, has = false;
    for (let p = at; p <= text.length; p++) {
      const ch = p < text.length ? text.charCodeAt(p) : 32;
      if (ch >= 48 && ch <= 57) { if (frac) { v += (ch - 48) * frac; frac /= 10; } else v = v * 10 + ch - 48; has = true; }
      else if (ch === 46) frac = 0.1;
      else if (ch === 45) neg = true;
      else if (has) {
        const z = neg ? -v : v, r = Math.floor(i / 1000), c = i % 1000, o = Math.floor(r / 5) * TN_N + Math.floor(c / 5);
        if (z > -1000) { out[o] += z; cnt[o]++; }
        i++; v = 0; frac = 0; neg = false; has = false;
      }
    }
    if (i !== 1e6) throw new Error(`${name}: ${i} of 1000000 values`);
    for (let o = 0; o < out.length; o++) out[o] = cnt[o] ? out[o] / cnt[o] : NaN;
    fs.writeFileSync(path.join(dir, `${name.slice(0, 11)}.f32`), Buffer.from(out.buffer));
  }
}
async function trentoIt(pts, cacheDir) {
  const dir = path.join(cacheDir, 'trento-lidar');
  fs.mkdirSync(dir, { recursive: true });
  const P = pts.map(([lon, lat]) => toUtm32(lon, lat));
  // All tiles, from the province's index (WFS), once.
  const indexFile = path.join(dir, 'index.json');
  if (!fs.existsSync(indexFile)) {
    const url = 'https://siat.provincia.tn.it/geoserver/wfs?service=WFS&version=1.0.0&request=GetFeature&typeName=stem:inqlid2014_dtm_asc&propertyName=n_tavola&outputFormat=application/json';
    const j = await (await fetch(url, { headers: UA })).json();
    fs.writeFileSync(indexFile, JSON.stringify(j.features.map((f) => f.properties.n_tavola)));
  }
  const known = new Set(JSON.parse(fs.readFileSync(indexFile, 'utf8')));
  const need = new Set();
  for (const p of P) { const n = tnName(Math.floor(p.e / TN_SIDE), Math.floor(p.n / TN_SIDE)); if (known.has(n) && !trentoTiles.has(n)) need.add(n); }
  const missing = [...need].filter((n) => !fs.existsSync(path.join(dir, `${n}.f32`)));
  // Twenty tiles (some 30 MB) a request, one request at a time: light on a public server.
  const batches = [];
  for (let k = 0; k < missing.length; k += 20) batches.push(missing.slice(k, k + 20));
  if (batches.length) console.log(`Trento LiDAR: ${missing.length} tiles to download`);
  for (const b of batches) { await trentoFetch(b, dir); console.log(`  ${b.length} tiles kept`); }
  for (const n of need) { const b = fs.readFileSync(path.join(dir, `${n}.f32`)); trentoTiles.set(n, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); }
  // Bilinear between cell centres, across the tiles' edges.
  const cell = (cx, cy) => {
    const tx = Math.floor(cx / TN_N), ty = Math.floor(cy / TN_N), g = trentoTiles.get(tnName(tx, ty));
    return g ? g[(TN_N - 1 - (cy - ty * TN_N)) * TN_N + (cx - tx * TN_N)] : NaN;
  };
  return Float64Array.from(P, (p) => {
    const fx = p.e / TN_CELL - 0.5, fy = p.n / TN_CELL - 0.5, c = Math.floor(fx), r = Math.floor(fy), tx = fx - c, ty = fy - r;
    let ws = 0, zs = 0;
    for (const [a, b, w] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]]) { const z = cell(c + a, r + b); if (Number.isFinite(z)) { ws += w; zs += z * w; } }
    return ws > 0.3 ? zs / ws : NaN;
  });
}

export const ROAD_HEIGHT_SOURCES = {
  'veneto-it': { name: 'Regione del Veneto DTM LIDAR 5M', credit: 'DTM LIDAR 5M © Regione del Veneto (IODL 2.0)', get: venetoIt, cache: 'tiles' },
  'lidarhd-fr': { name: 'IGN LiDAR HD terrain model', credit: 'LiDAR HD © IGN (Licence Ouverte 2.0)', get: ignWms('lidarhd-fr', 'IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93'), cache: 'tiles' },
  'rgealti-fr': { name: 'IGN RGE ALTI', credit: 'RGE ALTI © IGN (Licence Ouverte 2.0)', get: ignWms('rgealti-fr', 'ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES'), cache: 'tiles' },
  'swiss-05': { name: 'swissALTI3D 0.5 m', credit: 'swissALTI3D ©swisstopo', get: swissAlti(0.5), cache: 'tiles' },
  'swiss-2': { name: 'swissALTI3D 2 m', credit: 'swissALTI3D ©swisstopo', get: swissAlti(2), cache: 'tiles' },
  'tinitaly': { name: 'TINITALY 1.1 (10 m)', credit: 'TINITALY 1.1, INGV (CC BY 4.0)', get: wcsTiff('tinitaly', 'https://tinitaly.pi.ingv.it/TINItaly_1_1/wcs', 'TINItaly_1_1__tinitaly_dem', 0.02), cache: 'tiles' },
  'trento-it': { name: 'Provincia di Trento LiDAR DTM 2014/2018 (0.5 m)', credit: 'LiDAR DTM 2014/2018 © Provincia autonoma di Trento (CC BY 4.0)', get: trentoIt, cache: 'tiles' },
  'vic-10m': { name: 'Vicmap Elevation 10 m DEM', credit: 'Vicmap Elevation © State of Victoria (CC BY 4.0)', get: lercTiles('vic-10m', 'https://tiles-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_10m_DEM/ImageServer'), cache: 'tiles' },
  'wal-be': { name: 'SPW Wallonia lidar DTM 2021-2022 (0.5 m)', credit: 'Relief de la Wallonie, MNT 2021-2022 © SPW (CC BY 4.0)', get: mapServerIdentify('https://geoservices.wallonie.be/arcgis/rest/services/RELIEF/WALLONIE_MNT_2021_2022/MapServer'), cache: 'points' },
  'ahn-nl': { name: 'AHN DTM 0.5 m', credit: 'AHN, Rijkswaterstaat (CC0)', get: wcsTiff('ahn-nl', 'https://service.pdok.nl/rws/ahn/wcs/v1_0', 'dtm_05m'), cache: 'tiles' },
  'ea-uk': { name: 'Environment Agency LiDAR composite DTM 1 m', credit: 'Environment Agency LiDAR, © Environment Agency (Open Government Licence v3.0)', get: wcsTiff('ea-uk', 'https://environment.data.gov.uk/spatialdata/lidar-composite-digital-terrain-model-dtm-1m/wcs', '13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m'), cache: 'tiles' },
  'ign-fr': { name: 'IGN RGE ALTI 1 m', credit: 'IGN RGE ALTI (Licence Ouverte 2.0)', get: ignFr, cache: 'points' },
  'ign-fr-grid': { name: 'IGN RGE ALTI 1 m, tiles', credit: 'IGN RGE ALTI (Licence Ouverte 2.0)', get: ignFrGrid, cache: 'tiles' },
  'ign-fr-2m': { name: 'IGN RGE ALTI 1 m, read at 2 m', credit: 'IGN RGE ALTI (Licence Ouverte 2.0)', get: ignFr2m, cache: 'tiles' },
  'ign-fr-hd': { name: 'IGN LiDAR HD ground model', credit: 'IGN LiDAR HD (Licence Ouverte 2.0)', get: ignFrHd, cache: 'tiles' },
  'rl-it': { name: 'Regione Lombardia DTM 5x5', credit: 'DTM 5x5 © Regione Lombardia', get: imageServer('https://www.cartografia.servizirl.it/arcgis2/rest/services/BaseMap/DTM5_RL_img/ImageServer'), cache: 'points' },
  'usgs-3dep': { name: 'USGS 3DEP (1 m where flown)', credit: 'USGS 3D Elevation Program (public domain)', get: imageServer('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer'), cache: 'points' },
  veneto: { name: 'Regione del Veneto DTM LIDAR 5 m', credit: 'DTM LIDAR 5M © Regione del Veneto (IODL 2.0)', get: venetoLidar, cache: 'tiles' },
  'ign-es': { name: 'IGN-ES MDT05 5 m', credit: 'MDT05 © Instituto Geográfico Nacional (CC BY 4.0)', get: ignEs, cache: 'tiles' },
};

// `provider` may be a list (a route across a border): each later source fills the points the
// earlier ones have no data for.
export async function roadHeights(provider, pts, cacheDir) {
  const list = Array.isArray(provider) ? provider : [provider];
  const out = new Float64Array(pts.length).fill(NaN);
  for (const p of list) {
    const src = ROAD_HEIGHT_SOURCES[p];
    if (!src) throw new Error(`unknown lidar source ${p}`);
    const need = [];
    for (let i = 0; i < pts.length; i++) if (!Number.isFinite(out[i])) need.push(i);
    if (!need.length) break;
    const z = await src.get(need.map((i) => pts[i]), cacheDir);
    need.forEach((i, k) => { out[i] = z[k]; });
  }
  return out;
}
