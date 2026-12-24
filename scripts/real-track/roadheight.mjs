// Road heights from national high-resolution terrain models, for real routes (`lidar` in a
// routes.mjs config). The 30 m Terrain Tiles mix a lake, a cliff or the far side of a hairpin
// into a road; these models are 1-5 m and the road's own ground. Bare earth: bridges and tunnels
// are carried straight by the caller.
//
//   ign-fr  IGN RGE ALTI (1 m), Géoplateforme altimetry service, points. Licence Ouverte 2.0.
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
//   vic-10m Vicmap Elevation 10 m DEM (Victoria), the state's tiled ImageServer (LERC tiles,
//           level 15, ~4.8 m pixels), cached in data/dem-cache/vic-10m. CC BY 4.0. Needs the
//           `lerc` decoder package (devDependency). The 30 m tiles read the forest canopy on the
//           Dandenongs, up to 37 m above the road.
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
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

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
  const { ncols: w, nrows: h, xllcorner: x0, yllcorner: y0, cellsize: cs } = head;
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

// Latitude/longitude (ETRS89) to the Veneto's "Fuso 12". The scale is 1.0: with the usual UTM
// 0.9996 everything lands about 2 km too far south (found on Tre Cime, Nov 2026).
function toFuso12(lon, lat) {
  const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), EP2 = E2 / (1 - E2);
  const phi = (lat * Math.PI) / 180, l = ((lon - 12) * Math.PI) / 180;
  const s = Math.sin(phi), c = Math.cos(phi), t = Math.tan(phi), N = A / Math.sqrt(1 - E2 * s * s);
  const T = t * t, C = EP2 * c * c, a = l * c, e4 = E2 * E2, e6 = e4 * E2;
  const M = A * ((1 - E2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi - ((3 * E2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi)
    + ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) - ((35 * e6) / 3072) * Math.sin(6 * phi));
  return {
    e: 3000000 + N * (a + ((1 - T + C) * a ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * EP2) * a ** 5) / 120),
    n: M + N * t * ((a * a) / 2 + ((5 - T + 9 * C + 4 * C * C) * a ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * EP2) * a ** 6) / 720),
  };
}

/** The first file in a zip archive (the tiles hold one .asc each). */
function unzipFirst(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error('not a zip file');
  const dir = buf.readUInt32LE(end + 16);
  const method = buf.readUInt16LE(dir + 10), size = buf.readUInt32LE(dir + 20), at = buf.readUInt32LE(dir + 42);
  const from = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28);
  const raw = buf.subarray(from, from + size);
  return method === 0 ? raw : zlib.inflateRawSync(raw);
}

const venetoTiles = new Map();
async function venetoIt(pts, cacheDir) {
  const dir = path.join(cacheDir, 'veneto-lidar5');
  fs.mkdirSync(dir, { recursive: true });
  const index = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data/veneto-lidar5-tiles.json');
  const { tiles } = JSON.parse(fs.readFileSync(index, 'utf8'));
  const load = async ([id, name]) => {
    if (venetoTiles.has(name)) return venetoTiles.get(name);
    const file = path.join(dir, `${name}.asc`);
    if (!fs.existsSync(file)) {
      let asc = null;
      for (let k = 0; k < 6 && !asc; k++) {
        try {
          const r = await fetch(`https://idt2.regione.veneto.it/idt/download/layerDownload/downloadDtmLidar5?dataDtmLidarId=${id}`, { headers: UA });
          const text = r.ok ? unzipFirst(Buffer.from(await r.arrayBuffer())).toString('latin1') : '';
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
    venetoTiles.set(name, g);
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
    const text = unzipFirst(inner).toString('latin1');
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
  'trento-it': { name: 'Provincia di Trento LiDAR DTM 2014/2018 (0.5 m)', credit: 'LiDAR DTM 2014/2018 © Provincia autonoma di Trento (CC BY 4.0)', get: trentoIt, cache: 'tiles' },
  'tinitaly': { name: 'TINITALY 1.1 (10 m)', credit: 'TINITALY 1.1, INGV (CC BY 4.0)', get: wcsTiff('tinitaly', 'https://tinitaly.pi.ingv.it/TINItaly_1_1/wcs', 'TINItaly_1_1__tinitaly_dem', 0.02), cache: 'tiles' },
  'veneto-it': { name: 'Regione del Veneto DTM LIDAR 5M', credit: 'DTM LIDAR 5M © Regione del Veneto (IODL 2.0)', get: venetoIt, cache: 'tiles' },
  'vic-10m': { name: 'Vicmap Elevation 10 m DEM', credit: 'Vicmap Elevation © State of Victoria (CC BY 4.0)', get: lercTiles('vic-10m', 'https://tiles-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_10m_DEM/ImageServer'), cache: 'tiles' },
  'wal-be': { name: 'SPW Wallonia lidar DTM 2021-2022 (0.5 m)', credit: 'Relief de la Wallonie, MNT 2021-2022 © SPW (CC BY 4.0)', get: mapServerIdentify('https://geoservices.wallonie.be/arcgis/rest/services/RELIEF/WALLONIE_MNT_2021_2022/MapServer'), cache: 'points' },
  'ahn-nl': { name: 'AHN DTM 0.5 m', credit: 'AHN, Rijkswaterstaat (CC0)', get: wcsTiff('ahn-nl', 'https://service.pdok.nl/rws/ahn/wcs/v1_0', 'dtm_05m'), cache: 'tiles' },
  'ea-uk': { name: 'Environment Agency LiDAR composite DTM 1 m', credit: 'Environment Agency LiDAR, © Environment Agency (Open Government Licence v3.0)', get: wcsTiff('ea-uk', 'https://environment.data.gov.uk/spatialdata/lidar-composite-digital-terrain-model-dtm-1m/wcs', '13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m'), cache: 'tiles' },
  'ign-fr': { name: 'IGN RGE ALTI 1 m', credit: 'IGN RGE ALTI (Licence Ouverte 2.0)', get: ignFr, cache: 'points' },
  'ign-fr-hd': { name: 'IGN LiDAR HD ground model', credit: 'IGN LiDAR HD (Licence Ouverte 2.0)', get: ignFrHd, cache: 'tiles' },
  'rl-it': { name: 'Regione Lombardia DTM 5x5', credit: 'DTM 5x5 © Regione Lombardia', get: imageServer('https://www.cartografia.servizirl.it/arcgis2/rest/services/BaseMap/DTM5_RL_img/ImageServer'), cache: 'points' },
  'usgs-3dep': { name: 'USGS 3DEP (1 m where flown)', credit: 'USGS 3D Elevation Program (public domain)', get: imageServer('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer'), cache: 'points' },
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
