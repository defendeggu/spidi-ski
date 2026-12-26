#!/usr/bin/env node
/**
 * Real pistes (concept M9): line from OpenStreetMap + open terrain model → shared/src/tracks/geo/<id>.ts
 * with the control points of the spline, the OSM line for the check and a coarse height field of the
 * surroundings. Widths, banking, jumps and gates are written by hand in shared/src/tracks/<id>.ts.
 *
 *   node scripts/import-track.mjs            all pistes
 *   node scripts/import-track.mjs streif     only this one
 *
 * Runs on the developer's machine only; the game itself never loads anything from the internet.
 * Local coordinates: x = east, z = south, in metres from the start; y = metres above sea level.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const AGENT = 'ski-track-import/1.0';
const TIMEOUT_MS = 45_000;

/** OSM ways in riding order; `top`/`bottom`: heights of the start and the finish of the race, the line is cut there (m a.s.l.);
 * `tail`: race line [lat, lon] that leaves the ways at its first point, `tailSource`: where it comes from; `lift`: way of a chair lift that crosses the piste. */
const PISTES = {
  streif: { ways: [1037424943, 229220048, 956695993, 229220044, 229220049, 183009202, 1472105874, 956695997, 320430167, 547439924], bottom: 805, heights: 'tirol', surroundings: true },
  lauberhorn: { ways: [52331677, 670568315, 670568314], bottom: 1287, heights: 'swisstopo' },
  chuenisbaergli: {
    ways: [1485484361, 475945568], bottom: 1310, heights: 'swisstopo', surroundings: true, lift: 148806183,
    // the map shows the way round for tourists; measured on a photo of the race with a camera fitted to the houses
    tail: [[46.480701, 7.554079], [46.480899, 7.554157], [46.481061, 7.554313], [46.48116, 7.554534], [46.481196, 7.554834], [46.481187, 7.555159], [46.481151, 7.555537], [46.481115, 7.555967], [46.481079, 7.556787], [46.48107, 7.557243], [46.481061, 7.557568]],
    tailSource: 'Schluss nach einem Foto des Rennens eingemessen',
  },
  'beaver-creek': {
    ways: [779439402], top: 3478, bottom: 2730, heights: 'usgs', surroundings: true,
    // the start house stands at 3483 m: the ground below its ramp; above it lies the exit of the lift
    // below the Flyway the race leaves the trails of the map: measured on the course map of the organiser, fitted
    // to the lifts and to the edge of the forest on the aerial image of the USGS
    tail: [[39.568012, -106.509983], [39.568153, -106.51012], [39.568324, -106.510193], [39.568493, -106.510275], [39.568655, -106.510377], [39.56882, -106.510468], [39.568985, -106.510563], [39.569148, -106.510663], [39.569314, -106.510754], [39.569485, -106.510823], [39.569661, -106.510875], [39.569833, -106.510943], [39.569989, -106.511057], [39.570131, -106.511202], [39.570279, -106.511333], [39.570447, -106.511416], [39.570625, -106.511452], [39.570805, -106.511461], [39.570983, -106.511486], [39.571162, -106.511517], [39.571338, -106.511562], [39.571487, -106.511689], [39.571584, -106.511884], [39.571645, -106.512103], [39.571699, -106.512325], [39.571771, -106.512538], [39.571885, -106.512717], [39.572039, -106.512836], [39.572209, -106.512913], [39.572378, -106.512993], [39.57254, -106.513095], [39.572694, -106.513215], [39.572838, -106.513354], [39.572978, -106.513502], [39.573132, -106.51362], [39.573309, -106.513652], [39.573483, -106.513594], [39.573659, -106.513548], [39.573833, -106.513594], [39.573984, -106.513721], [39.57411, -106.513887], [39.574223, -106.514067], [39.574339, -106.514246], [39.574469, -106.514407], [39.574621, -106.51453], [39.574792, -106.514602], [39.57497, -106.51464], [39.575144, -106.514694], [39.575276, -106.514846], [39.575335, -106.515065], [39.575372, -106.515292], [39.575444, -106.515505], [39.575564, -106.515677], [39.575712, -106.515809], [39.57587, -106.51592], [39.576024, -106.516041], [39.576155, -106.516199], [39.576232, -106.516408], [39.576251, -106.516639], [39.576238, -106.516871], [39.576199, -106.517098], [39.576133, -106.517314], [39.576055, -106.517524], [39.576021, -106.51775], [39.576082, -106.517967], [39.5762, -106.518142], [39.576336, -106.518295], [39.576459, -106.518464], [39.576568, -106.51865], [39.576685, -106.518826], [39.576774, -106.519028], [39.576831, -106.519248], [39.576895, -106.519465], [39.576981, -106.51967], [39.577089, -106.519856], [39.577222, -106.520012], [39.577378, -106.520128], [39.577545, -106.520214], [39.577716, -106.520288], [39.577877, -106.520392], [39.57804, -106.520491], [39.578208, -106.520576], [39.578382, -106.520633], [39.578561, -106.520661], [39.578741, -106.52068], [39.578918, -106.52072], [39.579087, -106.5208], [39.579253, -106.52089], [39.579423, -106.520964], [39.579588, -106.52106], [39.579743, -106.521178], [39.579885, -106.52132], [39.580013, -106.521483], [39.580129, -106.521661], [39.580246, -106.521838], [39.580391, -106.521975], [39.580565, -106.522026], [39.580745, -106.522009], [39.580923, -106.521974], [39.581101, -106.521986], [39.581263, -106.522086], [39.581401, -106.522235], [39.581541, -106.522382], [39.5817, -106.52249], [39.581873, -106.522553], [39.582051, -106.522584], [39.582231, -106.522607], [39.582404, -106.522667], [39.582549, -106.522801], [39.58266, -106.522984], [39.582757, -106.523181], [39.582859, -106.523372], [39.582983, -106.523541], [39.583131, -106.523674], [39.583291, -106.523778], [39.583455, -106.523874], [39.58362, -106.52397], [39.583784, -106.524066], [39.583948, -106.524161]],
    tailSource: 'unterhalb des Flyway nach dem Streckenplan des Veranstalters eingemessen',
  },
};
const SOURCES = {
  tirol: 'Land Tirol, Geländemodell 5 m (CC BY 4.0)',
  swisstopo: 'swisstopo, swissALTI3D',
  usgs: 'USGS 3DEP (Public Domain)',
};

/** distance of the samples along the line, smoothing (sigma) of its heights (m) */
const STEP = 5, SMOOTH_HEIGHT = 14;
/** the piste stays this close to the line on the map (m) */
const TOLERANCE = 3.9;
/** distance of the control points of the spline (m) */
const KNOTS = 15;
/** run-out behind the finish line, RACE.finishBeforeEnd plus a little (m), and its grade */
const RUNOUT = 35, RUNOUT_GRADE = 0.03;
/** height field: cell size and how far it reaches beyond the line (m) */
const CELL = 30, MARGIN = 240;
/** `surroundings`: forest as a grid of this cell size, houses; both up to this far from the line (m) */
const WOOD_CELL = 10, WOOD_REACH = 150;
/** two ways may lie this far apart (m) */
const MAX_GAP = 90;

// ---------------------------------------------------------------- requests

async function get(url, body) {
  for (let n = 1; ; n++) {
    try {
      const res = await fetch(url, { method: body ? 'POST' : 'GET', body: body && String(body), headers: { 'user-agent': AGENT, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return res;
    } catch (e) {
      if (n >= 3) throw new Error(`${new URL(url).host}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 5000 * n));
    }
  }
}

/** all ways in one request: the server is shared by many and refuses several at a time */
async function osmWays(ids) {
  const res = await get('https://overpass-api.de/api/interpreter', new URLSearchParams({ data: `[out:json][timeout:40];way(id:${ids.join(',')});out geom;` }));
  const { elements } = await res.json();
  return new Map(elements.map((e) => [e.id, e.geometry.map((p) => [p.lat, p.lon])]));
}

/** Forests and buildings of a map section, as lists of rings (or pieces of rings). */
async function osmSurroundings([s, w, n, e]) {
  const box = `(${[s, w, n, e].map((v) => v.toFixed(5)).join(',')})`;
  const res = await get('https://overpass-api.de/api/interpreter', new URLSearchParams({ data: `[out:json][timeout:40];(way${box}[landuse=forest];rel${box}[landuse=forest];way${box}[natural=wood];rel${box}[natural=wood];way${box}[building];);out geom;` }));
  const { elements } = await res.json(), rings = (x) => (x.members ?? [x]).filter((m) => m.geometry).map((m) => m.geometry.map((p) => [p.lat, p.lon]));
  return { woods: elements.filter((x) => !x.tags.building).map(rings), houses: elements.filter((x) => x.tags.building).map((x) => rings(x)[0]) };
}

/** Even-odd rule over all pieces of the border: works for holes and for rings cut into several ways. */
function inside(rings, x, z) {
  let odd = false;
  for (const r of rings) for (let i = 1; i < r.length; i++) {
    const [ax, az] = r[i - 1], [bx, bz] = r[i];
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) odd = !odd;
  }
  return odd;
}

/** Forest and houses beside the line in local coordinates, as text for the data file. */
async function surroundings(line, at0) {
  const xs = line.map((p) => p[0]), zs = line.map((p) => p[1]);
  const x0 = Math.floor(Math.min(...xs) - WOOD_REACH), z0 = Math.floor(Math.min(...zs) - WOOD_REACH), x1 = Math.max(...xs) + WOOD_REACH, z1 = Math.max(...zs) + WOOD_REACH;
  const [n, w] = at0.from([x0, z0]), [s, e] = at0.from([x1, z1]);
  const map = await osmSurroundings([s, w, n, e]);
  const woods = map.woods.map((rings) => rings.map((r) => r.map(at0.to)));
  const nx = Math.ceil((x1 - x0) / WOOD_CELL / 4) * 4, nz = Math.ceil((z1 - z0) / WOOD_CELL);
  const near = (x, z, room) => line.some((p) => dist(p, [x, z]) < room);
  const rows = Array.from({ length: nz }, (_, j) => {
    const bits = Array.from({ length: nx }, (_, i) => {
      const x = x0 + (i + 0.5) * WOOD_CELL, z = z0 + (j + 0.5) * WOOD_CELL;
      return near(x, z, WOOD_REACH) && woods.some((r) => inside(r, x, z)) ? 1 : 0;
    });
    return chunks(bits, 4).map((b) => parseInt(b.join(''), 2).toString(16)).join('');
  });
  // a house as a rectangle along its longest wall
  const houses = map.houses.map((ring) => {
    const p = ring.map(at0.to), walls = p.slice(1).map((b, i) => [b[0] - p[i][0], b[1] - p[i][1]]);
    const long = walls.reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a)), a = Math.atan2(long[1], long[0]), c = Math.cos(a), d = Math.sin(a);
    const u = p.map(([x, z]) => x * c + z * d), v = p.map(([x, z]) => -x * d + z * c);
    const mu = (Math.min(...u) + Math.max(...u)) / 2, mv = (Math.min(...v) + Math.max(...v)) / 2;
    return [mu * c - mv * d, mu * d + mv * c, Math.max(...u) - Math.min(...u), Math.max(...v) - Math.min(...v), a];
  }).filter(([x, z, l, b]) => near(x, z, WOOD_REACH) && l * b > 25);
  return `
  woods: { x0: ${x0}, z0: ${z0}, cell: ${WOOD_CELL}, rows: [
${chunks(rows.map((r) => `'${r}'`), 4).map((r) => `    ${r.join(', ')},`).join('\n')}
  ] },
  houses: [
${houses.map((h) => `    [${h.slice(0, 4).map(r1).join(', ')}, ${h[4].toFixed(2)}],`).join('\n')}
  ],`;
}

/** WGS84 → LV95 (approximate formula of swisstopo, better than 1 m) */
function lv95([lat, lon]) {
  const p = (lat * 3600 - 169028.66) / 10000, l = (lon * 3600 - 26782.5) / 10000;
  return [
    2600072.37 + 211455.93 * l - 10938.51 * l * p - 0.36 * l * p * p - 44.54 * l ** 3,
    1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3,
  ];
}

const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));

/** Requests a few parts at a time, results in order. */
async function parts(list, n, load) {
  const out = [];
  for (const group of chunks(chunks(list, n), 4)) out.push(...(await Promise.all(group.map(load))).flat());
  return out;
}

/** Heights of points [lat, lon] from the terrain models (bare ground, no trees). */
const HEIGHTS = {
  swisstopo: (points) =>
    parts(points, 400, async (part) => {
      const en = part.map(lv95);
      const body = new URLSearchParams({ geom: JSON.stringify({ type: 'LineString', coordinates: en }), sr: '2056', nb_points: String(part.length), distinct_points: 'true' });
      const rows = await (await get('https://api3.geo.admin.ch/rest/services/profile.json', body)).json();
      // the answer holds more points than asked for: take the ones in order that lie on ours
      let k = 0;
      return en.map(([e, n]) => {
        while (k < rows.length && Math.hypot(rows[k].easting - e, rows[k].northing - n) > 0.6) k++;
        if (k >= rows.length) throw new Error('swisstopo: Punkt fehlt in der Antwort');
        return rows[k].alts.COMB;
      });
    }),
  usgs: (points) => raster(points, 86000, ([w, s, e, n], width, height) => `https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?${new URLSearchParams({
    bbox: [w, s, e, n].join(','), bboxSR: '4326', imageSR: '4326', size: `${width},${height}`, format: 'tiff', pixelType: 'F32', interpolation: 'RSP_BilinearInterpolation', compression: 'None', f: 'image',
    // otherwise the server stretches the box to the shape of the image and the heights lie in the wrong place
    adjustAspectRatio: 'false',
  })}`),
  tirol: (points) => raster(points, 75300, (box, width, height) => `https://gis.tirol.gv.at/arcgis/services/Service_Public/terrain/MapServer/WCSServer?${new URLSearchParams({
    SERVICE: 'WCS', REQUEST: 'GetCoverage', VERSION: '1.0.0', COVERAGE: '1', CRS: 'EPSG:4326', BBOX: box.join(','), WIDTH: String(width), HEIGHT: String(height), FORMAT: 'GeoTIFF',
  })}`),
};

/** One GeoTIFF with 5 m per pixel around all points, bilinear in between. `perDegree`: metres per degree of longitude. */
async function raster(points, perDegree, url) {
  const lat = points.map((p) => p[0]), lon = points.map((p) => p[1]), pad = 0.0004;
  const box = [Math.min(...lon) - pad, Math.min(...lat) - pad, Math.max(...lon) + pad, Math.max(...lat) + pad];
  const res = await get(url(box, Math.round(((box[2] - box[0]) * perDegree) / 5), Math.round(((box[3] - box[1]) * 111200) / 5)));
  const grid = readTiff(new DataView(await res.arrayBuffer()));
  return points.map(([la, lo]) => {
    const x = ((lo - box[0]) / (box[2] - box[0])) * grid.w - 0.5, y = ((box[3] - la) / (box[3] - box[1])) * grid.h - 0.5;
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
    return (grid.at(i, j) * (1 - u) + grid.at(i + 1, j) * u) * (1 - v) + (grid.at(i, j + 1) * (1 - u) + grid.at(i + 1, j + 1) * u) * v;
  });
}

/** Uncompressed 32 bit float GeoTIFF, in strips or tiles. */
function readTiff(d) {
  const le = d.getUint16(0) === 0x4949;
  const tags = new Map(), ifd = d.getUint32(4, le);
  for (let k = 0; k < d.getUint16(ifd, le); k++) {
    const at = ifd + 2 + k * 12, type = d.getUint16(at + 2, le), n = d.getUint32(at + 4, le);
    if (type !== 3 && type !== 4) continue;
    const size = type === 3 ? 2 : 4, from = n * size <= 4 ? at + 8 : d.getUint32(at + 8, le);
    tags.set(d.getUint16(at, le), Array.from({ length: n }, (_, i) => (type === 3 ? d.getUint16(from + i * size, le) : d.getUint32(from + i * size, le))));
  }
  const one = (t, or) => tags.get(t)?.[0] ?? or;
  if (one(259, 1) !== 1 || one(258) !== 32 || one(339) !== 3) throw new Error('GeoTIFF: nur unkomprimierte 32-Bit-Werte');
  const w = one(256), h = one(257), tw = one(322, w), th = one(323, one(278, h));
  const offsets = tags.get(324) ?? tags.get(273), across = Math.ceil(w / tw);
  const at = (i, j) => {
    const v = d.getFloat32(offsets[Math.floor(j / th) * across + Math.floor(i / tw)] + ((j % th) * tw + (i % tw)) * 4, le);
    if (!(v > 0 && v < 9000)) throw new Error(`GeoTIFF: kein Höhenwert bei ${i}/${j}`);
    return v;
  };
  return { w, h, at };
}

// ---------------------------------------------------------------- the line

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** metres per degree on the WGS84 ellipsoid */
function projection([lat0, lon0]) {
  const f = (lat0 * Math.PI) / 180;
  const ky = 111132.954 - 559.822 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f);
  const kx = 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) + 0.118 * Math.cos(5 * f);
  return { to: ([lat, lon]) => [(lon - lon0) * kx, (lat0 - lat) * ky], from: ([x, z]) => [lat0 - z / ky, lon0 + x / kx] };
}

/** Joins the ways: a way that starts beside the line so far leaves it there (Flyway → Golden Eagle). */
function join(ways) {
  let line = [...ways[0]];
  for (const way of ways.slice(1)) {
    let k = 0;
    line.forEach((p, i) => dist(p, way[0]) < dist(line[k], way[0]) && (k = i));
    if (dist(line[k], way[0]) > MAX_GAP) throw new Error(`Lücke von ${dist(line[k], way[0]).toFixed(0)} m zwischen zwei Wegen`);
    line = [...line.slice(0, k + 1), ...way];
  }
  return line.filter((p, i) => i === 0 || dist(p, line[i - 1]) > 0.5);
}

function resample(line, step) {
  const acc = [0];
  for (let i = 1; i < line.length; i++) acc.push(acc[i - 1] + dist(line[i], line[i - 1]));
  const total = acc.at(-1), n = Math.round(total / step), out = [];
  let j = 0;
  for (let i = 0; i <= n; i++) {
    const s = (total * i) / n;
    while (j < line.length - 2 && acc[j + 1] < s) j++;
    const u = (s - acc[j]) / (acc[j + 1] - acc[j]);
    out.push(line[j].map((v, c) => v + (line[j + 1][c] - v) * u));
  }
  return out;
}

/** Gaussian; near the ends the window shrinks, so first and last value stay. */
function smooth(values, sigma) {
  const s = sigma / STEP;
  return values.map((v, i) => {
    const r = Math.min(Math.ceil(3 * s), i, values.length - 1 - i);
    let sum = v.map(() => 0), w = 0;
    for (let k = -r; k <= r; k++) {
      const g = Math.exp((-k * k) / (2 * s * s));
      sum = sum.map((x, c) => x + values[i + k][c] * g);
      w += g;
    }
    return sum.map((x) => x / w);
  });
}

/** Nearest point on the line on the map, looked for around sample i. */
function nearest(line, i, q) {
  let best = null, off = Infinity, at = 0;
  for (let k = Math.max(1, i - 5); k <= Math.min(line.length - 1, i + 6); k++) {
    const a = line[k - 1], b = line[k], dx = b[0] - a[0], dz = b[1] - a[1];
    const u = Math.min(1, Math.max(0, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / (dx * dx + dz * dz)));
    const p = [a[0] + dx * u, a[1] + dz * u], d = dist(p, q);
    if (d < off) [best, off, at] = [p, d, k];
  }
  return { p: best, off, at };
}

/**
 * Bends the line like a thin rod: as little curvature as possible within TOLERANCE of the line on the map.
 * Tight bends count more (up to STIFF times), so the rod spreads them instead of folding at one point.
 */
function relax(line) {
  const n = line.length, STIFF = 10, WIDE = 60, bend0 = (STEP * STEP) / WIDE, rate = 0.055 / STIFF;
  const p = line.map((v) => [...v]), force = line.map(() => [0, 0]);
  for (let round = 0; round < 30000; round++) {
    for (let i = 1; i < n - 1; i++) {
      const c = [0, 1].map((k) => p[i - 1][k] - 2 * p[i][k] + p[i + 1][k]);
      const w = Math.min(STIFF, 1 + ((c[0] ** 2 + c[1] ** 2) / bend0 ** 2) * 3);
      force[i][0] = c[0] * w;
      force[i][1] = c[1] * w;
    }
    for (let i = 1; i < n - 1; i++) for (const k of [0, 1]) p[i][k] -= rate * (force[i - 1][k] - 2 * force[i][k] + force[i + 1][k]);
    if (round % 5) continue;
    // both ways: the rod near the line, and every point of the line near the rod (it must not cut corners)
    for (let i = 1; i < n - 1; i++) {
      const { p: q, off } = nearest(line, i, p[i]);
      if (off > TOLERANCE) for (const k of [0, 1]) p[i][k] = q[k] + ((p[i][k] - q[k]) * TOLERANCE) / off;
    }
    for (let i = 1; i < n - 1; i++) {
      const { p: q, off, at } = nearest(p, i, line[i]);
      if (off > TOLERANCE) for (const m of [at - 1, at]) if (m > 0 && m < n - 1) for (const k of [0, 1]) p[m][k] += (line[i][k] - q[k]) * (1 - TOLERANCE / off);
    }
  }
  return resample(p, STEP);
}

const r1 = (v) => Math.round(v * 10) / 10;

async function importPiste(id, geo) {
  const { ways, heights, top = Infinity, bottom = 0, surroundings: around, tail, tailSource, lift } = PISTES[id];
  const missing = [...ways, ...(lift ? [lift] : [])].filter((w) => !geo.has(w));
  if (missing.length) throw new Error(`Wege fehlen in OSM: ${missing.join(', ')}`);
  const at = projection(geo.get(ways[0])[0]);
  const joined = join([...ways.map((w) => geo.get(w)), ...(tail ? [tail] : [])].map((w) => w.map(at.to)));
  const whole = resample(joined, STEP), raw = await HEIGHTS[heights](whole.map(at.from));
  const first = Math.max(0, raw.findIndex((h) => h <= top)), last = raw.findIndex((h) => h < bottom);
  const cut = whole.slice(first, last < 0 ? undefined : last);
  // the start becomes the origin
  const at0 = projection(at.from(cut[0]));
  const line = cut.map((p) => at0.to(at.from(p)));
  const mid = relax(line);
  const height = await HEIGHTS[heights](mid.map(at0.from));
  const y = smooth(height.map((h) => [h]), SMOOTH_HEIGHT).map(([h]) => h);
  // a race piste never climbs: hollows of the raw ground are filled
  for (let i = 1; i < y.length; i++) y[i] = Math.min(y[i], y[i - 1] - 0.02 * STEP);
  const every = Math.max(1, Math.round((mid.length - 1) / Math.round(((mid.length - 1) * STEP) / KNOTS)));
  const spline = [];
  for (let i = 0; i < mid.length - 1 - every / 2; i += every) spline.push([mid[i][0], y[i], mid[i][1]]);
  const end = mid.at(-1), before = mid.at(-5), l = dist(end, before);
  spline.push([end[0], y.at(-1), end[1]]);
  spline.push([end[0] + ((end[0] - before[0]) / l) * RUNOUT, y.at(-1) - RUNOUT * RUNOUT_GRADE, end[1] + ((end[1] - before[1]) / l) * RUNOUT]);

  const xs = spline.map((p) => p[0]), zs = spline.map((p) => p[2]);
  const x0 = Math.floor(Math.min(...xs) - MARGIN), z0 = Math.floor(Math.min(...zs) - MARGIN);
  const nx = Math.ceil((Math.max(...xs) + MARGIN - x0) / CELL) + 1, nz = Math.ceil((Math.max(...zs) + MARGIN - z0) / CELL) + 1;
  const cells = Array.from({ length: nx * nz }, (_, k) => at0.from([x0 + (k % nx) * CELL, z0 + Math.floor(k / nx) * CELL]));
  const h = (await HEIGHTS[heights](cells)).map((v) => Math.round(v));
  if ([...h, ...height].some((v) => !Number.isFinite(v))) throw new Error('Höhenwerte fehlen');

  const beside = (around ? await surroundings(line, at0) : '') + (lift ? `\n  lift: [${geo.get(lift).map((p) => `[${at0.to(p).map(r1).join(', ')}]`).join(', ')}],` : '');
  const len = mid.reduce((sum, p, i) => sum + (i ? dist(p, mid[i - 1]) : 0), 0);
  const rows = chunks(h, nx).map((row) => `    ${row.join(',')},`).join('\n');
  writeFileSync(fileURLToPath(new URL(`../shared/src/tracks/geo/${id}.ts`, import.meta.url)), `// Erzeugt von scripts/import-track.mjs, nicht von Hand ändern.
// Linie: © OpenStreetMap-Mitwirkende (ODbL 1.0), Wege ${ways.join(', ')}${tail ? `; ${tailSource}` : ''}
// Höhen: ${SOURCES[heights]}
import type { GeoData } from '../../trackSchema';

export const geo: GeoData = {
  start: ${r1(height[0])},
  finish: ${r1(height.at(-1))},
  spline: [
${spline.map((p) => `    [${p.map(r1).join(', ')}],`).join('\n')}
  ],
  line: [
${chunks(line.filter((_, i) => i % 2 === 0 || i === line.length - 1).map((p) => `[${p.map(r1).join(', ')}]`), 8).map((r) => `    ${r.join(', ')},`).join('\n')}
  ],
  // prettier-ignore
  terrain: { x0: ${x0}, z0: ${z0}, cell: ${CELL}, nx: ${nx}, nz: ${nz}, h: [
${rows}
  ] },${beside}
};
`);
  console.log(`${id}: ${len.toFixed(0)} m, ${height[0].toFixed(0)} → ${height.at(-1).toFixed(0)} m ü. M., ${spline.length} Punkte, Gelände ${nx} × ${nz}`);
}

const wanted = process.argv.slice(2);
const unknown = wanted.filter((id) => !PISTES[id]);
if (unknown.length) {
  console.error(`Unbekannt: ${unknown.join(', ')}. Möglich: ${Object.keys(PISTES).join(', ')}`);
  process.exit(1);
}
const ids = wanted.length ? wanted : Object.keys(PISTES);
const osm = await osmWays(ids.flatMap((id) => [...PISTES[id].ways, ...(PISTES[id].lift ? [PISTES[id].lift] : [])]));
const done = await Promise.allSettled(ids.map((id) => importPiste(id, osm).catch((e) => Promise.reject(new Error(`${id}: ${e.message}`)))));
for (const d of done) if (d.status === 'rejected') {
  console.error(d.reason.message);
  process.exitCode = 1;
}
