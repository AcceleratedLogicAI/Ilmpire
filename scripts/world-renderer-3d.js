/* @3d-begin */
/* Ilmpire shared terrain, obstacles and collision.
   The 3D renderer and the game rules read the SAME data from here, so what you
   see is what you collide with. Everything is deterministic (no Math.random) so
   every browser, and every multiplayer client, builds the identical world. */
(function (root) {
  'use strict';

  const I = root.Ilmpire;
  if (!I || !I.World) return;

  const BLOCK = 60;
  const STEP = 30;
  const MAX_STEP_HEIGHT = 38;
  const MAX_STEPS = 16;
  const LIMIT = (I.CONFIG && I.CONFIG.worldLimit) || 6800;
  const WATER = new Set(['river', 'creek', 'lake', 'oasis', 'ice']);
  const STRUCTURE_RADII = Object.freeze({
    wall: 42, tower: 40, watchpost: 38, beacon: 34, hq: 58,
    hospital: 52, forge: 52, depot: 52, workshop: 52,
    collector: 48, archery: 48, shrine: 40,
  });
  const STRUCTURE_HALF = Object.freeze({
    wall: [55, 30], tower: [48, 48], watchpost: [43, 43], beacon: [40, 40],
    hq: [66, 56], hospital: [60, 50], forge: [63, 55], depot: [60, 50],
    workshop: [60, 50], collector: [60, 50], archery: [55, 45], shrine: [30, 30],
  });
  // Off the district roads and resource groves: real sheer rock faces to route around.
  const MESAS = Object.freeze([
    { x: -3600, z: -3600, radius: 190, rise: 100 },
    { x: -3500, z: 3500, radius: 190, rise: 100 },
    { x: 3500, z: 3500, radius: 190, rise: 115 },
    { x: 3900, z: -3300, radius: 190, rise: 105 },
    { x: -1200, z: -1200, radius: 155, rise: 80 },
  ]);

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const hash = (x, z) => {
    const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const flat = (d, a, b) => 1 - smooth(clamp((d - a) / (b - a), 0, 1));
  const keyOf = (bx, bz) => bx * 100003 + bz;
  const finite = (n) => typeof n === 'number' && Number.isFinite(n);

  const makeState = (world = null) => ({
    world,
    nodesRef: null,
    enemiesRef: null,
    zoneBlocks: new Set(),
    spawnZones: [],
    sites: [],
    siteKeys: null,
    padMemory: new Map(),
    clears: [],
    structs: [],
    braziers: [],
    brazierBuckets: new Map(),
    heightCache: new Map(),
    floraCache: new Map(),
    dirty: [],
    rev: 0,
  });
  const worldStates = new WeakMap();
  let S = makeState();

  // Exact, smooth distance to the nearest road. (The game's own nearestTrail() is only valid within ~100 units and
  // flips to "no trail" along a 320-unit grid, which made cliffs along every grid line near a road.)
  const TRAIL_CELL = 400;
  const TRAIL_REACH = 470;
  const trailBuckets = new Map();
  (function buildTrails() {
    for (const road of I.DISTRICT_ROADS) {
      let prev = I.roadPoint(road, 0);
      for (let k = 1; k <= 28; k += 1) {
        const next = I.roadPoint(road, k / 28);
        const seg = { x: prev.x, y: prev.y, dx: next.x - prev.x, dy: next.y - prev.y };
        seg.len2 = seg.dx * seg.dx + seg.dy * seg.dy || 1;
        const ax = Math.floor((Math.min(prev.x, next.x) - TRAIL_REACH) / TRAIL_CELL);
        const bx = Math.floor((Math.max(prev.x, next.x) + TRAIL_REACH) / TRAIL_CELL);
        const ay = Math.floor((Math.min(prev.y, next.y) - TRAIL_REACH) / TRAIL_CELL);
        const by = Math.floor((Math.max(prev.y, next.y) + TRAIL_REACH) / TRAIL_CELL);
        for (let gx = ax; gx <= bx; gx += 1) {
          for (let gy = ay; gy <= by; gy += 1) {
            const key = `${gx},${gy}`;
            let list = trailBuckets.get(key);
            if (!list) trailBuckets.set(key, (list = []));
            list.push(seg);
          }
        }
        prev = next;
      }
    }
  })();
  function trailDist(x, z) {
    const list = trailBuckets.get(`${Math.floor(x / TRAIL_CELL)},${Math.floor(z / TRAIL_CELL)}`);
    if (!list) return Infinity;
    let best = Infinity;
    for (const seg of list) {
      const t = clamp(((x - seg.x) * seg.dx + (z - seg.y) * seg.dy) / seg.len2, 0, 1);
      const d = Math.hypot(x - seg.x - seg.dx * t, z - seg.y - seg.dy * t);
      if (d < best) best = d;
    }
    return best;
  }

  // Distance (in world units) to the nearest water edge. Negative = inside water.
  function waterDist(x, z) {
    let d = Math.abs(x - I.RIVER_X(z)) - 170;
    for (const lake of I.WATER_LAKES) {
      const q = Math.hypot((x - lake.x) / lake.rx, (z - lake.y) / lake.ry);
      d = Math.min(d, (q - 1) * Math.min(lake.rx, lake.ry));
    }
    for (const sourceY of [-4800, -2400]) {
      const maxX = I.RIVER_X(sourceY - 490) + 30;
      const cx = clamp(x, -6000, maxX);
      d = Math.min(d, Math.hypot(x - cx, z - I.CREEK_Y({ y: sourceY }, cx)) - 75);
    }
    return d;
  }

  // The natural, pad-free height of the ground at a point, in world units.
  // Rolling hills quantised to 30-unit steps. Every flattening zone is wide
  // enough that neighbouring blocks never differ by more than one step.
  function natural(x, z) {
    const t = I.terrainAt(x, z);
    if (WATER.has(t.kind) || t.kind === 'lava') return -STEP;
    if (t.kind === 'bridge') return 0;
    const w = I.landscapeWeights(x, z);
    let raw = 30
      + Math.sin(x * 0.0011 + z * 0.0006) * 34
      + Math.cos(z * 0.0014 - x * 0.0008) * 26
      + Math.sin(x * 0.0037 + z * 0.0029) * 10
      + w[1] * 20 + w[2] * 14 + w[3] * 34;
    // Mountains ring the playable map, but never close to water, so no sheer drops beside rivers.
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge > LIMIT - 700) raw += (edge - (LIMIT - 700)) * 0.2 * smooth(clamp(waterDist(x, z) / 700, 0, 1));
    raw = mix(raw, 18, flat(trailDist(x, z), 70, 520));
    raw = mix(raw, 4, flat(Math.abs(x - I.RIVER_X(z)), 190, 760));
    for (const lake of I.WATER_LAKES) {
      const q = Math.hypot((x - lake.x) / lake.rx, (z - lake.y) / lake.ry);
      if (q < 3.8) raw = mix(raw, 4, flat(q, 1, 3.8));
    }
    for (const sourceY of [-4800, -2400]) {
      // Distance to the creek as a segment with rounded ends, so its banks fade out smoothly at the source.
      const maxX = I.RIVER_X(sourceY - 490) + 30;
      const cx = clamp(x, -6000, maxX);
      const d = Math.hypot(x - cx, z - I.CREEK_Y({ y: sourceY }, cx));
      if (d < 600) raw = mix(raw, 6, flat(d, 110, 600));
    }
    for (const b of I.WATER_BRIDGES) {
      const d = Math.hypot(x - b.x, z - b.y);
      if (d < 520) raw = mix(raw, 6, flat(d, 160, 520));
    }
    for (const r of I.REGIONS) {
      const d = Math.hypot(x - r.x, z - r.y);
      if (d < 700) raw = mix(raw, 18, flat(d, 180, 700));
      if (r.name === 'Lava') {
        const q = Math.hypot((x - r.x - 570) / 258, (z - r.y - 530) / 176);
        if (q < 3.2) raw = mix(raw, 6, flat(q, 1, 3.2));
      }
    }
    for (const mesa of MESAS) {
      const distance = Math.max(Math.abs(x - mesa.x), Math.abs(z - mesa.z));
      if (distance < mesa.radius) {
        raw += mesa.rise * (distance < mesa.radius - 42 ? 1 : smooth((mesa.radius - distance) / 42));
      }
    }
    return clamp(Math.round(raw / STEP), 0, MAX_STEPS) * STEP;
  }

  // Terraforming: buildings get a flat pad, with a ring of blocks easing back to the land.
  function heightAtBlock(bx, bz) {
    const key = keyOf(bx, bz);
    const cached = S.heightCache.get(key);
    if (cached !== undefined) return cached;
    const x = (bx + 0.5) * BLOCK;
    const z = (bz + 0.5) * BLOCK;
    let h = natural(x, z);
    const dry = h >= 0;
    for (const site of S.sites) {
      const dx = Math.max(site.x0 - x, 0, x - site.x1);
      const dz = Math.max(site.z0 - z, 0, z - site.z1);
      const k = Math.ceil(Math.max(dx, dz) / BLOCK);
      // Inside a footprint the ground is always filled level (even a shoreline); only dry land eases back out.
      if (k === 0) { h = site.h; break; }
      if (dry && k <= 3) h = clamp(h, site.h - STEP * k, site.h + STEP * k);
    }
    if (S.heightCache.size > 90000) S.heightCache.clear();
    S.heightCache.set(key, h);
    return h;
  }

  const heightAtWorld = (x, z) => heightAtBlock(Math.floor(x / BLOCK), Math.floor(z / BLOCK));

  function stepAllowed(fromX, fromZ, x, z, radius = 0) {
    const h = heightAtWorld(fromX, fromZ);
    const nextH = heightAtWorld(x, z);
    if (Math.abs(nextH - h) > MAX_STEP_HEIGHT) return false;

    // Crossing two block borders diagonally must not cut the corner of a cliff.
    if (Math.floor(fromX / BLOCK) !== Math.floor(x / BLOCK) &&
        Math.floor(fromZ / BLOCK) !== Math.floor(z / BLOCK) &&
        Math.abs(heightAtWorld(x, fromZ) - h) > MAX_STEP_HEIGHT &&
        Math.abs(heightAtWorld(fromX, z) - h) > MAX_STEP_HEIGHT) return false;

    // Leave a body-width margin at a sheer face. An old save or network update
    // may start already overlapping a cliff; it can move away, never deeper in.
    if (radius <= 0) return true;
    const r2 = radius * radius;
    const ix = Math.floor(x / BLOCK);
    const iz = Math.floor(z / BLOCK);
    for (let bz = iz - 1; bz <= iz + 1; bz += 1) {
      for (let bx = ix - 1; bx <= ix + 1; bx += 1) {
        if (Math.abs(heightAtBlock(bx, bz) - nextH) <= MAX_STEP_HEIGHT) continue;
        const edgeX = clamp(x, bx * BLOCK, (bx + 1) * BLOCK);
        const edgeZ = clamp(z, bz * BLOCK, (bz + 1) * BLOCK);
        const d2 = (x - edgeX) ** 2 + (z - edgeZ) ** 2;
        if (d2 >= r2) continue;
        const oldX = clamp(fromX, bx * BLOCK, (bx + 1) * BLOCK);
        const oldZ = clamp(fromZ, bz * BLOCK, (bz + 1) * BLOCK);
        const oldD2 = (fromX - oldX) ** 2 + (fromZ - oldZ) ** 2;
        if (oldD2 >= r2 || d2 < oldD2 - 0.01) return false;
      }
    }
    return true;
  }

  function siteCleared(x, z) {
    for (const r of S.clears) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return true;
    return false;
  }

  function makeBraziers(world) {
    const out = [];
    const add = (x, z, type, id) => {
      if (!finite(x) || !finite(z) || Math.max(Math.abs(x), Math.abs(z)) > LIMIT - 150) return;
      const terrain = I.terrainAt(x, z).kind;
      if (WATER.has(terrain) || terrain === 'lava') return;
      if (world.nodes?.some((node) => Math.hypot(x - node.x, z - node.y) < node.radius + 46)) return;
      out.push({ x, z, r: 15, type, id });
    };
    for (let i = 0; i < I.WATER_BRIDGES.length; i += 1) {
      const bridge = I.WATER_BRIDGES[i];
      const acrossX = bridge.axis === 'x';
      for (const side of [-1, 1]) {
        const along = side * 245;
        const across = side * 132;
        const x = bridge.x + (acrossX ? along : across);
        const z = bridge.y + (acrossX ? across : along);
        add(x, z, 'bridge', `bridge-${i}-${side}`);
      }
    }
    for (const region of I.REGIONS) {
      for (let side = 0; side < 4; side += 1) {
        const angle = side * Math.PI / 2;
        add(region.x + Math.cos(angle) * 215, region.y + Math.sin(angle) * 215, 'shrine', `shrine-${region.index}-${side}`);
      }
    }
    for (const b of world.allBarracks?.() || []) {
      const q = world.barracksBounds(b);
      if (!q) continue;
      for (const side of [-1, 1]) {
        add(q.right + 70, b.y + side * (b.doorWidth / 2 + 58), 'gate', `gate-${b.id}-${side}`);
      }
    }
    return out;
  }

  function rebuildBraziers(world) {
    S.braziers = makeBraziers(world);
    S.brazierBuckets.clear();
    for (const brazier of S.braziers) {
      const key = `${Math.floor(brazier.x / 180)},${Math.floor(brazier.z / 180)}`;
      if (!S.brazierBuckets.has(key)) S.brazierBuckets.set(key, []);
      S.brazierBuckets.get(key).push(brazier);
    }
  }

  function nearBraziers(x, z) {
    const bx = Math.floor(x / 180);
    const bz = Math.floor(z / 180);
    const found = [];
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const list = S.brazierBuckets.get(`${bx + dx},${bz + dz}`);
        if (list) found.push(...list);
      }
    }
    return found;
  }

  function computeFlora(bx, bz) {
    const x = (bx + 0.5) * BLOCK;
    const z = (bz + 0.5) * BLOCK;
    if (Math.max(Math.abs(x), Math.abs(z)) > LIMIT - 420) return null;
    if (S.zoneBlocks.has(keyOf(bx, bz))) return null;
    if (I.terrainAt(x, z).kind !== 'land') return null;
    if (siteCleared(x, z)) return null;
    if (nearBraziers(x, z).some((b) => Math.hypot(x - b.x, z - b.z) < 72 && !siteCleared(b.x, b.z))) return null;
    for (const zone of S.spawnZones) if (Math.hypot(x - zone.x, z - zone.z) < zone.r) return null;
    const h = heightAtBlock(bx, bz);
    if (h <= STEP && waterDist(x, z) < 175) return null;
    const trail = trailDist(x, z);
    const biome = I.biomeAt(x, z);
    const seed = hash(x * 0.11, z * 0.13);
    const seed2 = hash(x * 0.31 + 7, z * 0.17 + 3);
    const seed3 = hash(x * 0.57 + 1, z * 0.43 + 9);
    const chance = biome === 'Desert' ? 0.03 : biome === 'Lava' ? 0.05 : biome === 'Frost' ? 0.11 : 0.17;
    if (seed < chance && trail > 170) {
      const type = biome === 'Desert' ? 'cactus' : biome === 'Lava' ? 'spire'
        : (biome === 'Frost' ? seed2 > 0.35 : seed2 > 0.62) ? 'pine' : 'oak';
      return { x, z, h, type, r: type === 'cactus' ? 20 : type === 'spire' ? 24 : 22, seed, seed2, seed3, biome };
    }
    if (seed3 > 0.975 && trail > 130) return { x, z, h, type: 'boulder', r: 36, seed, seed2, seed3, biome };
    return null;
  }

  function flora(bx, bz) {
    const key = keyOf(bx, bz);
    const cached = S.floraCache.get(key);
    if (cached !== undefined) return cached;
    const o = computeFlora(bx, bz);
    if (S.floraCache.size > 60000) S.floraCache.clear();
    S.floraCache.set(key, o);
    return o;
  }

  function collectSites(world) {
    const out = [];
    const barracks = [];
    try { for (const b of world.allBarracks?.() || []) barracks.push(b); } catch { /* ignore */ }
    try { for (const b of world.allConstructions?.() || []) barracks.push(b); } catch { /* ignore */ }
    for (const b of barracks) {
      const q = world.barracksBounds?.(b);
      if (!q) continue;
      const built = b === world.barracks || world.extraBarracks?.includes(b);
      out.push({ key: `b:${built ? 'built' : 'site'}:${Math.round(b.x)}:${Math.round(b.y)}:${b.w}:${b.h}`, x0: q.left - 50, x1: q.right + 50, z0: q.top - 50, z1: q.bottom + 50, cx: b.x, cz: b.y });
    }
    const structs = [];
    const addStruct = (s) => {
      if (!s || !finite(s.x) || !finite(s.y) || !I.BUILDINGS?.[s.type]) return;
      const [hx, hz] = STRUCTURE_HALF[s.type] || [48, 48];
      structs.push({ x: s.x, y: s.y, r: STRUCTURE_RADII[s.type] || 48, hx, hz, type: s.type });
    };
    for (const s of world.structures || []) addStruct(s);
    const net = root.__ilmpireSyncClient;
    if (net?.connected && net.v7Owners) {
      for (const [owner, p] of net.v7Owners) {
        if (owner === net.ownerId) continue;
        for (const s of p?.structures || []) addStruct(s);
      }
    }
    for (const s of structs) {
      out.push({ key: `s:${s.type}:${Math.round(s.x)}:${Math.round(s.y)}`, x0: s.x - 80, x1: s.x + 80, z0: s.y - 80, z1: s.y + 80, cx: s.x, cz: s.y });
    }
    return { sites: out, structs };
  }

  function rebuildZones(world) {
    S.zoneBlocks = new Set();
    for (const node of world.nodes || []) {
      const r = node.radius + 100;
      const x0 = Math.floor((node.x - r) / BLOCK);
      const x1 = Math.floor((node.x + r) / BLOCK);
      const z0 = Math.floor((node.y - r) / BLOCK);
      const z1 = Math.floor((node.y + r) / BLOCK);
      for (let bz = z0; bz <= z1; bz += 1) for (let bx = x0; bx <= x1; bx += 1) S.zoneBlocks.add(keyOf(bx, bz));
    }
    for (const r of I.REGIONS) {
      const bx = Math.floor(r.x / BLOCK);
      const bz = Math.floor(r.y / BLOCK);
      for (let j = -4; j <= 4; j += 1) for (let k = -4; k <= 4; k += 1) S.zoneBlocks.add(keyOf(bx + k, bz + j));
    }
    S.nodesRef = world.nodes;
    S.floraCache.clear();
    S.rev += 1;
    S.dirty.push({ all: true });
  }

  function rebuildSpawnZones(world) {
    S.world = world;
    S.spawnZones = [];
    // A few of the game's enemy spawn points sit partly inside resource deposits; move them to open ground.
    for (const e of world.enemies || []) {
      if (!finite(e.spawnX) || !finite(e.spawnY) || !world.blocked(e.spawnX, e.spawnY, 20)) continue;
      const open = world.nearestOpen({ x: e.spawnX, y: e.spawnY }, 20);
      if (!open) continue;
      const atSpawn = Math.abs(e.x - e.spawnX) < 1 && Math.abs(e.y - e.spawnY) < 1;
      e.spawnX = open.x;
      e.spawnY = open.y;
      if (atSpawn) { e.x = open.x; e.y = open.y; }
    }
    for (const e of world.enemies || []) {
      if (finite(e.spawnX) && finite(e.spawnY)) S.spawnZones.push({ x: e.spawnX, z: e.spawnY, r: 130 });
    }
    S.enemiesRef = world.enemies;
    S.floraCache.clear();
    S.rev += 1;
    S.dirty.push({ all: true });
  }

  function sync(world) {
    if (!world || !world.nodes) return;
    if (S.world !== world) {
      let state = worldStates.get(world);
      if (!state) {
        state = makeState(world);
        worldStates.set(world, state);
      }
      S = state;
    }
    if (S.nodesRef !== world.nodes) rebuildZones(world);
    if (S.enemiesRef !== world.enemies && world.enemies) rebuildSpawnZones(world);
    S.world = world;
    const { sites, structs } = collectSites(world);
    S.structs = structs;
    const sig = sites.map((s) => s.key).join('|');
    if (sig === S.siteKeys) return;
    const before = new Map(S.sites.map((s) => [s.key, s]));
    const after = new Map(sites.map((s) => [s.key, s]));
    for (const site of sites) {
      let pad = S.padMemory.get(site.key);
      if (pad === undefined) {
        const samples = [[site.cx, site.cz], [site.x0, site.z0], [site.x1, site.z0], [site.x0, site.z1], [site.x1, site.z1]];
        let total = 0;
        for (const [sx, sz] of samples) total += Math.max(0, natural(sx, sz));
        pad = clamp(Math.round(total / samples.length / STEP), 0, MAX_STEPS) * STEP;
        S.padMemory.set(site.key, pad);
      }
      site.h = pad;
    }
    if (S.padMemory.size > 400) S.padMemory.clear();
    for (const [key, s] of before) if (!after.has(key)) S.dirty.push({ x0: s.x0 - 400, x1: s.x1 + 400, z0: s.z0 - 400, z1: s.z1 + 400 });
    for (const [key, s] of after) if (!before.has(key)) S.dirty.push({ x0: s.x0 - 400, x1: s.x1 + 400, z0: s.z0 - 400, z1: s.z1 + 400 });
    S.sites = sites;
    S.siteKeys = sig;
    S.clears = sites.map((s) => ({ x0: s.x0 - 70, x1: s.x1 + 70, z0: s.z0 - 70, z1: s.z1 + 70 }));
    rebuildBraziers(world);
    S.heightCache.clear();
    S.floraCache.clear();
    S.rev += 1;
  }

  function consumeDirty() {
    const out = S.dirty;
    S.dirty = [];
    return out;
  }

  // Is the circle (x, y, r) touching a tree, boulder, cactus or building?
  // A body that is already overlapping something may always move AWAY from it, so nothing can pin you in place.
  function obstructed(world, x, y, r) {
    const body = world._curBody;
    const reach = Math.ceil((r + 40) / BLOCK);
    const bx = Math.floor(x / BLOCK);
    const bz = Math.floor(y / BLOCK);
    for (let dz = -reach; dz <= reach; dz += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        const o = flora(bx + dx, bz + dz);
        if (!o) continue;
        const lim = r + o.r;
        const d = Math.hypot(x - o.x, y - o.z);
        if (d >= lim) continue;
        if (body) {
          const cur = Math.hypot(body.x - o.x, body.y - o.z);
          if (cur < lim && d >= cur - 1e-6) continue;
        }
        return true;
      }
    }
    for (const s of S.structs) {
      const lim = r + s.r;
      if (Math.abs(x - s.x) > Math.max(lim, r + s.hx) || Math.abs(y - s.y) > Math.max(lim, r + s.hz)) continue;
      const d = Math.hypot(x - s.x, y - s.y);
      const rectD = Math.hypot(
        x - clamp(x, s.x - s.hx, s.x + s.hx),
        y - clamp(y, s.y - s.hz, s.y + s.hz),
      );
      if (d >= lim && rectD >= r) continue;
      if (body) {
        const cur = Math.hypot(body.x - s.x, body.y - s.y);
        const oldRectD = Math.hypot(
          body.x - clamp(body.x, s.x - s.hx, s.x + s.hx),
          body.y - clamp(body.y, s.y - s.hz, s.y + s.hz),
        );
        const escapingCircle = cur < lim && d >= cur - 1e-6;
        const escapingRect = oldRectD < r && rectD >= oldRectD - 1e-6;
        if ((d >= lim || escapingCircle) && (rectD >= r || escapingRect)) continue;
      }
      return true;
    }
    // Bridge railings are solid and are aligned with the rendered deck. Ends
    // stay open so swimming and entering from either side of the river work.
    for (const bridge of I.WATER_BRIDGES) {
      if (Math.abs(x - bridge.x) > 220 + r || Math.abs(y - bridge.y) > 220 + r) continue;
      for (const side of [-1, 1]) {
        const acrossX = bridge.axis === 'x';
        const midX = bridge.x + (acrossX ? 0 : side * 87);
        const midZ = bridge.y + (acrossX ? side * 87 : 0);
        const hx = acrossX ? 205 : 6;
        const hz = acrossX ? 6 : 205;
        const d = Math.hypot(x - clamp(x, midX - hx, midX + hx), y - clamp(y, midZ - hz, midZ + hz));
        if (d >= r) continue;
        if (body) {
          const prev = Math.hypot(
            body.x - clamp(body.x, midX - hx, midX + hx),
            body.y - clamp(body.y, midZ - hz, midZ + hz),
          );
          if (prev < r && d >= prev - 1e-6) continue;
        }
        return true;
      }
    }
    for (const brazier of nearBraziers(x, y)) {
      if (siteCleared(brazier.x, brazier.z)) continue;
      const limit = r + brazier.r;
      const after = Math.hypot(x - brazier.x, y - brazier.z);
      if (after >= limit) continue;
      if (body) {
        const before = Math.hypot(body.x - brazier.x, body.y - brazier.z);
        if (before < limit && after >= before - 1e-6) continue;
      }
      return true;
    }
    return false;
  }

  const W = I.World.prototype;
  const baseBlocked = W.blocked;
  const baseMoveBody = W.moveBody;
  const baseLineClear = W.lineClear;
  const baseStep = W.step;

  W.blocked = function (x, y, r) {
    if (S.world !== this) sync(this);
    if (baseBlocked.call(this, x, y, r)) return true;
    if (obstructed(this, x, y, r)) return true;
    if (this._curBody && !stepAllowed(this._curBody.x, this._curBody.y, x, y, r)) return true;
    return false;
  };

  W.lineClear = function (a, b, r, body, dynamic) {
    if (S.world !== this) sync(this);
    if (!baseLineClear.call(this, a, b, r, body, dynamic)) return false;
    if (!a || !b) return true;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const count = Math.max(1, Math.ceil(length / 12));
    let px = a.x;
    let py = a.y;
    for (let i = 1; i <= count; i += 1) {
      const x = a.x + (b.x - a.x) * (i / count);
      const y = a.y + (b.y - a.y) * (i / count);
      if (!stepAllowed(px, py, x, y, r)) return false;
      px = x;
      py = y;
    }
    return true;
  };

  W.lineClearFrom = function (source, target, radius) {
    const prior = this._curBody;
    this._curBody = source;
    try {
      return this.lineClear(source, target, radius);
    } finally {
      this._curBody = prior;
    }
  };

  // A barracks needs dry land: the 3D floor, walls and doorway can't sit in a river, lake or lava pool.
  const baseCheckBarracks = W.checkBarracksPlacement;
  W.checkBarracksPlacement = function (point) {
    const res = baseCheckBarracks.call(this, point);
    if (!res || !res.ok) return res;
    const q = this.barracksBounds(this.makeBarracks(point));
    if (!q) return res;
    let wet = 0;
    let total = 0;
    for (let x = q.left; x <= q.right + 89; x += 90) {
      for (let z = q.top; z <= q.bottom + 89; z += 90) {
        const kind = I.terrainAt(Math.min(x, q.right), Math.min(z, q.bottom)).kind;
        total += 1;
        if (WATER.has(kind) || kind === 'lava') wet += 1;
      }
    }
    // A touch of shoreline is filled in as level ground; a barracks in the middle of a lake is refused.
    if (wet / Math.max(1, total) > 0.12) return { ok: false, reason: 'A barracks needs mostly dry ground: too much of that site is water or lava.' };
    return res;
  };

  W.moveBody = function (body, dx, dy, r) {
    const prev = this._curBody;
    this._curBody = body;
    try {
      return baseMoveBody.call(this, body, dx, dy, r);
    } finally {
      this._curBody = prev;
    }
  };

  W.step = function (dt, input, regen) {
    sync(this);
    return baseStep.call(this, dt, input, regen);
  };

  I.Terrain = {
    BLOCK,
    STEP,
    MAX_STEP_HEIGHT,
    STRUCTURE_RADII,
    STRUCTURE_HALF,
    MESAS,
    LIMIT,
    WATER,
    natural,
    waterDist,
    trailDist,
    heightAtBlock,
    heightAtWorld,
    stepAllowed,
    flora,
    get braziers() { return S.braziers; },
    siteCleared,
    sync,
    consumeDirty,
    obstructed,
    get state() { return S; },
  };
})(globalThis);

(function (root) {
  'use strict';

  const THREE = root.THREE;
  const I = root.Ilmpire;
  if (!THREE || !I) return;

  const TAU = Math.PI * 2;
  const BLOCK = 60;
  const STEP = 30;
  const CHUNK = 720;
  const CAP = 10;
  const WATER_KINDS = new Set(['river', 'creek', 'lake', 'oasis', 'ice']);
  const lerpAngle = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return a + d * t; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const hash = (x, z) => {
    const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const rgbColor = (value) => {
    const c = new THREE.Color();
    const m = String(value).match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/i);
    if (m) c.set(`rgb(${m[1]},${m[2]},${m[3]})`);
    else c.set(value);
    return c;
  };

  const HERO_COLORS = {
    standard: '#54766b', scout: '#b79152', shield: '#687c95', aqua: '#349db0', lava: '#b75b43',
    sun: '#d2a844', frost: '#91bfce', archer: '#66894e', firearcher: '#c8754a', frostarcher: '#88baca',
  };
  const FOE_COLORS = { nomad: '#bd8658', raider: '#c27a50', ember: '#df563b', frost: '#7fbdcf', guardian: '#87906a' };
  const RESOURCE_COLORS = {
    wood: '#5b9c55', stone: '#87969b', scrap: '#ad7953', metal: '#9cb9c5', aquite: '#4fdbf3',
    lavite: '#ff7252', solargold: '#f4c95d', cryo: '#b4e1ff', herbs: '#79df8c', quartz: '#e5c3fc',
    obsidian: '#a9859f', relic: '#ffdf91',
  };
  const GEO = {
    box: new THREE.BoxGeometry(1, 1, 1),
    ball: new THREE.SphereGeometry(1, 12, 8),
    crystal: new THREE.OctahedronGeometry(1, 0),
    ring: new THREE.RingGeometry(0.84, 1, 40),
    ringWide: new THREE.RingGeometry(0.68, 1, 48),
    treeLeaf: new THREE.OctahedronGeometry(1, 0),
    circle: new THREE.CircleGeometry(1, 24),
    circleHi: new THREE.CircleGeometry(1, 48),
    rocket: new THREE.ConeGeometry(9, 38, 8),
    pylon: new THREE.CylinderGeometry(54, 70, 24, 6),
    diamond: new THREE.RingGeometry(0.72, 1, 4),
    slash: new THREE.RingGeometry(0.66, 1, 30, 1, -Math.PI * 0.42, Math.PI * 0.84),
    shield: new THREE.IcosahedronGeometry(1, 0),
  };
  GEO.shieldLines = new THREE.EdgesGeometry(GEO.shield);
  const SHARED_GEOS = new Set(Object.values(GEO));

  // Many small boxes -> ONE mesh with per-vertex colours. Keeps each character to a few draw calls.
  const CUBE = (() => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    return { pos: g.attributes.position.array.slice(), nor: g.attributes.normal.array.slice(), idx: Array.from(g.index.array) };
  })();
  const M4 = new THREE.Matrix4();
  const V3 = new THREE.Vector3();
  const Q4 = new THREE.Quaternion();
  const E4 = new THREE.Euler();
  const S3 = new THREE.Vector3();
  const C4 = new THREE.Color();

  function mergeParts(parts) {
    const n = parts.length;
    const pos = new Float32Array(n * 24 * 3);
    const nor = new Float32Array(n * 24 * 3);
    const col = new Float32Array(n * 24 * 3);
    const idx = new Uint32Array(n * 36);
    for (let i = 0; i < n; i += 1) {
      const p = parts[i];
      const r = p.r || [0, 0, 0];
      E4.set(r[0], r[1], r[2]);
      Q4.setFromEuler(E4);
      M4.compose(V3.set(p.p[0], p.p[1], p.p[2]), Q4, S3.set(p.s[0], p.s[1], p.s[2]));
      C4.set(p.c);
      for (let v = 0; v < 24; v += 1) {
        V3.set(CUBE.pos[v * 3], CUBE.pos[v * 3 + 1], CUBE.pos[v * 3 + 2]).applyMatrix4(M4);
        const o = (i * 24 + v) * 3;
        pos[o] = V3.x; pos[o + 1] = V3.y; pos[o + 2] = V3.z;
        V3.set(CUBE.nor[v * 3], CUBE.nor[v * 3 + 1], CUBE.nor[v * 3 + 2]).applyQuaternion(Q4);
        nor[o] = V3.x; nor[o + 1] = V3.y; nor[o + 2] = V3.z;
        col[o] = C4.r; col[o + 1] = C4.g; col[o + 2] = C4.b;
      }
      for (let k = 0; k < 36; k += 1) idx[i * 36 + k] = i * 24 + CUBE.idx[k];
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    return geo;
  }

  class Renderer3D {
    constructor(canvas, world) {
      this.canvas = canvas;
      this.world = world;
      this.width = 1;
      this.height = 1;
      this.maxDpr = 1.25;
      this.dpr = 1;
      this.yaw = Math.PI / 4;
      this.pitch = 0.92;
      this.distance = 1150;
      this.target = new THREE.Vector3(world.hero.x, 0, world.hero.y);
      this.smoothTarget = this.target.clone();
      this.cameraDistance = this.distance;
      this.cameraPitch = this.pitch;
      this.camera = new THREE.PerspectiveCamera(48, 1, 20, 30000);
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color('#9fbfc8');
      this.scene.fog = new THREE.Fog('#b9cfcc', 2300, 6000);
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.contextLost = false;
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.contextLost = true; });
      canvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; this.shadowDirty = true; });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.07;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;

      this.scene.add(new THREE.HemisphereLight('#f4efe4', '#4a4f3c', 1.25));
      this.sun = new THREE.DirectionalLight('#ffe6c2', 2.1);
      this.sun.position.set(0, 3000, 0);
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.camera.near = 100;
      this.sun.shadow.camera.far = 9000;
      this.sun.shadow.camera.left = -1500;
      this.sun.shadow.camera.right = 1500;
      this.sun.shadow.camera.top = 1500;
      this.sun.shadow.camera.bottom = -1500;
      this.sun.shadow.bias = -0.00025;
      this.sun.shadow.normalBias = 0.025;
      this.scene.add(this.sun, this.sun.target);
      this.fill = new THREE.DirectionalLight('#b9ccff', 0.5);
      this.fill.position.set(1500, 1200, -1400);
      this.scene.add(this.fill, this.fill.target);

      this.sky = new THREE.Mesh(
        new THREE.SphereGeometry(25000, 20, 12),
        new THREE.ShaderMaterial({
          side: THREE.BackSide, fog: false, depthWrite: false,
          uniforms: {
            top: { value: new THREE.Color('#5d9cd6') },
            mid: { value: new THREE.Color('#a9cfe0') },
            bot: { value: new THREE.Color('#b9cfcc') },
          },
          vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = clamp(vP.y, -1.0, 1.0); vec3 c = mix(bot, mid, smoothstep(-0.02, 0.22, h)); c = mix(c, top, smoothstep(0.22, 0.78, h)); gl_FragColor = vec4(c, 1.0); }',
        }),
      );
      this.sky.renderOrder = -10;
      this.scene.add(this.sky);

      this.landGroup = new THREE.Group();
      this.featureGroup = new THREE.Group();
      this.actorGroup = new THREE.Group();
      this.scene.add(this.landGroup, this.featureGroup, this.actorGroup);
      this.chunks = new Map();
      this.T = I.Terrain;
      this.cut = { uHero: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uRadius: { value: 150 } };
      this._noCut = false;
      this.capTexture = this.makeBlockTexture('cap');
      this.sideTexture = this.makeBlockTexture('side');
      this.capMat = new THREE.MeshLambertMaterial({ map: this.capTexture });
      this.bodyMat = new THREE.MeshLambertMaterial({ map: this.sideTexture });
      this.leafMat = this.patchCut(new THREE.MeshLambertMaterial({ map: this.capTexture }));
      this.trunkMat = this.patchCut(new THREE.MeshLambertMaterial({ map: this.sideTexture, color: '#6b4a2c' }));
      this.rockMat = this.patchCut(new THREE.MeshLambertMaterial({ map: this.capTexture }));
      this.vcMat = this.patchCut(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.03, flatShading: true }));
      this.vcNoCutMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.03, flatShading: true });
      this.weaponMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35, flatShading: true });
      this.shadowDiscMat = new THREE.MeshBasicMaterial({ color: '#18251e', transparent: true, opacity: 0.3, depthWrite: false });
      this.emberMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
      this.firstChunks = true;
      this.rebuildQueue = [];
      this.lodDown = [];
      this.pickables = [];
      this.pickSphere = new THREE.Sphere();
      this.pickHit = new THREE.Vector3();
      this.lastPicked = null;
      this.reticles = [];
      this.slashes = [];
      this.lastOrder = null;
      this.camLift = 0;
      this.boltMeshes = new Map();
      this.sunSnap = new THREE.Vector3();
      this.wetTimer = 0;
      this.frameDt = 0.016;
      this.labelCache = new Map();
      this.fxGroup = new THREE.Group();
      this.scene.add(this.fxGroup);
      this.particles = this.makeParticles(380);
      this.clouds = this.makeClouds();
      this.lavaMats = [];
      this.lavaLights = [];
      this.lavaPools = [];
      this.sparkles = null;
      this.sparkData = [];
      this.captureArc = null;
      this.captureArcMesh = new THREE.Mesh(
        new THREE.RingGeometry(88, 116, 48, 1, Math.PI / 2, 0.01),
        new THREE.MeshBasicMaterial({ color: '#b8f48a', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
      );
      this.captureArcMesh.rotation.x = -Math.PI / 2;
      this.captureArcMesh.visible = false;
      this.scene.add(this.captureArcMesh);
      this.captureArc = this.captureArcMesh;
      this.tmpEuler = new THREE.Euler();
      this.shadowDirty = true;
      this.emberTimer = 0;
      this.lastNodeAmount = new Map();
      this.lastAlive = new Map();
      this.lastLevel = 0;
      this.dustTimer = 0;
      this.qualityDpr = 0;
      this.entities = new Map();
      this.entitySerial = 0;
      this.epoch = 0;
      this.featureKey = '';
      this.placement = null;
      this.raycaster = new THREE.Raycaster();
      this.ndc = new THREE.Vector2();
      this.groundMeshes = [];
      this.pointerDown = null;
      this.lastPointer = null;
      this.effects = new Map();
      this.lastWorld = world;
      this.clock = 0;
      this.frame = 0;
      this.damageFlash = 0;
      this.materials = new Map();
      this.setupBraziers();
      this.nodeRenders = new Map();
      this.floaterCanvas = document.createElement('canvas');
      this.floaterCanvas.width = 384;
      this.floaterCanvas.height = 80;
      this.floaterCtx = this.floaterCanvas.getContext('2d');
      this.tmpMatrix = new THREE.Matrix4();
      this.tmpPosition = new THREE.Vector3();
      this.tmpScale = new THREE.Vector3();
      this.tmpQuaternion = new THREE.Quaternion();
      this.tmpColor = new THREE.Color();
      this.riverGeometry = null;
      this.riverPositions = null;
      this.riverMesh = null;
      this.waterMeshes = [];
      this.lastCenter = { x: Infinity, y: Infinity };
      this.lastQuality = 0;
      this._orbitMove = (e) => this.onOrbitMove(e);
      this._orbitDown = (e) => this.onOrbitDown(e);
      this._orbitUp = (e) => this.onOrbitUp(e);
      this._wheel = (e) => this.onWheel(e);
      this._context = (e) => e.preventDefault();
      this._cameraKey = (e) => this.onCameraKey(e);
      this._cameraKeyUp = (e) => this.onCameraKeyUp(e);
      this._resize = () => this.resize();
      this.orbitKeys = new Set();
      this.canvas.addEventListener('pointerdown', this._orbitDown);
      this.canvas.addEventListener('pointermove', this._orbitMove);
      window.addEventListener('pointerup', this._orbitUp);
      this.canvas.addEventListener('wheel', this._wheel, { passive: false });
      this.canvas.addEventListener('contextmenu', this._context);
      window.addEventListener('keydown', this._cameraKey);
      window.addEventListener('keyup', this._cameraKeyUp);
      window.addEventListener('resize', this._resize);
      if ('ResizeObserver' in window) {
        this.resizeObserver = new ResizeObserver(this._resize);
        this.resizeObserver.observe(canvas);
      }
      this.resize();
      this.updateCamera(1);
    }

    // Dithered "cutaway": anything between the camera and the hero fades out, so trees, towers and walls never hide you.
    patchCut(mat) {
      const cut = this.cut;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uHero = cut.uHero;
        shader.uniforms.uCam = cut.uCam;
        shader.uniforms.uRadius = cut.uRadius;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vCutPos;')
          .replace('#include <project_vertex>', '#include <project_vertex>\n vec4 cutW = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n cutW = instanceMatrix * cutW;\n#endif\n vCutPos = (modelMatrix * cutW).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vCutPos;\nuniform vec3 uHero;\nuniform vec3 uCam;\nuniform float uRadius;')
          .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n { vec3 rd0 = uHero - uCam; float th = length(rd0); vec3 rd = rd0 / max(th, 1.0); vec3 tp = vCutPos - uCam; float tt = dot(tp, rd); float dd = length(tp - rd * tt); if (tt > 0.0 && tt < th - 36.0 && dd < uRadius) { float k = 1.0 - smoothstep(uRadius * 0.4, uRadius, dd); float nz = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); if (nz < k * 0.97) discard; } }');
      };
      mat.customProgramCacheKey = () => 'ilmpire-cut-1';
      return mat;
    }

    material(color, options = {}) {
      const key = `${color}|${options.emissive || ''}|${options.emissiveIntensity ?? ''}|${options.transparent ? 't' : ''}|${options.opacity ?? ''}|${options.roughness ?? ''}|${options.metalness ?? ''}|${this._noCut ? 'n' : 'c'}`;
      if (this.materials.has(key)) return this.materials.get(key);
      const m = new THREE.MeshStandardMaterial({
        color,
        roughness: options.roughness ?? 0.88,
        metalness: options.metalness ?? 0.03,
        flatShading: options.flatShading ?? true,
        emissive: options.emissive || '#000000',
        emissiveIntensity: options.emissiveIntensity ?? 0,
        transparent: options.transparent || false,
        opacity: options.opacity ?? 1,
        depthWrite: options.depthWrite ?? !options.transparent,
      });
      if (!this._noCut) this.patchCut(m);
      this.materials.set(key, m);
      return m;
    }

    // Merge every plain box in `group` into one vertex-coloured mesh (emissive, transparent and odd shapes stay as they are).
    bake(group, material = this.vcMat) {
      const parts = [];
      const kill = [];
      for (const ch of group.children) {
        if (!ch.isMesh || ch.geometry !== GEO.box || ch.userData.noBake) continue;
        const m = ch.material;
        if (!m || !m.isMeshStandardMaterial || m.transparent || m.emissiveIntensity > 0) continue;
        parts.push({ c: `#${m.color.getHexString()}`, s: [ch.scale.x, ch.scale.y, ch.scale.z], p: [ch.position.x, ch.position.y, ch.position.z], r: [ch.rotation.x, ch.rotation.y, ch.rotation.z] });
        kill.push(ch);
      }
      if (parts.length < 2) return group;
      for (const ch of kill) group.remove(ch);
      const mesh = new THREE.Mesh(mergeParts(parts), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.baked = true;
      group.add(mesh);
      return group;
    }

    noCut(fn) {
      const prev = this._noCut;
      this._noCut = true;
      try {
        return fn();
      } finally {
        this._noCut = prev;
      }
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      this.width = Math.max(1, r.width);
      this.height = Math.max(1, r.height);
      const next = Math.min(window.devicePixelRatio || 1, Math.min(1.25, this.maxDpr || 1.25));
      if (!this.appliedDpr || next <= this.appliedDpr + 0.01) {
        this.dpr = next;
        this.appliedDpr = next;
        this.renderer.setPixelRatio(this.dpr);
      }
      this.renderer.setSize(this.width, this.height, false);
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
    }

    view() {
      return this.placement?.active && this.placement.camera
        ? this.placement.camera
        : { x: this.world.hero.x, y: this.world.hero.y, scale: 1 };
    }

    makeBlockTexture(kind) {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 32;
      const g = c.getContext('2d');
      for (let y = 0; y < 32; y += 1) {
        for (let x = 0; x < 32; x += 1) {
          let v = 0.82 + hash(x * 3.1 + (kind === 'cap' ? 0 : 50), y * 7.3) * 0.18;
          const speck = hash(x * 13.7, y * 9.1 + (kind === 'cap' ? 7 : 91));
          if (speck > 0.93) v *= 1.12;
          else if (speck < 0.06) v *= 0.82;
          if (kind === 'side') {
            const row = Math.floor(y / 8);
            const off = row % 2 ? 8 : 0;
            if (y % 8 === 7 || (x + off) % 16 === 15) v *= 0.68;
            else if (y % 8 === 0) v *= 1.05;
          } else {
            if (x === 0 || y === 0) v *= 1.07;
            else if (x === 31 || y === 31) v *= 0.78;
          }
          const c8 = Math.round(clamp(v, 0, 1) * 255);
          g.fillStyle = `rgb(${c8},${c8},${c8})`;
          g.fillRect(x, y, 1, 1);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestMipmapLinearFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    groundHeight(x, z) {
      return this.T.heightAtWorld(x, z);
    }

    waterDist(x, z) {
      return this.T.waterDist(x, z);
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(this.ndc, this.camera);
      const ray = this.raycaster.ray;
      const o = ray.origin;
      const d = ray.direction;
      let bestPick = null;
      let bestDist = Infinity;
      this.lastPicked = null;
      for (const pk of this.pickables) {
        if (ray.distanceSqToPoint(pk.center) > pk.r2) continue;
        this.pickSphere.set(pk.center, Math.sqrt(pk.r2));
        if (!ray.intersectSphere(this.pickSphere, this.pickHit)) continue;
        const dist = this.pickHit.distanceToSquared(o);
        if (dist < bestDist) { bestDist = dist; bestPick = pk; }
      }
      if (Math.abs(d.y) > 0.02) {
        let t = 0;
        let prevT = 0;
        let prevAbove = o.y - this.groundHeight(o.x, o.z);
        for (let n = 0; n < 120; n += 1) {
          t += 55;
          const px = o.x + d.x * t;
          const py = o.y + d.y * t;
          const pz = o.z + d.z * t;
          if (Math.abs(px) > 9000 || Math.abs(pz) > 9000) break;
          const above = py - this.groundHeight(px, pz);
          if (prevAbove > 0 && above <= 0) {
            let lo = prevT;
            let hi = t;
            for (let k = 0; k < 10; k += 1) {
              const mid = (lo + hi) / 2;
              const mx = o.x + d.x * mid;
              const my = o.y + d.y * mid;
              const mz = o.z + d.z * mid;
              if (my - this.groundHeight(mx, mz) > 0) lo = mid;
              else hi = mid;
            }
            const ft = (lo + hi) / 2;
            if (bestPick && bestDist <= (ft + 18) ** 2) {
              this.lastPicked = bestPick;
              return { x: bestPick.x, y: bestPick.z };
            }
            return { x: o.x + d.x * ft, y: o.z + d.z * ft };
          }
          prevAbove = above;
          prevT = t;
          if (t > 9000) break;
        }
      }
      if (bestPick) {
        this.lastPicked = bestPick;
        return { x: bestPick.x, y: bestPick.z };
      }
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.smoothTarget.y);
      const point = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(plane, point)) return { x: point.x, y: point.z };
      return { x: this.world.hero.x, y: this.world.hero.y };
    }

    worldToScreen(point) {
      const v = new THREE.Vector3(point.x, this.groundHeight(point.x, point.y) + 80, point.y).project(this.camera);
      const r = this.canvas.getBoundingClientRect();
      return { x: r.left + (v.x + 1) * r.width / 2, y: r.top + (1 - v.y) * r.height / 2 };
    }

    onOrbitDown(e) {
      if (e.button !== 1) {
        if (e.button === 0 && !this.placement?.active) {
          const point = this.screenToWorld(e.clientX, e.clientY);
          if (this.lastPicked?.kind === 'enemy') this.markOrder(point.x, point.y, 'attack');
        }
        return;
      }
      e.preventDefault();
      this.pointerDown = { x: e.clientX, y: e.clientY, id: e.pointerId };
      this.canvas.setPointerCapture?.(e.pointerId);
    }

    onOrbitMove(e) {
      if (!this.pointerDown || this.pointerDown.id !== e.pointerId) return;
      const dx = e.clientX - this.pointerDown.x;
      const dy = e.clientY - this.pointerDown.y;
      this.pointerDown.x = e.clientX;
      this.pointerDown.y = e.clientY;
      this.yaw -= dx * 0.006;
      this.pitch = clamp(this.pitch + dy * 0.004, 0.28, 1.28);
    }

    onOrbitUp(e) {
      if (this.pointerDown?.id === e.pointerId) this.pointerDown = null;
    }

    onWheel(e) {
      e.preventDefault();
      this.distance = clamp(this.distance * (1 + Math.sign(e.deltaY) * 0.1), 360, 3600);
    }

    onCameraKey(e) {
      if (e.code === 'KeyZ' || e.code === 'KeyC') {
        this.orbitKeys.add(e.code);
        e.preventDefault();
      }
    }

    onCameraKeyUp(e) {
      this.orbitKeys.delete(e.code);
    }

    markOrder(x, z, kind = 'move') {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      if (this.lastOrder && performance.now() - this.lastOrder.at < 120 && Math.hypot(x - this.lastOrder.x, z - this.lastOrder.z) < 12) return;
      this.lastOrder = { x, z, at: performance.now() };
      const color = kind === 'attack' ? '#ff754e' : '#f3cf78';
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
      const innerMat = mat.clone();
      innerMat.opacity = 0.6;
      const group = new THREE.Group();
      const outer = new THREE.Mesh(GEO.diamond, mat);
      outer.rotation.x = -Math.PI / 2;
      const inner = new THREE.Mesh(GEO.diamond, innerMat);
      inner.rotation.x = -Math.PI / 2;
      inner.scale.setScalar(0.42);
      inner.position.y = 0.6;
      group.add(outer, inner);
      group.position.set(x, this.groundHeight(x, z) + 5, z);
      this.fxGroup.add(group);
      this.reticles.push({ group, mat, innerMat, t: 0, dur: 0.5 });
      if (this.reticles.length > 10) this.removeReticle(this.reticles.shift());
    }

    removeReticle(item) {
      if (!item) return;
      this.fxGroup.remove(item.group);
      item.mat.dispose();
      item.innerMat.dispose();
    }

    spawnSlash(x, y, z, facing, type) {
      if (Math.hypot(x - this.smoothTarget.x, z - this.smoothTarget.z) > 850) return;
      const colors = {
        sword: ['#4cdfff', '#ffffff'], hammer: ['#ffd24a', '#fff0a7'],
        scimitar: ['#ff9a2a', '#ffe17a'], dagger: ['#ff9a2a', '#ffe17a'],
        axe: ['#ff5a1e', '#ffc457'], club: ['#ff4b1a', '#ffa75f'],
        greatsword: ['#ff5a1e', '#ffc457'], shard: ['#9fe8ff', '#ffffff'],
      }[type] || ['#f8e6ae', '#ffffff'];
      const a = new THREE.MeshBasicMaterial({ color: colors[0], transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const b = new THREE.MeshBasicMaterial({ color: colors[1], transparent: true, opacity: 0.76, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const group = new THREE.Group();
      const arc = new THREE.Mesh(GEO.slash, a);
      const core = new THREE.Mesh(GEO.slash, b);
      core.scale.setScalar(0.84);
      core.position.z = 1;
      group.add(arc, core);
      group.position.set(x + Math.cos(facing) * 54, y + 80, z + Math.sin(facing) * 54);
      group.rotation.y = Math.PI / 2 - facing;
      this.fxGroup.add(group);
      this.slashes.push({ group, a, b, t: 0, dur: 0.25 });
      if (this.slashes.length > 24) this.removeSlash(this.slashes.shift());
    }

    removeSlash(item) {
      if (!item) return;
      this.fxGroup.remove(item.group);
      item.a.dispose();
      item.b.dispose();
    }

    updateCombatEffects(dt) {
      for (const item of this.reticles) {
        item.t += dt;
        const k = Math.min(1, item.t / item.dur);
        const size = 30 + 18 * (1 - (1 - k) ** 2);
        item.group.scale.set(size, size, size);
        item.group.rotation.y = k * Math.PI * 1.3;
        item.mat.opacity = 0.94 * (1 - k);
        item.innerMat.opacity = 0.6 * (1 - k);
      }
      const oldReticles = this.reticles.filter((e) => e.t >= e.dur);
      oldReticles.forEach((e) => this.removeReticle(e));
      this.reticles = this.reticles.filter((e) => e.t < e.dur);
      for (const item of this.slashes) {
        item.t += dt;
        const k = Math.min(1, item.t / item.dur);
        item.group.scale.setScalar(75 + 35 * k);
        item.group.rotation.z = (k - 0.5) * 0.9;
        item.a.opacity = 0.92 * (1 - k);
        item.b.opacity = 0.76 * (1 - k);
      }
      const oldSlashes = this.slashes.filter((e) => e.t >= e.dur);
      oldSlashes.forEach((e) => this.removeSlash(e));
      this.slashes = this.slashes.filter((e) => e.t < e.dur);
    }

    updateCamera(dt) {
      if (this.orbitKeys.has('KeyZ')) this.yaw += dt * 1.3;
      if (this.orbitKeys.has('KeyC')) this.yaw -= dt * 1.3;
      const view = this.view();
      const targetX = view.x;
      const targetZ = view.y;
      const targetY = this.groundHeight(targetX, targetZ) + 35;
      const isPlacement = this.placement?.active && this.placement.camera;
      if (!isPlacement && Math.hypot(targetX - this.smoothTarget.x, targetZ - this.smoothTarget.z) > 900) {
        this.smoothTarget.set(targetX, targetY, targetZ);
        this.camLift = 0;
        this.firstChunks = true;
        this.rebuildQueue.length = 0;
        this.lodDown.length = 0;
        this.shadowDirty = true;
      }
      let wantedDistance = this.distance;
      let wantedPitch = this.pitch;
      if (isPlacement) {
        const worldWidth = this.width / Math.max(0.04, this.placement.camera.scale);
        wantedDistance = clamp(worldWidth * 0.78, 1400, 5200);
        wantedPitch = 1.04;
      }
      const follow = 1 - Math.exp(-dt * (isPlacement ? 5 : 11));
      this.smoothTarget.x += (targetX - this.smoothTarget.x) * follow;
      this.smoothTarget.z += (targetZ - this.smoothTarget.z) * follow;
      this.smoothTarget.y += (targetY - this.smoothTarget.y) * follow;
      this.cameraDistance += (wantedDistance - this.cameraDistance) * follow;
      this.cameraPitch += (wantedPitch - this.cameraPitch) * follow;
      const horizontal = this.cameraDistance * Math.cos(this.cameraPitch);
      this.camera.position.set(
        this.smoothTarget.x + Math.sin(this.yaw) * horizontal,
        this.smoothTarget.y + Math.sin(this.cameraPitch) * this.cameraDistance,
        this.smoothTarget.z + Math.cos(this.yaw) * horizontal,
      );
      // The camera never dips under a hill.
      const camGround = this.groundHeight(this.camera.position.x, this.camera.position.z);
      const need = Math.max(0, camGround + 170 - this.camera.position.y);
      this.camLift += (need - this.camLift) * (1 - Math.exp(-dt * 12));
      this.camera.position.y += this.camLift;
      this.camera.lookAt(this.smoothTarget);
      // Snap the shadow frustum so shadows stay rock-steady while you move.
      const snap = 12;
      const sx = Math.round(this.smoothTarget.x / snap) * snap;
      const sz = Math.round(this.smoothTarget.z / snap) * snap;
      if (sx !== this.sunSnap.x || sz !== this.sunSnap.z) { this.sunSnap.set(sx, 0, sz); this.shadowDirty = true; }
      this.sun.position.set(sx - 1500, this.smoothTarget.y + 2800, sz + 1200);
      this.sun.target.position.set(sx, this.smoothTarget.y, sz);
      this.sun.target.updateMatrixWorld();
      const hero = this.world.hero;
      this.cut.uHero.value.set(hero.x, this.groundHeight(hero.x, hero.y) + 75, hero.y);
      this.cut.uCam.value.copy(this.camera.position);
      this.cut.uRadius.value = isPlacement ? 0 : clamp(this.cameraDistance * 0.13, 90, 230);
      this.fill.position.set(this.smoothTarget.x + 1500, this.smoothTarget.y + 1200, this.smoothTarget.z - 1400);
      this.fill.target.position.copy(this.smoothTarget);
      this.fill.target.updateMatrixWorld();
      this.sky.position.copy(this.camera.position);
    }

    colorForTerrain(x, z, terrain, h = 0) {
      const biome = I.biomeAt(x, z);
      const c = new THREE.Color(
        biome === 'Forest' ? '#4c7c40' : biome === 'Lava' ? '#5c4a44' : biome === 'Desert' ? '#cda55e' : biome === 'Frost' ? '#a9bfc9' : '#69a04b',
      );
      const n = hash(Math.floor(x / 35), Math.floor(z / 35));
      c.multiplyScalar(0.9 + n * 0.2);
      if (biome === 'Lava') {
        const crack = hash(Math.floor(x / 90), Math.floor(z / 90));
        if (crack > 0.86) c.lerp(new THREE.Color('#c65a2e'), 0.5);
      }
      if (biome === 'Frost' && h >= 60) c.lerp(new THREE.Color('#e6eef2'), 0.55);
      else if (h >= 120) c.lerp(new THREE.Color('#7d7a74'), 0.6);
      if (terrain.kind === 'trail') {
        c.set('#8f8672');
        c.multiplyScalar(0.9 + hash(Math.floor(x / 22), Math.floor(z / 22)) * 0.2);
      }
      if (terrain.kind === 'bridge') c.set('#8a6844');
      if (WATER_KINDS.has(terrain.kind)) c.set('#33565a');
      if (terrain.kind === 'ice') c.set('#a9cdd4');
      if (terrain.kind === 'lava') c.set('#40291f');
      if ((terrain.kind === 'land' || terrain.kind === 'trail') && h <= STEP && this.waterDist(x, z) < 175) {
        c.set('#d6bf86');
        c.multiplyScalar(0.94 + n * 0.1);
      }
      return c;
    }

    buildChunkGroup(cx, cz, lod = 1) {
      const T = this.T;
      const n = CHUNK / BLOCK;
      const cells = n * n;
      const bx0 = cx * n;
      const bz0 = cz * n;
      const hg = new Float32Array((n + 2) * (n + 2));
      for (let j = -1; j <= n; j += 1) {
        for (let k = -1; k <= n; k += 1) hg[(j + 1) * (n + 2) + (k + 1)] = T.heightAtBlock(bx0 + k, bz0 + j);
      }
      const caps = new THREE.InstancedMesh(GEO.box, this.capMat, cells);
      const bodies = new THREE.InstancedMesh(GEO.box, this.bodyMat, cells);
      const dirt = new THREE.Color('#6b5136');
      const stone = new THREE.Color('#6d6a66');
      const col = new THREE.Color();
      let i = 0;
      for (let j = 0; j < n; j += 1) {
        for (let k = 0; k < n; k += 1) {
          const lx = (k + 0.5) * BLOCK;
          const lz = (j + 0.5) * BLOCK;
          const x = cx * CHUNK + lx;
          const z = cz * CHUNK + lz;
          const terrain = I.terrainAt(x, z);
          const h = hg[(j + 1) * (n + 2) + (k + 1)];
          const low = Math.min(h, hg[(j + 1) * (n + 2) + k], hg[(j + 1) * (n + 2) + (k + 2)], hg[j * (n + 2) + (k + 1)], hg[(j + 2) * (n + 2) + (k + 1)]) - STEP;
          col.copy(this.colorForTerrain(x, z, terrain, h));
          col.multiplyScalar(0.93 + hash(x * 0.37, z * 0.53) * 0.13);
          this.tmpPosition.set(lx, h - CAP / 2, lz);
          this.tmpScale.set(BLOCK, CAP, BLOCK);
          this.tmpMatrix.compose(this.tmpPosition, this.tmpQuaternion, this.tmpScale);
          caps.setMatrixAt(i, this.tmpMatrix);
          caps.setColorAt(i, col);
          const bodyH = Math.max(4, h - CAP - low);
          this.tmpPosition.set(lx, h - CAP - bodyH / 2, lz);
          this.tmpScale.set(BLOCK, bodyH, BLOCK);
          this.tmpMatrix.compose(this.tmpPosition, this.tmpQuaternion, this.tmpScale);
          bodies.setMatrixAt(i, this.tmpMatrix);
          col.copy(dirt).lerp(stone, clamp(bodyH / 170, 0.25, 0.92));
          if (terrain.kind === 'trail') col.lerp(stone, 0.5);
          if (WATER_KINDS.has(terrain.kind)) col.set('#4a5a52');
          if (terrain.kind === 'lava') col.set('#33231d');
          bodies.setColorAt(i, col);
          i += 1;
        }
      }
      for (const m of [caps, bodies]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.receiveShadow = true;
        m.castShadow = true;
        m.computeBoundingSphere();
      }
      const group = new THREE.Group();
      group.position.set(cx * CHUNK, 0, cz * CHUNK);
      group.add(caps, bodies);
      if (lod > 0) group.add(this.buildFoliage(cx, cz));
      caps.updateMatrixWorld(true);
      return { group, caps };
    }

    buildChunk(cx, cz, lod = 1) {
      const key = `${cx},${cz}`;
      if (this.chunks.has(key)) return;
      const { group, caps } = this.buildChunkGroup(cx, cz, lod);
      this.landGroup.add(group);
      this.groundMeshes.push(caps);
      this.chunks.set(key, { group, caps, key, cx, cz, lod });
      this.shadowDirty = true;
    }

    disposeChunk(chunk) {
      this.landGroup.remove(chunk.group);
      this.groundMeshes = this.groundMeshes.filter((m) => m !== chunk.caps);
      chunk.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    }

    // Rebuild in place (build the new one first, then swap) so the ground never flashes empty.
    rebuildChunk(cx, cz, lodOverride) {
      const key = `${cx},${cz}`;
      const old = this.chunks.get(key);
      if (!old) return;
      const lod = lodOverride ?? old.lod;
      const { group, caps } = this.buildChunkGroup(cx, cz, lod);
      this.disposeChunk(old);
      this.landGroup.add(group);
      this.groundMeshes.push(caps);
      this.chunks.set(key, { group, caps, key, cx, cz, lod });
      this.shadowDirty = true;
    }

    buildFoliage(cx, cz) {
      const T = this.T;
      const trunks = new THREE.InstancedMesh(GEO.box, this.trunkMat, 70);
      const leaves = new THREE.InstancedMesh(GEO.box, this.leafMat, 260);
      const tufts = new THREE.InstancedMesh(GEO.box, this.leafMat, 170);
      const rocks = new THREE.InstancedMesh(GEO.box, this.rockMat, 150);
      const heads = new THREE.InstancedMesh(GEO.box, this.leafMat, 80);
      const embers = new THREE.InstancedMesh(GEO.box, this.emberMat, 44);
      const c = { t: 0, l: 0, g: 0, r: 0, hd: 0, em: 0 };
      const cap = { t: 70, l: 260, g: 170, r: 150, hd: 80, em: 44 };
      const set = (mesh, k, x, y, z, sx, sy, sz, color, yaw = 0) => {
        if (c[k] >= cap[k]) return;
        this.tmpPosition.set(x - cx * CHUNK, y, z - cz * CHUNK);
        this.tmpScale.set(sx, sy, sz);
        this.tmpEuler.set(0, yaw, 0);
        this.tmpQuaternion.setFromEuler(this.tmpEuler);
        this.tmpMatrix.compose(this.tmpPosition, this.tmpQuaternion, this.tmpScale);
        mesh.setMatrixAt(c[k], this.tmpMatrix);
        if (color) mesh.setColorAt(c[k], this.tmpColor.set(color));
        this.tmpQuaternion.identity();
        c[k] += 1;
      };
      const n = CHUNK / BLOCK;
      for (let j = 0; j < n; j += 1) {
        for (let k = 0; k < n; k += 1) {
          const bx = cx * n + k;
          const bz = cz * n + j;
          const o = T.flora(bx, bz);
          const x = (bx + 0.5) * BLOCK;
          const z = (bz + 0.5) * BLOCK;
          const h = T.heightAtBlock(bx, bz);
          if (o) {
            const { seed, seed2, seed3, biome } = o;
            if (o.type === 'cactus') {
              const ch = 52 + seed2 * 40;
              set(leaves, 'l', x, h + ch / 2, z, 20, ch, 20, '#4d7d3a');
              set(leaves, 'l', x - 17, h + ch * 0.45, z, 22, 13, 13, '#4d7d3a');
              set(leaves, 'l', x - 24, h + ch * 0.45 + 13, z, 12, 26, 12, '#578a42');
              set(heads, 'hd', x, h + ch + 5, z, 9, 7, 9, '#e0789a');
            } else if (o.type === 'spire') {
              const sh = 60 + seed2 * 70;
              set(rocks, 'r', x, h + sh / 2, z, 30, sh, 30, '#2e2a28', seed * 3);
              set(rocks, 'r', x + 6, h + sh + 8, z - 4, 16, 18, 16, '#3a3532', seed * 5);
              set(embers, 'em', x, h + sh + 20, z, 8, 6, 8, '#ff6a1e');
            } else if (o.type === 'boulder') {
              const bs = 56 + seed2 * 24;
              const rc = biome === 'Frost' ? '#c8d4d6' : biome === 'Lava' ? '#3a3330' : biome === 'Desert' ? '#a58f66' : '#7e7c74';
              set(rocks, 'r', x, h + bs * 0.4, z, bs, bs * 0.8, bs * 0.9, rc, seed3 * 6);
              set(rocks, 'r', x + 8, h + bs * 0.95, z - 6, bs * 0.6, bs * 0.5, bs * 0.55, rc, seed3 * 6 + 0.6);
              if (biome !== 'Desert' && biome !== 'Lava') set(tufts, 'g', x - bs * 0.3, h + bs * 0.82, z + 4, bs * 0.4, 8, bs * 0.3, biome === 'Frost' ? '#dfeceb' : '#5d9a40');
            } else {
              const pine = o.type === 'pine';
              const th = 56 + seed2 * 46;
              set(trunks, 't', x, h + th / 2, z, 20, th, 20);
              if (pine) {
                const w0 = 86 + seed * 30;
                const leaf = biome === 'Frost' ? '#5d8a76' : '#3d7a36';
                set(leaves, 'l', x, h + th + 18, z, w0, 30, w0, leaf);
                set(leaves, 'l', x, h + th + 48, z, w0 * 0.68, 28, w0 * 0.68, leaf);
                set(leaves, 'l', x, h + th + 76, z, w0 * 0.4, 26, w0 * 0.4, biome === 'Frost' ? '#e8f2f0' : '#4b8c3c');
              } else {
                const leaf = seed < 0.08 ? '#3c7a34' : '#4f9040';
                const size = 74 + seed2 * 36;
                set(leaves, 'l', x, h + th + size * 0.3, z, size, size * 0.7, size, leaf);
                set(leaves, 'l', x + 10, h + th + size * 0.72, z - 8, size * 0.58, size * 0.42, size * 0.58, '#5da245');
                set(leaves, 'l', x - 14, h + th + size * 0.5, z + 10, size * 0.4, size * 0.34, size * 0.4, leaf);
              }
            }
            continue;
          }
          // Decoration that never blocks movement.
          if (T.siteCleared(x, z)) continue;
          const kind = I.terrainAt(x, z).kind;
          const seed = hash(x * 0.11, z * 0.13);
          const seed2 = hash(x * 0.31 + 7, z * 0.17 + 3);
          const jx = (hash(x, z * 0.7) - 0.5) * 26;
          const jz = (hash(x * 0.7, z) - 0.5) * 26;
          if (kind === 'trail') {
            if (seed > 0.72) {
              const sz = 8 + seed2 * 10;
              set(rocks, 'r', x + jx, h + sz / 2, z + jz, sz, sz * 0.7, sz, '#7e7c74', seed * 3);
            }
            continue;
          }
          if (kind !== 'land') continue;
          const biome = I.biomeAt(x, z);
          const beach = h <= STEP && T.waterDist(x, z) < 175;
          if (seed <= 0.68 || I.nearestTrail(x, z) <= 90) continue;
          if (biome === 'Lava') {
            set(embers, 'em', x + jx, h + 4, z + jz, 9, 5, 9, seed2 > 0.5 ? '#ff6a1e' : '#ffb13c');
          } else if (biome === 'Desert') {
            const tall = 12 + seed2 * 12;
            set(tufts, 'g', x + jx, h + tall / 2, z + jz, 5, tall, 5, '#d8b25a');
          } else {
            const tall = 13 + seed2 * 13;
            set(tufts, 'g', x + jx, h + tall / 2, z + jz, 5, tall, 5, biome === 'Frost' ? '#dfeceb' : '#79b04b');
            if (seed > 0.93 && !beach) {
              const petals = ['#e05a5a', '#f2d04a', '#f5f0e6', '#b07fe8'][(seed * 97) | 0];
              set(heads, 'hd', x + jx, h + tall + 4, z + jz, 8, 6, 8, petals);
            } else if (seed2 > 0.9) {
              const sz = 9 + seed2 * 8;
              set(rocks, 'r', x - jx, h + sz / 2, z - jz, sz, sz * 0.75, sz, biome === 'Frost' ? '#c8d4d6' : '#847f72', seed * 3);
            }
          }
        }
      }
      trunks.count = c.t;
      leaves.count = c.l;
      tufts.count = c.g;
      rocks.count = c.r;
      heads.count = c.hd;
      embers.count = c.em;
      const group = new THREE.Group();
      const shadowed = new Set([trunks, leaves, rocks]);
      for (const m of [trunks, leaves, tufts, rocks, heads, embers]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.castShadow = shadowed.has(m);
        m.receiveShadow = true;
        m.computeBoundingSphere();
        group.add(m);
      }
      group.position.set(0, 0, 0);
      group.matrixAutoUpdate = true;
      group.position.set(0, 0, 0);
      return group;
    }

    queueLodDown(cx, cz) {
      const key = `${cx},${cz}`;
      if (!this.lodDown.includes(key)) this.lodDown.push(key);
    }

    queueRebuild(cx, cz) {
      const key = `${cx},${cz}`;
      if (!this.rebuildQueue.includes(key)) this.rebuildQueue.push(key);
    }

    ensureChunks(x, z) {
      const T = this.T;
      const cx = Math.floor(x / CHUNK);
      const cz = Math.floor(z / CHUNK);
      for (const d of T.consumeDirty()) {
        if (d.all) {
          for (const [, c] of this.chunks) this.queueRebuild(c.cx, c.cz);
          continue;
        }
        const x0 = Math.floor(d.x0 / CHUNK);
        const x1 = Math.floor(d.x1 / CHUNK);
        const z0 = Math.floor(d.z0 / CHUNK);
        const z1 = Math.floor(d.z1 / CHUNK);
        for (let j = z0; j <= z1; j += 1) for (let i = x0; i <= x1; i += 1) if (this.chunks.has(`${i},${j}`)) this.queueRebuild(i, j);
      }
      // The nearest chunks to the hero rebuild first.
      this.rebuildQueue.sort((a, b) => {
        const [ax, az] = a.split(',').map(Number);
        const [bx, bz] = b.split(',').map(Number);
        return (ax - cx) ** 2 + (az - cz) ** 2 - ((bx - cx) ** 2 + (bz - cz) ** 2);
      });
      for (let n = 0; n < 2 && this.rebuildQueue.length; n += 1) {
        const [rx, rz] = this.rebuildQueue.shift().split(',').map(Number);
        const c = this.chunks.get(`${rx},${rz}`);
        if (!c) continue;
        const near = Math.max(Math.abs(rx + 0.5 - x / CHUNK), Math.abs(rz + 0.5 - z / CHUNK)) <= 3.4;
        this.rebuildChunk(rx, rz, near ? 1 : c.lod);
      }
      if (this.lodDown.length && !this.rebuildQueue.length) {
        const [lx, lz] = this.lodDown.shift().split(',').map(Number);
        const c = this.chunks.get(`${lx},${lz}`);
        if (c && c.lod === 1) this.rebuildChunk(lx, lz, 0);
      }
      const radius = clamp(Math.ceil((this.cameraDistance * 2.0) / CHUNK), 4, 6);
      const hx = x / CHUNK;
      const hz = z / CHUNK;
      const distC = (c) => Math.max(Math.abs(c.cx + 0.5 - hx), Math.abs(c.cz + 0.5 - hz));
      const missing = [];
      for (let j = cz - radius; j <= cz + radius; j += 1) {
        for (let i = cx - radius; i <= cx + radius; i += 1) {
          if (!this.chunks.has(`${i},${j}`)) missing.push([i, j, (i - cx) ** 2 + (j - cz) ** 2]);
        }
      }
      missing.sort((a, b) => a[2] - b[2]);
      const budget = this.firstChunks ? Math.min(missing.length, 49) : 2;
      for (let n = 0; n < Math.min(budget, missing.length); n += 1) {
        const [mx, mz] = missing[n];
        this.buildChunk(mx, mz, Math.max(Math.abs(mx + 0.5 - hx), Math.abs(mz + 0.5 - hz)) <= 3.4 ? 1 : 0);
      }
      this.firstChunks = false;
      // Trees fade in as you approach and are dropped far away (with hysteresis, so the boundary never thrashes).
      if (this.frame % 6 === 0) {
        for (const [, c] of this.chunks) {
          const d = distC(c);
          if (c.lod === 0 && d <= 3.0) this.queueRebuild(c.cx, c.cz);
          else if (c.lod === 1 && d > 3.9) this.queueLodDown(c.cx, c.cz);
        }
      }
      for (const [key, chunk] of this.chunks) {
        if (Math.abs(chunk.cx - cx) <= radius + 1 && Math.abs(chunk.cz - cz) <= radius + 1) continue;
        this.disposeChunk(chunk);
        this.chunks.delete(key);
      }
      // Distance haze hides the edge of the loaded world at any zoom.
      const reach = radius * CHUNK;
      this.scene.fog.near = reach * 0.6;
      this.scene.fog.far = reach * 0.97;
      const centerKey = `${cx},${cz}`;
      if (this.featureKey !== centerKey) {
        this.featureKey = centerKey;
        this.buildFeatures(cx * CHUNK + CHUNK / 2, cz * CHUNK + CHUNK / 2);
      }
    }

    makeRibbon(points, width, material) {
      const pos = [];
      const idx = [];
      for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        const a = points[Math.max(0, i - 1)];
        const b = points[Math.min(points.length - 1, i + 1)];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        const ox = (-dz / len) * width / 2;
        const oz = (dx / len) * width / 2;
        pos.push(p.x + ox, p.y, p.z + oz, p.x - ox, p.y, p.z - oz);
        if (i < points.length - 1) {
          const n = i * 2;
          idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = true;
      return mesh;
    }

    disposeGroup(group) {
      group.traverse((o) => {
        if (!o.isMesh && !o.isSprite) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          const shared = m === this.capMat || m === this.bodyMat || m === this.leafMat ||
            m === this.trunkMat || m === this.rockMat || m === this.vcMat || m === this.vcNoCutMat ||
            m === this.weaponMat || m === this.emberMat || [...this.materials.values()].includes(m);
          if (!shared) {
            if (m.map && !m.userData.shared) m.map.dispose();
            m.dispose();
          }
        }
        if (o.geometry && !SHARED_GEOS.has(o.geometry)) o.geometry.dispose();
      });
      group.clear();
    }

    buildFeatures(centerX, centerZ) {
      this.disposeGroup(this.featureGroup);
      this.waterMeshes = [];
      this.lavaMats = [];
      this.lavaLights = [];
      this.lavaPools = [];
      this.sparkData = [];
      this.sparkles = null;
      const reach = 2700;
      const riverPoints = [];
      for (let z = centerZ - reach; z <= centerZ + reach; z += 56) {
        riverPoints.push({ x: I.RIVER_X(z), y: -12, z });
      }
      const riverDeep = this.makeRibbon(riverPoints, 352, new THREE.MeshStandardMaterial({ color: '#1e4a5e', roughness: 0.4, metalness: 0.1, side: THREE.DoubleSide }));
      riverDeep.position.y = -3;
      const riverTop = this.makeRibbon(riverPoints, 330, new THREE.MeshStandardMaterial({ color: '#3d94ad', roughness: 0.15, metalness: 0.25, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
      this.featureGroup.add(riverDeep, riverTop);
      this.waterMeshes.push(riverDeep, riverTop);

      for (const sourceY of [-4800, -2400]) {
        const creekZ = sourceY - 490;
        if (Math.abs(creekZ - centerZ) > reach) continue;
        const pts = [];
        const maxX = I.RIVER_X(creekZ) + 30;
        for (let x = -6000; x <= maxX; x += 72) pts.push({ x, y: -12, z: I.CREEK_Y({ y: sourceY }, x) });
        const creek = this.makeRibbon(pts, 148, new THREE.MeshStandardMaterial({ color: '#3f8b9c', roughness: 0.2, metalness: 0.2, transparent: true, opacity: 0.92, side: THREE.DoubleSide }));
        this.featureGroup.add(creek);
        this.waterMeshes.push(creek);
      }
      for (const lake of I.WATER_LAKES) {
        if (Math.hypot(lake.x - centerX, lake.y - centerZ) > reach + Math.max(lake.rx, lake.ry)) continue;
        const isIce = lake.kind === 'ice';
        const rim = new THREE.Mesh(GEO.circleHi, new THREE.MeshStandardMaterial({ color: '#cdbb8a', roughness: 1 }));
        rim.rotation.x = -Math.PI / 2;
        rim.scale.set(lake.rx + 26, lake.ry + 26, 1);
        rim.position.set(lake.x, -13.5, lake.y);
        rim.receiveShadow = true;
        this.featureGroup.add(rim);
        const water = new THREE.Mesh(
          GEO.circleHi,
          new THREE.MeshStandardMaterial({ color: isIce ? '#a7cbd2' : lake.kind === 'oasis' ? '#3b94a8' : '#41879b', roughness: isIce ? 0.3 : 0.15, metalness: 0.22, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
        );
        water.rotation.x = -Math.PI / 2;
        water.scale.set(lake.rx, lake.ry, 1);
        water.position.set(lake.x, -11, lake.y);
        this.featureGroup.add(water);
        this.waterMeshes.push(water);
        if (isIce) {
          const crackMat = this.material('#e3f7f6', { emissive: '#9edee7', emissiveIntensity: 0.25 });
          for (let k = 0; k < 3; k += 1) {
            const crack = new THREE.Mesh(GEO.box, crackMat);
            crack.scale.set(lake.rx * (0.4 + k * 0.1), 2, 5);
            crack.position.set(lake.x + (k - 1) * 46, -9.5, lake.y + (k - 1) * 36);
            crack.rotation.y = -0.28 + k * 0.14;
            this.featureGroup.add(crack);
          }
        }
      }
      for (const region of I.REGIONS) {
        const lx = region.x + 570;
        const lz = region.y + 530;
        if (region.name !== 'Lava' || Math.hypot(lx - centerX, lz - centerZ) > reach + 300) continue;
        const crust = new THREE.Mesh(GEO.circleHi, new THREE.MeshStandardMaterial({ color: '#241d1b', roughness: 1 }));
        crust.rotation.x = -Math.PI / 2;
        crust.scale.set(272, 192, 1);
        crust.position.set(lx, -13, lz);
        this.featureGroup.add(crust);
        const lavaMat = new THREE.MeshStandardMaterial({ color: '#dd5e3e', emissive: '#ff4b1a', emissiveIntensity: 1.1, roughness: 0.35, side: THREE.DoubleSide });
        const lava = new THREE.Mesh(GEO.circleHi, lavaMat);
        lava.rotation.x = -Math.PI / 2;
        lava.scale.set(250, 172, 1);
        lava.position.set(lx, -10, lz);
        this.featureGroup.add(lava);
        this.lavaMats.push({ mat: lavaMat, phase: hash(lx, lz) * 6 });
        this.lavaPools.push({ x: lx, z: lz });
        const glow = new THREE.PointLight('#ff5727', 42, 780, 2);
        glow.position.set(lx, 80, lz);
        this.featureGroup.add(glow);
        this.lavaLights.push({ light: glow, phase: hash(lz, lx) * 6 });
      }

      for (const bridge of I.WATER_BRIDGES) {
        if (Math.hypot(bridge.x - centerX, bridge.y - centerZ) > reach + 450) continue;
        const group = new THREE.Group();
        const acrossX = bridge.axis === 'x';
        const deckMat = this.material('#a67b4b');
        const plankMat = this.material('#7a5636');
        const railMat = this.material('#5f4128');
        const stoneMat = this.material('#7b766c');
        const len = 410;
        const wid = 190;
        const deck = new THREE.Mesh(GEO.box, deckMat);
        deck.scale.set(acrossX ? len : wid, 18, acrossX ? wid : len);
        deck.position.y = -9;
        deck.castShadow = true;
        deck.receiveShadow = true;
        group.add(deck);
        for (let k = -9; k <= 9; k += 1) {
          const plank = new THREE.Mesh(GEO.box, plankMat);
          plank.scale.set(acrossX ? 18 : wid - 14, 1.5, acrossX ? wid - 14 : 18);
          plank.position.set(acrossX ? k * 21.5 : 0, 0, acrossX ? 0 : k * 21.5);
          group.add(plank);
        }
        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(GEO.box, railMat);
          rail.scale.set(acrossX ? len : 12, 12, acrossX ? 12 : len);
          rail.position.set(acrossX ? 0 : side * (wid / 2 - 8), 34, acrossX ? side * (wid / 2 - 8) : 0);
          rail.castShadow = true;
          group.add(rail);
          for (const e of [-1, 0, 1]) {
            const post = new THREE.Mesh(GEO.box, railMat);
            post.scale.set(12, 36, 12);
            post.position.set(acrossX ? e * len * 0.42 : side * (wid / 2 - 8), 18, acrossX ? side * (wid / 2 - 8) : e * len * 0.42);
            group.add(post);
          }
        }
        for (const end of [-1, 1]) {
          const pier = new THREE.Mesh(GEO.box, stoneMat);
          pier.scale.set(acrossX ? 32 : wid + 12, 60, acrossX ? wid + 12 : 32);
          pier.position.set(acrossX ? end * 70 : 0, -42, acrossX ? 0 : end * 70);
          group.add(pier);
        }
        this.bake(group, this.vcNoCutMat);
        group.position.set(bridge.x, 0, bridge.y);
        this.featureGroup.add(group);
      }

      const sparks = new THREE.InstancedMesh(GEO.box, new THREE.MeshBasicMaterial({ color: '#dff4ff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), 64);
      let sn = 0;
      for (let n = 0; n < 40 && sn < 64; n += 1) {
        const z = centerZ - reach + hash(n, 3) * reach * 2;
        const x = I.RIVER_X(z) + (hash(n, 9) - 0.5) * 260;
        this.sparkData.push({ x, z, phase: hash(n, 1) * 6.28, speed: 14 + hash(n, 2) * 20 });
        sn += 1;
      }
      for (const lake of I.WATER_LAKES) {
        if (sn >= 64 || lake.kind === 'ice') continue;
        if (Math.hypot(lake.x - centerX, lake.y - centerZ) > reach) continue;
        for (let n = 0; n < 6 && sn < 64; n += 1) {
          this.sparkData.push({ x: lake.x + (hash(sn, 5) - 0.5) * lake.rx, z: lake.y + (hash(sn, 6) - 0.5) * lake.ry, phase: hash(sn, 1) * 6.28, speed: 6 });
          sn += 1;
        }
      }
      sparks.count = sn;
      sparks.frustumCulled = false;
      this.sparkles = sparks;
      this.featureGroup.add(sparks);
    }

    makeParticles(max) {
      const mesh = new THREE.InstancedMesh(GEO.box, new THREE.MeshLambertMaterial({ color: '#ffffff' }), max);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < max; i += 1) mesh.setMatrixAt(i, zero);
      mesh.instanceMatrix.needsUpdate = true;
      this.fxGroup.add(mesh);
      return {
        mesh, max, cursor: 0,
        px: new Float32Array(max), py: new Float32Array(max), pz: new Float32Array(max),
        vx: new Float32Array(max), vy: new Float32Array(max), vz: new Float32Array(max),
        life: new Float32Array(max), maxLife: new Float32Array(max),
        grav: new Float32Array(max), size: new Float32Array(max),
      };
    }

    setupBraziers() {
      const base = new THREE.InstancedMesh(GEO.box, this.material('#77716a'), 192);
      const bowl = new THREE.InstancedMesh(GEO.box, this.material('#343a3a'), 192);
      const grate = new THREE.InstancedMesh(GEO.box, this.material('#1f292b'), 384);
      const flame = new THREE.InstancedMesh(GEO.box, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false }), 576);
      for (const mesh of [base, bowl, grate, flame]) {
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      }
      base.castShadow = true;
      bowl.castShadow = true;
      this.brazierMeshes = { base, bowl, grate, flame };
      this.brazierGroup = new THREE.Group();
      this.brazierGroup.add(base, bowl, grate, flame);
      this.scene.add(this.brazierGroup);
      this.brazierFlames = [];
      this.brazierSources = [];
      this.brazierKey = '';
      this.brazierLights = Array.from({ length: 3 }, () => {
        const light = new THREE.PointLight('#ff9845', 0, 330, 2);
        this.scene.add(light);
        return light;
      });
    }

    renderBraziers(centerX, centerZ) {
      const key = `${Math.floor(centerX / CHUNK)}:${Math.floor(centerZ / CHUNK)}:${this.T.state.rev}`;
      if (this.brazierKey === key) return;
      this.brazierKey = key;
      const sources = this.T.braziers
        .filter((b) => !this.T.siteCleared(b.x, b.z) && Math.hypot(b.x - centerX, b.z - centerZ) < 2600)
        .slice(0, 192);
      const { base, bowl, grate, flame } = this.brazierMeshes;
      const set = (mesh, i, x, y, z, sx, sy, sz) => {
        this.tmpPosition.set(x, y, z);
        this.tmpScale.set(sx, sy, sz);
        this.tmpMatrix.compose(this.tmpPosition, this.tmpQuaternion, this.tmpScale);
        mesh.setMatrixAt(i, this.tmpMatrix);
      };
      this.brazierSources = sources.map((b) => ({ ...b, h: this.groundHeight(b.x, b.z) }));
      this.brazierFlames = [];
      for (let i = 0; i < sources.length; i += 1) {
        const b = this.brazierSources[i];
        set(base, i, b.x, b.h + 10, b.z, 29, 20, 29);
        set(bowl, i, b.x, b.h + 24, b.z, 34, 8, 34);
        set(grate, i * 2, b.x - 9, b.h + 30, b.z, 5, 3, 31);
        set(grate, i * 2 + 1, b.x + 9, b.h + 30, b.z, 5, 3, 31);
        for (let k = 0; k < 3; k += 1) {
          const idx = i * 3 + k;
          this.brazierFlames.push({ x: b.x, z: b.z, h: b.h, k, phase: i * 1.7 + k * 2.1 });
          flame.setColorAt(idx, this.tmpColor.set(['#ff581e', '#ff9b32', '#ffe08a'][k]));
        }
      }
      base.count = sources.length;
      bowl.count = sources.length;
      grate.count = sources.length * 2;
      flame.count = sources.length * 3;
      for (const mesh of [base, bowl, grate]) mesh.instanceMatrix.needsUpdate = true;
      if (flame.instanceColor) flame.instanceColor.needsUpdate = true;
      const closest = [...this.brazierSources].sort((a, b) =>
        Math.hypot(a.x - centerX, a.z - centerZ) - Math.hypot(b.x - centerX, b.z - centerZ));
      for (let i = 0; i < this.brazierLights.length; i += 1) {
        const light = this.brazierLights[i];
        const b = closest[i];
        light.intensity = b && Math.hypot(b.x - centerX, b.z - centerZ) < 950 ? 13 : 0;
        if (b) light.position.set(b.x, b.h + 55, b.z);
      }
      this.shadowDirty = true;
    }

    updateBraziers(dt) {
      const flame = this.brazierMeshes.flame;
      for (let i = 0; i < this.brazierFlames.length; i += 1) {
        const b = this.brazierFlames[i];
        const sway = Math.sin(this.clock * 11 + b.phase) * 3;
        const flicker = 1 + Math.sin(this.clock * 17 + b.phase) * 0.15;
        const size = (b.k === 1 ? 8 : 6) * flicker;
        const height = (b.k === 1 ? 22 : 14) * flicker;
        this.tmpPosition.set(b.x + (b.k - 1) * 6 + sway, b.h + 31 + height / 2 + Math.sin(this.clock * 8 + b.phase) * 2, b.z + (b.k - 1) * 4);
        this.tmpScale.set(size, height, size);
        this.tmpMatrix.compose(this.tmpPosition, this.tmpQuaternion, this.tmpScale);
        flame.setMatrixAt(i, this.tmpMatrix);
      }
      if (this.brazierFlames.length) flame.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < this.brazierLights.length; i += 1) {
        const light = this.brazierLights[i];
        if (light.intensity) light.intensity = 13 + Math.sin(this.clock * 10 + i) * 2.2;
      }
      void dt;
    }

    burst(x, y, z, colors, count, opts = {}) {
      const P = this.particles;
      const speed = opts.speed ?? 160;
      const up = opts.up ?? 160;
      const life = opts.life ?? 0.7;
      const gravity = opts.gravity ?? 520;
      const size = opts.size ?? 9;
      const spread = opts.spread ?? 20;
      for (let n = 0; n < count; n += 1) {
        const i = P.cursor;
        P.cursor = (P.cursor + 1) % P.max;
        const a = Math.random() * TAU;
        const s = speed * (0.35 + Math.random() * 0.85);
        P.px[i] = x + (Math.random() - 0.5) * spread;
        P.py[i] = y + (Math.random() - 0.5) * spread * 0.5;
        P.pz[i] = z + (Math.random() - 0.5) * spread;
        P.vx[i] = Math.cos(a) * s;
        P.vz[i] = Math.sin(a) * s;
        P.vy[i] = up * (0.4 + Math.random() * 0.9);
        P.life[i] = life * (0.6 + Math.random() * 0.7);
        P.maxLife[i] = P.life[i];
        P.grav[i] = gravity;
        P.size[i] = size * (0.6 + Math.random() * 0.8);
        P.mesh.setColorAt(i, this.tmpColor.set(colors[(Math.random() * colors.length) | 0]));
      }
      if (P.mesh.instanceColor) P.mesh.instanceColor.needsUpdate = true;
    }

    updateParticles(dt) {
      const P = this.particles;
      let any = false;
      for (let i = 0; i < P.max; i += 1) {
        if (P.life[i] <= 0) continue;
        any = true;
        P.life[i] -= dt;
        if (P.life[i] <= 0) {
          this.tmpPosition.set(0, -5000, 0);
          this.tmpScale.set(0.001, 0.001, 0.001);
          this.tmpMatrix.compose(this.tmpPosition, this.tmpQuaternion, this.tmpScale);
          P.mesh.setMatrixAt(i, this.tmpMatrix);
          continue;
        }
        P.vy[i] -= P.grav[i] * dt;
        P.px[i] += P.vx[i] * dt;
        P.py[i] += P.vy[i] * dt;
        P.pz[i] += P.vz[i] * dt;
        const k = P.life[i] / P.maxLife[i];
        const s = P.size[i] * (0.4 + 0.6 * k);
        this.tmpPosition.set(P.px[i], P.py[i], P.pz[i]);
        this.tmpScale.set(s, s, s);
        this.tmpMatrix.compose(this.tmpPosition, this.tmpQuaternion, this.tmpScale);
        P.mesh.setMatrixAt(i, this.tmpMatrix);
      }
      if (any) P.mesh.instanceMatrix.needsUpdate = true;
    }

    makeClouds() {
      const group = new THREE.Group();
      const mat = new THREE.MeshLambertMaterial({ color: '#f4f8f8', emissive: '#c8d4d4', emissiveIntensity: 0.35, transparent: true, opacity: 0.92 });
      const clouds = [];
      for (let n = 0; n < 8; n += 1) {
        const c = new THREE.Group();
        const parts = 3 + ((hash(n, 1) * 3) | 0);
        for (let k = 0; k < parts; k += 1) {
          const m = new THREE.Mesh(GEO.box, mat);
          const w = 180 + hash(n, k) * 260;
          m.scale.set(w, 46 + hash(k, n) * 40, 130 + hash(n + k, 4) * 120);
          m.position.set((k - parts / 2) * 170 + hash(k, n + 9) * 60, hash(k * 3, n) * 30, (hash(n, k + 5) - 0.5) * 140);
          c.add(m);
        }
        c.position.set((hash(n, 11) - 0.5) * 6000, 3600 + hash(n, 12) * 520, (hash(n, 13) - 0.5) * 6000);
        group.add(c);
        clouds.push({ g: c, speed: 14 + hash(n, 14) * 16 });
      }
      this.scene.add(group);
      return clouds;
    }

    updateClouds(dt) {
      const tx = this.smoothTarget.x;
      const tz = this.smoothTarget.z;
      for (const c of this.clouds) {
        c.g.position.x += c.speed * dt;
        const wrap = (value, center) => center + (((value - center + 3400) % 6800 + 6800) % 6800) - 3400;
        c.g.position.x = wrap(c.g.position.x, tx);
        c.g.position.z = wrap(c.g.position.z, tz);
      }
    }

    labelTexture(text, color, cache = true) {
      const key = `${text}|${color}`;
      let e = cache ? this.labelCache.get(key) : null;
      if (e) {
        e.used = this.frame;
        return e;
      }
      const str = String(text).slice(0, 30);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(64, str.length * 26 + 44);
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.font = '900 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(20,33,27,.92)';
      ctx.strokeText(str, canvas.width / 2, canvas.height / 2);
      ctx.fillStyle = color;
      ctx.fillText(str, canvas.width / 2, canvas.height / 2);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 2;
      e = { tex, aspect: canvas.width / canvas.height, used: this.frame };
      if (cache) this.labelCache.set(key, e);
      return e;
    }

    makeTextSprite(text, color = '#ffffff', width = 360, height = 76, cache = true) {
      const e = this.labelTexture(String(text).slice(0, 30), color, cache);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: e.tex, transparent: true, depthWrite: false, sizeAttenuation: true }));
      sprite.scale.set(width * 0.38, height * 0.38, 1);
      sprite.userData.shared = true;
      sprite.userData.ownMap = !cache;
      sprite.userData.aspect = e.aspect;
      return sprite;
    }

    setLabel(sprite, text, color) {
      const key = `${String(text).slice(0, 30)}|${color}`;
      if (sprite.userData.key === key) return sprite;
      const e = this.labelTexture(String(text).slice(0, 30), color);
      sprite.material.map = e.tex;
      sprite.material.needsUpdate = true;
      sprite.userData.key = key;
      sprite.userData.aspect = e.aspect;
      return sprite;
    }

    makeHealthBar(width = 100) {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 18;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
      sprite.scale.set(width, width * 0.12, 1);
      sprite.userData.canvas = canvas;
      sprite.userData.ctx = canvas.getContext('2d');
      sprite.userData.texture = texture;
      sprite.userData.last = -1;
      sprite.userData.ownMap = true;
      return sprite;
    }

    paintHealth(sprite, value, color) {
      if (!sprite) return;
      const ctx = sprite.userData.ctx;
      const v = clamp(value, 0, 1);
      if (Math.abs(v - sprite.userData.last) < 0.015 && sprite.userData.fill === color) return;
      sprite.userData.last = v;
      sprite.userData.fill = color;
      ctx.clearRect(0, 0, 128, 18);
      ctx.fillStyle = 'rgba(18,22,20,.9)';
      ctx.fillRect(0, 0, 128, 18);
      ctx.fillStyle = '#31362f';
      ctx.fillRect(3, 3, 122, 12);
      ctx.fillStyle = color;
      ctx.fillRect(4, 4, 120 * v, 10);
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      ctx.fillRect(4, 4, 120 * v, 2);
      sprite.userData.texture.needsUpdate = true;
    }

    box(parent, color, scale, position, options = {}) {
      const mesh = new THREE.Mesh(GEO.box, typeof color === 'string' ? this.material(color, options) : color);
      mesh.scale.set(scale[0], scale[1], scale[2]);
      mesh.position.set(position[0], position[1], position[2]);
      mesh.castShadow = options.castShadow !== false;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    actorModel(kind, team, variant = 'standard', name = '') {
      const rootGroup = new THREE.Group();
      const body = new THREE.Group();
      rootGroup.add(body);
      const shadow = new THREE.Mesh(GEO.circle, this.shadowDiscMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 1.5;
      shadow.scale.set(46, 32, 1);
      rootGroup.add(shadow);

      const v = variant || 'standard';
      let primary = team === 'hero' ? '#3f6d94' : (HERO_COLORS[v] || '#607f70');
      if (team === 'enemy' && kind !== 'soldier') primary = kind === 'ember' ? '#695b52' : kind === 'guardian' ? '#77836c' : FOE_COLORS[kind] || '#a66f54';
      const trim = team === 'hero' ? '#d7ac4b' : team === 'enemy' ? (kind === 'soldier' ? '#8e2f28' : '#593a2e') : '#d7c88e';
      const skin = kind === 'ember' ? '#52423d' : kind === 'guardian' ? '#737e68' : kind === 'frost' ? '#a5cedc' : team === 'enemy' && kind !== 'soldier' ? '#a97855' : '#dfb58a';
      const legC = team === 'enemy' ? '#4e3a2b' : '#33505c';
      const bodyP = [];
      const headP = [];
      const legP = [[], []];
      const armP = [[], []];
      const glowP = [];
      const add = (arr, c, sx, sy, sz, x, y, z, ry = 0, rx = 0, rz = 0) => arr.push({ c, s: [sx, sy, sz], p: [x, y, z], r: [rx, ry, rz] });
      const H = (c, sx, sy, sz, x, y, z) => add(headP, c, sx, sy, sz, x, y - 96, z);

      // Legs hang from the hips (pivot y = 44) so they swing like legs.
      for (const side of [0, 1]) {
        add(legP[side], side ? '#2b4550' : legC, 23, 30, 22, 0, -16, 0);
        add(legP[side], '#3c2c1e', 24, 14, 23, 0, -37, 1);
      }
      add(bodyP, primary, 54, 54, 34, 0, 68, 0);
      add(bodyP, trim, 58, 8, 37, 0, 46, 0);
      add(bodyP, trim, 60, 9, 38, 0, 91, 0);
      // Head: a big cube, eyes sit proud of the face so nothing z-fights.
      H(skin, 42, 40, 40, 0, 114, 0);
      const eyeColor = kind === 'ember' ? '#ffd23c' : kind === 'frost' ? '#e8fbff' : '#1f2d2b';
      H('#f2ede0', 11, 8, 3, -10, 116, 23.2);
      H('#f2ede0', 11, 8, 3, 10, 116, 23.2);
      H(eyeColor, 5, 5, 2, -10, 116, 25.2);
      H(eyeColor, 5, 5, 2, 10, 116, 25.2);
      const gear = team === 'hero' ? '#d7ac4b' : v === 'shield' ? '#8b97a8' : team === 'enemy' && kind !== 'soldier' ? '#563f32' : primary;
      if (team === 'hero') {
        H('#d7ac4b', 46, 10, 44, 0, 139, 0);
        H('#e0b544', 10, 12, 10, 0, 150, 0);
        H('#d7ac4b', 8, 8, 8, -16, 148, 0);
        H('#d7ac4b', 8, 8, 8, 16, 148, 0);
      } else if (v === 'scout' || v === 'sun') {
        H(gear, 46, 12, 44, 0, 140, -1);
        H(gear, 8, 26, 40, -25, 121, 0);
        H(gear, 8, 26, 40, 25, 121, 0);
        H(gear, 46, 26, 8, 0, 121, -24);
      } else if (kind === 'nomad') {
        H('#a33327', 46, 10, 44, 0, 139, 0);
        H('#a33327', 8, 22, 6, 16, 124, -24);
      } else if (kind === 'raider') {
        H('#2e2a33', 44, 10, 8, 0, 108, 24);
        H('#3a3238', 46, 8, 44, 0, 138, 0);
      } else if (kind === 'guardian') {
        H('#d8ad49', 46, 10, 44, 0, 139, 0);
        for (const sx of [-14, 0, 14]) H('#d8ad49', 8, 12, 8, sx, 150, 0);
      } else {
        H(gear, 46, 10, 44, 0, 139, 0);
        H(gear, 46, 22, 8, 0, 123, -24);
      }
      if (kind === 'ember') {
        H('#e8e2d0', 9, 22, 9, -26, 146, 0);
        H('#e8e2d0', 9, 22, 9, 26, 146, 0);
        H('#ffb13c', 7, 7, 3, -10, 116, 28);
        H('#ffb13c', 7, 7, 3, 10, 116, 28);
        add(bodyP, '#5b4b43', 73, 12, 46, 0, 91, -5);
        add(bodyP, '#77695e', 26, 24, 32, -49, 92, 0);
        add(bodyP, '#77695e', 26, 24, 32, 49, 92, 0);
        for (const [gx, gy, sx, sy] of [[-15, 64, 4, 35], [8, 68, 5, 29], [22, 58, 3, 20], [-26, 75, 14, 4]]) {
          add(glowP, '#ff661f', sx, sy, 3, gx, gy, 19);
        }
        for (const side of [-1, 1]) {
          add(glowP, '#ff8c27', 4, 25, 4, side * 38, 64, 19);
          add(glowP, '#ff9f3f', 10, 4, 4, side * 38, 78, 19);
        }
      }
      if (kind === 'frost') {
        for (const sx of [-26, 0, 26]) add(bodyP, '#bfe6f2', 8, 26, 8, sx, 100, -24);
        for (const sx of [-24, 24]) {
          H('#c8edfb', 10, 37, 10, sx, 158, -7);
          H('#e7f7ff', 7, 16, 7, sx, 183, -7);
          add(bodyP, '#a6d9ea', 25, 14, 27, sx * 1.65, 97, -1);
        }
        add(glowP, '#98d9ff', 9, 40, 3, 0, 70, 20);
      }
      if (kind === 'guardian') {
        add(bodyP, '#667a5e', 78, 15, 46, 0, 93, 0);
        for (const sx of [-48, 48]) {
          add(bodyP, '#8a9681', 34, 30, 32, sx, 91, 0);
          add(bodyP, '#5b754e', 26, 7, 35, sx, 108, -3);
        }
        add(bodyP, '#4f6a42', 27, 8, 36, -17, 48, -2);
        add(bodyP, '#4f6a42', 23, 8, 36, 19, 60, -2);
        for (const [gx, gy] of [[0, 73], [-18, 68], [18, 68], [0, 54]]) add(glowP, '#aee683', 5, 11, 3, gx, gy, 20);
      }
      if (kind === 'nomad' || kind === 'raider') {
        for (const side of [-1, 1]) {
          H('#b88b5f', 16, 7, 7, side * 15, 127, -25);
          add(armP[side < 0 ? 0 : 1], '#6e4c34', 21, 10, 23, 0, -29, 0);
        }
        add(bodyP, '#a77c52', 52, 7, 35, 0, 51, 0);
      }
      if (v === 'lava' || kind === 'guardian') {
        add(bodyP, trim, 20, 12, 24, -40, 100, 0);
        add(bodyP, trim, 20, 12, 24, 40, 100, 0);
      }
      if (v === 'scout' || v === 'archer' || v === 'firearcher' || v === 'frostarcher') {
        add(bodyP, '#5a3d24', 14, 44, 14, 16, 96, -24);
        add(bodyP, '#e8e2d0', 5, 12, 5, 12, 122, -24);
        add(bodyP, '#e8e2d0', 5, 12, 5, 20, 122, -24);
      }
      if (team === 'hero') {
        add(bodyP, '#274a72', 46, 70, 6, 0, 60, -30, 0, -0.08, 0);
        add(bodyP, '#e0b544', 10, 18, 4, 0, 70, 19);
      }
      for (const side of [0, 1]) {
        add(armP[side], primary, 19, 38, 21, 0, -19, 0);
        add(armP[side], skin, 20, 14, 22, 0, -43, 0);
      }
      if (v === 'shield') {
        add(armP[0], '#31435c', 10, 62, 46, -14, -26, 4);
        add(armP[0], '#d7c88e', 11, 14, 14, -15, -26, 4);
      }

      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.04, flatShading: true });
      const mk = (parent, parts, x = 0, y = 0, z = 0) => {
        const m = new THREE.Mesh(mergeParts(parts), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        parent.add(m);
        return m;
      };
      mk(body, bodyP);
      const head = new THREE.Group();
      head.position.set(0, 96, 0);
      body.add(head);
      mk(head, headP);
      const legL = new THREE.Group();
      legL.position.set(-13, 44, 0);
      const legR = new THREE.Group();
      legR.position.set(13, 44, 0);
      body.add(legL, legR);
      mk(legL, legP[0]);
      mk(legR, legP[1]);
      const armL = new THREE.Group();
      armL.position.set(-37, 88, 0);
      const armR = new THREE.Group();
      armR.position.set(37, 88, 0);
      body.add(armL, armR);
      mk(armL, armP[0]);
      mk(armR, armP[1]);
      const equip = new THREE.Group();
      equip.position.set(0, -49, 8);
      armR.add(equip);

      let baseScale = 1;
      if (kind === 'guardian') baseScale = 1.32;
      else if (kind === 'ember') baseScale = 1.12;
      else if (v === 'lava') baseScale = 1.08;
      else if (v === 'shield') baseScale = 1.05;

      const model = { root: rootGroup, body, head, armL, armR, legL, legR, weapon: equip, weaponType: '', weaponTint: '', weaponMesh: null, team, kind, variant: v, mat, name, baseScale };
      this.setWeapon(model, kind === 'hero' ? 'hammer' : 'sword');
      if (glowP.length) {
        const glow = new THREE.Mesh(mergeParts(glowP), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
        glow.frustumCulled = false;
        body.add(glow);
      }
      if (kind === 'nomad' || kind === 'raider') {
        const offhand = new THREE.Group();
        offhand.position.set(0, -49, 8);
        armL.add(offhand);
        const blade = new THREE.Mesh(mergeParts([
          { c: '#64472c', s: [7, 25, 7], p: [0, 2, 0] },
          { c: '#d8ad49', s: [25, 6, 8], p: [0, 16, 0] },
          { c: '#d9bc7a', s: [9, 52, 12], p: [0, 45, 0], r: [0, 0, -0.2] },
        ]), this.weaponMat);
        blade.castShadow = true;
        blade.frustumCulled = false;
        offhand.add(blade);
      }
      if (v === 'shield' || team === 'hero') {
        const dome = new THREE.Group();
        dome.position.y = 94;
        const auraColor = v === 'shield' ? '#f2d594' : '#91e9f5';
        const shell = new THREE.Mesh(GEO.shield, new THREE.MeshBasicMaterial({ color: auraColor, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
        shell.scale.set(93, 102, 93);
        const edges = new THREE.LineSegments(GEO.shieldLines, new THREE.LineBasicMaterial({ color: v === 'shield' ? '#ffe9af' : '#baf8ff', transparent: true, opacity: 0.35, depthWrite: false }));
        edges.scale.copy(shell.scale);
        dome.add(shell, edges);
        dome.visible = false;
        rootGroup.add(dome);
        model.dome = { group: dome, shell, edges };
      }
      const ringColor = team === 'hero' ? '#ffd97a' : team === 'ally' ? '#fff0b8' : '#ff7a5c';
      const selectedRing = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      selectedRing.rotation.x = -Math.PI / 2;
      selectedRing.position.y = 2.4;
      selectedRing.scale.set(46, 46, 46);
      selectedRing.visible = false;
      rootGroup.add(selectedRing);
      const health = team === 'hero' ? null : this.makeHealthBar(kind === 'guardian' ? 100 : 80);
      if (health) rootGroup.add(health);
      const label = this.makeTextSprite(name || ' ', team === 'enemy' ? '#ffe2d2' : '#edf5dc', 300, 70);
      label.visible = false;
      rootGroup.add(label);
      model.selectedRing = selectedRing;
      model.health = health;
      model.label = label;
      model.born = this.clock;
      rootGroup.traverse((o) => { o.frustumCulled = false; });
      return model;
    }

    setWeapon(model, type, tint = '') {
      const w = model.weapon;
      if (!w || (model.weaponType === type && model.weaponTint === tint)) return;
      if (model.weaponMesh) {
        w.remove(model.weaponMesh);
        model.weaponMesh.geometry.dispose();
        model.weaponMesh = null;
      }
      model.weaponType = type;
      model.weaponTint = tint;
      const parts = [];
      const B = (c, sx, sy, sz, x, y, z, ry = 0, rx = 0, rz = 0) => parts.push({ c, s: [sx, sy, sz], p: [x, y, z], r: [rx, ry, rz] });
      const handle = '#64472c';
      const metal = '#cfd6d8';
      const gold = '#d8ad49';
      if (type === 'sword' || type === 'scimitar' || type === 'dagger' || type === 'greatsword') {
        const big = type === 'greatsword' ? 1.5 : type === 'dagger' ? 0.62 : 1;
        B(handle, 8, 30 * big, 8, 0, 4, 0);
        B(gold, 34 * big, 7, 10, 0, 19 * big, 0);
        B(type === 'scimitar' ? '#d9bc7a' : type === 'greatsword' ? '#3c3c46' : metal, 10 * big, 76 * big, 14, 0, 58 * big, 0, 0, 0, type === 'scimitar' ? -0.22 : 0);
        B(gold, 9, 9, 9, 0, -12, 0);
      } else if (type === 'bow') {
        const limb = tint ? '#9b6a3a' : '#8b653c';
        B(limb, 7, 92, 8, 0, 40, 0);
        B('#f1e4cc', 2, 86, 2, 0, 40, 6);
        B(limb, 22, 7, 7, 0, 4, 0);
        B(limb, 22, 7, 7, 0, 78, 0);
        B(tint || metal, 8, 20, 8, 0, 40, 0);
        B('#7d8b6c', 4, 60, 4, 0, 40, 10);
      } else if (type === 'sniper' || type === 'rocket') {
        B(type === 'rocket' ? '#627a51' : '#344951', 16, 64, 20, 0, 22, 0);
        B(metal, 10, 34, 10, 0, 66, 0);
        B(handle, 11, 20, 11, 0, -12, 0);
        B(gold, 20, 8, 12, 0, 44, 0);
        if (type === 'rocket') B('#8e2f28', 18, 14, 22, 0, 30, 0);
      } else if (type === 'grenade') {
        B('#81936a', 26, 30, 26, 0, 14, 0);
        B(gold, 10, 8, 10, 0, 32, 0);
        B('#3c5b46', 4, 14, 4, 0, 26, 14);
      } else if (type === 'trident') {
        B(handle, 8, 96, 8, 0, 40, 0);
        B(metal, 34, 7, 8, 0, 84, 0);
        for (const sx of [-13, 0, 13]) B(metal, 6, 26, 6, sx, 98, 0);
        B(gold, 10, 10, 10, 0, 76, 0);
      } else if (type === 'axe') {
        B(handle, 9, 92, 9, 0, 38, 0);
        B(metal, 40, 34, 8, 14, 76, 0);
        B(metal, 14, 20, 8, -10, 76, 0);
      } else if (type === 'spear') {
        B(handle, 7, 104, 7, 0, 44, 0);
        B(gold, 12, 26, 12, 0, 104, 0, Math.PI / 4);
        B('#a33327', 16, 12, 4, 0, 88, 0);
      } else if (type === 'mace') {
        B(handle, 8, 70, 8, 0, 28, 0);
        B('#9fc3d4', 26, 26, 26, 0, 74, 0);
        for (const sx of [-14, 14]) B(metal, 8, 8, 8, sx, 74, 0);
      } else if (type === 'club') {
        B(handle, 11, 56, 11, 0, 20, 0);
        B('#6e4a2e', 30, 52, 30, 0, 66, 0);
        B(metal, 34, 8, 34, 0, 52, 0);
        B(metal, 34, 8, 34, 0, 80, 0);
      } else if (type === 'shard') {
        B(handle, 8, 40, 8, 0, 12, 0);
        B('#bfe6f2', 14, 66, 14, 0, 70, 0, Math.PI / 4);
      } else {
        B(handle, 9, 74, 9, 0, 28, 0);
        B(metal, 44, 27, 34, 0, 72, 0);
        B('#e3e8df', 34, 8, 8, 0, 72, 19);
        B(gold, 12, 12, 12, 0, -8, 0);
      }
      const mesh = new THREE.Mesh(mergeParts(parts), this.weaponMat);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      w.add(mesh);
      model.weaponMesh = mesh;
    }

    newRecord(key, type, args) {
      const model = type === 'actor' ? this.actorModel(...args) : type === 'node' ? this.nodeModel(...args) : type === 'building' ? this.buildingModel(...args) : type === 'barracks' ? this.barracksModel(...args) : null;
      if (!model) return null;
      const rec = { key, type, model, stamp: this.epoch };
      this.entities.set(key, rec);
      this.actorGroup.add(model.root || model);
      return rec;
    }

    removeRecord(rec) {
      const obj = rec.model.root || rec.model;
      this.actorGroup.remove(obj);
      if (rec.type === 'route') {
        rec.line?.geometry?.dispose();
        rec.line?.material?.dispose();
        rec.marker?.material?.dispose();
      } else {
        obj.traverse?.((child) => {
          if (child.isSprite) {
            if (child.userData.ownMap) child.material.map?.dispose();
            child.material?.dispose();
          } else if (child.isMesh || child.isLineSegments) {
            if (child.geometry && !SHARED_GEOS.has(child.geometry)) child.geometry.dispose();
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            for (const mat of mats) {
              if (!mat || mat === rec.model.mat || mat === this.weaponMat || mat === this.shadowDiscMat ||
                  mat === this.vcMat || mat === this.vcNoCutMat || mat === this.capMat || mat === this.bodyMat || mat === this.leafMat ||
                  mat === this.trunkMat || mat === this.rockMat || [...this.materials.values()].includes(mat)) continue;
              mat.dispose();
            }
          }
        });
        if (rec.type === 'actor') rec.model.mat?.dispose();
      }
      this.entities.delete(rec.key);
    }

    actorWeaponFor(team, kind, variant, u) {
      if (team === 'hero') return [u.weapon || 'hammer', ''];
      if (team === 'ally') {
        const map = { standard: 'sword', scout: 'dagger', shield: 'sword', aqua: 'trident', lava: 'axe', sun: 'spear', frost: 'mace', archer: 'bow', firearcher: 'bow', frostarcher: 'bow' };
        const tint = variant === 'firearcher' ? '#ff7a2a' : variant === 'frostarcher' ? '#7fd4ef' : '';
        return [map[variant] || 'sword', tint];
      }
      return [{ nomad: 'scimitar', raider: 'scimitar', ember: 'club', frost: 'shard', guardian: 'greatsword', soldier: 'sword' }[kind] || 'sword', ''];
    }

    actor(key, u, team, kind, name = '', variant = '') {
      let rec = this.entities.get(key);
      if (!rec || rec.type !== 'actor') {
        if (rec) this.removeRecord(rec);
        rec = this.newRecord(key, 'actor', [kind, team, variant || u.variant || 'standard', name]);
      }
      rec.stamp = this.epoch;
      rec.unseen = 0;
      const m = rec.model;
      const dt = this.frameDt;
      const [weapon, tint] = this.actorWeaponFor(team, kind, m.variant, u);
      this.setWeapon(m, weapon, tint);
      const x = Number.isFinite(u.x) ? u.x : 0;
      const z = Number.isFinite(u.y) ? u.y : 0;
      const gy = this.groundHeight(x, z);
      const t = this.clock;
      const moved = Math.hypot(x - (m.lastX ?? x), z - (m.lastZ ?? z));
      m.lastX = x;
      m.lastZ = z;
      const speed = moved / Math.max(dt, 0.004);
      const walking = !!u.walking || speed > 45;
      m.movePhase = (m.movePhase || 0) + moved * 0.055;
      const phase = Number.isFinite(u.walk) && u.walk > 0 ? u.walk * 10 : m.movePhase;
      const stride = walking ? Math.sin(phase) * 0.5 : 0;
      const terrainKind = I.terrainAt(x, z).kind;
      const wet = WATER_KINDS.has(terrainKind) && terrainKind !== 'ice';
      const bob = walking ? Math.abs(Math.sin(phase)) * (wet ? 2 : 5) : Math.sin(t * 2.2 + (u.id || 0)) * 1.4;
      // Smooth stepping up and down terraces, independent of frame rate.
      m.smoothY = m.smoothY === undefined || Math.abs(m.smoothY - gy) > 240 ? gy : m.smoothY + (gy - m.smoothY) * (1 - Math.exp(-dt * 16));
      if (m.sepX === undefined) {
        let hsh = 2166136261;
        const id = String(u.id || key);
        for (let i = 0; i < id.length; i += 1) hsh = Math.imul(hsh ^ id.charCodeAt(i), 16777619);
        m.sepX = team === 'hero' ? 0 : ((hsh & 255) / 255 - 0.5) * 22;
        m.sepZ = team === 'hero' ? 0 : (((hsh >>> 8) & 255) / 255 - 0.5) * 22;
      }
      const px = x + m.sepX;
      const pz = z + m.sepZ;
      m.root.position.set(px, m.smoothY + bob, pz);
      m.root.visible = true;

      let angle = Number.isFinite(u.angle) ? u.angle : 0;
      const attacking = (Number(u.attackCd) || 0) > 0.05 || (Number(u.punchRemaining) || 0) > 0;
      if (!attacking && moved > 14 && m.prevX !== undefined) {
        const va = Math.atan2(z - m.prevZ, x - m.prevX);
        if (Number.isFinite(va)) angle = va;
      }
      m.prevX = x;
      m.prevZ = z;
      const turn = 1 - Math.exp(-dt * (attacking ? 26 : 11));
      m.facing = m.facing === undefined ? Math.PI / 2 - angle : lerpAngle(m.facing, Math.PI / 2 - angle, turn);
      m.root.rotation.y = m.facing;
      m.root.scale.set(m.baseScale, m.baseScale * (walking ? 1 + Math.sin(phase * 2) * 0.015 : 1), m.baseScale);

      m.legL.rotation.x = stride;
      m.legR.rotation.x = -stride;
      const cd = Number(u.attackCd) || 0;
      if (cd > (m.lastCd || 0) + 0.15) {
        m.swingT = 1;
        const fx = x + Math.cos(angle) * 46;
        const fz = z + Math.sin(angle) * 46;
        this.burst(fx, m.smoothY + 70, fz, team === 'enemy' ? ['#ffb13c', '#ff6a1e'] : ['#fff3c8', '#ffe27a'], 5, { speed: 120, up: 120, life: 0.4, size: 7, spread: 26 });
        if (weapon !== 'bow' && weapon !== 'rocket' && weapon !== 'sniper') this.spawnSlash(px, m.smoothY, pz, angle, weapon);
      }
      m.lastCd = cd;
      const punchCount = Number(u.punchCount) || 0;
      if (team === 'hero' && key === 'hero:local' && punchCount > (m.lastPunchCount ?? punchCount)) {
        if (weapon === 'sword' || weapon === 'hammer') this.spawnSlash(px, m.smoothY, pz, angle, weapon);
      }
      m.lastPunchCount = punchCount;
      m.swingT = Math.max(0, (m.swingT || 0) - dt * 3.6);
      let swing = -Math.sin((1 - m.swingT) * Math.PI) * 1.25 * m.swingT;
      if (u.punchRemaining > 0) swing = -Math.sin(clamp(1 - u.punchRemaining / (I.CONFIG.punchSeconds || 0.22), 0, 1) * Math.PI) * 1.3;
      m.armL.rotation.x = -stride * 0.6 - ((kind === 'nomad' || kind === 'raider') ? swing * 0.72 : 0);
      m.armR.rotation.x = swing + stride * 0.6;
      m.body.rotation.x = walking ? 0.07 : 0;
      m.body.position.z = -swing * 9;
      m.head.rotation.x = -swing * 0.12 - (walking ? 0.03 : 0);
      if (m.dome) {
        const active = (team === 'ally' && m.variant === 'shield') || (team === 'hero' && !!this.world.loadout?.charm);
        m.dome.group.visible = active;
        if (active) {
          const pulse = Math.sin(t * 3 + x * 0.01);
          m.dome.shell.material.opacity = 0.13 + pulse * 0.025;
          m.dome.edges.material.opacity = 0.35 + pulse * 0.06;
          m.dome.group.rotation.y += dt * 0.17;
        }
      }

      if (wet && walking) {
        m.wetT = (m.wetT || 0) - dt;
        if (m.wetT <= 0) {
          m.wetT = 0.16;
          this.burst(px, -10, pz, ['#cfeef5', '#ffffff', '#8fd0e0'], 2, { speed: 70, up: 120, life: 0.5, gravity: 420, size: 6, spread: 26 });
        }
      }

      const selected = team === 'ally' && this.world.selected?.has(u.id);
      m.selectedRing.visible = selected || (team === 'hero' && !!this.world.selected?.size && key === 'hero:local');
      if (m.selectedRing.visible) {
        const sc = 46 + Math.sin(t * 5) * 3;
        m.selectedRing.scale.set(sc, sc, sc);
      }
      const near = Math.hypot(x - this.smoothTarget.x, z - this.smoothTarget.z) < 1600;
      if (m.health) {
        const hpMax = Number(u.maxHp) || 100;
        const hp = u.hp === undefined || u.hp === null ? 1 : clamp(u.hp / hpMax, 0, 1);
        this.paintHealth(m.health, hp, team === 'enemy' ? '#d64c42' : '#72d682');
        m.health.position.set(0, 168, 0);
        m.health.visible = near && hp < (team === 'enemy' ? 0.999 : 0.98);
        if (hp < (m.lastHp ?? 1) - 0.001) {
          m.flash = 1;
          this.burst(px, m.smoothY + 80, pz, ['#ff5a4a', '#ffffff'], 6, { speed: 150, up: 170, life: 0.45, size: 8, spread: 30 });
        }
        m.lastHp = hp;
      } else if (team === 'hero' && key === 'hero:local') {
        const hp = clamp((Number(u.hp) || 0) / Math.max(1, Number(u.maxHp) || 100), 0, 1);
        if (hp < (m.lastHp ?? 1) - 0.001) {
          m.flash = 1;
          this.burst(px, m.smoothY + 80, pz, ['#ff5a4a', '#ffffff'], 8, { speed: 160, up: 180, life: 0.5, size: 8, spread: 30 });
        }
        m.lastHp = hp;
      }
      if (m.label) {
        const showName = team === 'enemy' ? name : selected ? name : team === 'hero' && name ? name : '';
        if (showName) this.setLabel(m.label, showName, team === 'enemy' ? '#ffe2d2' : '#edf5dc');
        m.label.position.set(0, 200, 0);
        m.label.visible = !!showName && near;
      }

      // Whole-body status glow: hit flash, burning, frozen/slowed, or post-respawn protection.
      m.flash = Math.max(0, (m.flash || 0) - dt * 5);
      const e = m.mat.emissive;
      if (m.flash > 0) {
        e.set('#ff3d2a');
        m.mat.emissiveIntensity = 0.85 * m.flash;
      } else if (team === 'enemy' && u.burn > 0) {
        e.set('#ff5a1a');
        m.mat.emissiveIntensity = 0.4 + 0.25 * Math.sin(t * 20);
      } else if (team === 'enemy' && u.slow > 0) {
        e.set('#50b9ff');
        m.mat.emissiveIntensity = 0.45;
      } else if (team === 'hero' && u.invincible > 0) {
        e.set('#7fb4ff');
        m.mat.emissiveIntensity = 0.28 + 0.2 * Math.sin(t * 12);
      } else {
        m.mat.emissiveIntensity = 0;
      }

      if (team !== 'hero' || key !== 'hero:local') {
        const pk = m.pick || (m.pick = { x: 0, z: 0, center: new THREE.Vector3(), r2: 0, kind: 'unit' });
        pk.x = x;
        pk.z = z;
        pk.center.set(px, m.smoothY + 80 * m.baseScale, pz);
        pk.r2 = (62 * m.baseScale) ** 2;
        pk.kind = team === 'enemy' && kind !== 'soldier' ? 'enemy' : 'unit';
        this.pickables.push(pk);
      }
      return m;
    }

    nodeModel(node) {
      const rootGroup = new THREE.Group();
      const detail = new THREE.Group();
      rootGroup.add(detail);
      const color = RESOURCE_COLORS[node.type] || '#b3aa8e';
      const rare = ['aquite', 'lavite', 'solargold', 'cryo', 'quartz', 'obsidian', 'relic'].includes(node.type);
      const base = this.material(color, { roughness: 0.6, emissive: rare ? color : '#000000', emissiveIntensity: rare ? 0.35 : 0 });
      const wood = this.material('#67472a');
      const stone = this.material('#7c8584');
      const leafA = this.material('#4e9349');
      const leafB = this.material('#3d8142');
      const B = (parent, mat, sx, sy, sz, x, y, z, ry = 0) => {
        const m = new THREE.Mesh(GEO.box, typeof mat === 'string' ? this.material(mat) : mat);
        m.scale.set(sx, sy, sz);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        m.castShadow = true;
        m.receiveShadow = true;
        parent.add(m);
        return m;
      };
      if (node.type === 'wood') {
        B(detail, wood, 24, 82, 24, 0, 41, 0);
        B(detail, leafB, 84, 52, 84, 0, 106, 0);
        B(detail, leafA, 60, 40, 60, 8, 140, -6);
        B(detail, leafA, 44, 34, 44, -20, 96, 12);
      } else if (node.type === 'stone') {
        B(detail, stone, 52, 44, 46, -14, 22, 0, 0.2);
        B(detail, stone, 40, 52, 38, 18, 26, 6, -0.3);
        B(detail, this.material('#98a3a1'), 30, 34, 28, 0, 52, -8, 0.5);
        B(detail, leafA, 26, 10, 26, -14, 46, 0);
      } else if (node.type === 'scrap' || node.type === 'metal') {
        const crateMat = node.type === 'metal' ? '#829dab' : '#946946';
        B(detail, crateMat, 46, 40, 42, -16, 20, 0, 0.08);
        B(detail, crateMat, 40, 36, 38, 20, 18, 8, -0.12);
        B(detail, base, 36, 30, 34, 2, 55, -4, 0.3);
        B(detail, '#d3b86b', 60, 5, 6, 0, 30, 24);
        B(detail, '#3f3a35', 12, 12, 44, -16, 46, 0);
      } else if (node.type === 'herbs') {
        for (let k = 0; k < 5; k += 1) {
          const a = (k / 5) * TAU;
          B(detail, leafA, 10, 34 + (k % 3) * 8, 10, Math.cos(a) * 20, 18, Math.sin(a) * 20);
        }
        B(detail, '#e05a5a', 10, 8, 10, 8, 44, 4);
        B(detail, '#f2d04a', 10, 8, 10, -12, 38, -8);
        B(detail, '#5a8a3c', 56, 8, 56, 0, 4, 0);
      } else if (node.type === 'relic') {
        B(detail, '#6b4a2f', 56, 30, 40, 0, 15, 0);
        B(detail, '#d8ad49', 60, 10, 44, 0, 34, 0);
        B(detail, '#d8ad49', 12, 22, 6, 0, 26, 21);
        B(detail, stone, 66, 8, 50, 0, 4, 0);
      } else {
        const size = node.radius * (node.type === 'obsidian' ? 0.8 : 0.72);
        for (let k = 0; k < 3; k += 1) {
          const c = new THREE.Mesh(GEO.crystal, base);
          c.scale.set(size * (0.55 + k * 0.12), size * (1.25 + hash(node.x, k) * 0.5), size * 0.55);
          c.position.set((k - 1) * size * 0.55, size * 0.55, hash(k, node.y) * size * 0.35);
          c.rotation.y = k * 0.9;
          c.castShadow = true;
          detail.add(c);
        }
        B(detail, stone, size * 2.4, 10, size * 1.7, 0, 5, 0);
      }
      this.bake(detail);
      const glow = new THREE.Mesh(GEO.circle, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }));
      glow.rotation.x = -Math.PI / 2;
      glow.scale.set(node.radius * 1.5, node.radius * 1.5, 1);
      glow.position.y = 2;
      rootGroup.add(glow);
      const imp = new THREE.Mesh(GEO.box, base);
      if (node.type === 'wood') imp.scale.set(70, 110, 70);
      else if (node.type === 'stone') imp.scale.set(64, 46, 58);
      else if (node.type === 'relic' || node.type === 'scrap' || node.type === 'metal') imp.scale.set(52, 44, 46);
      else if (node.type === 'herbs') imp.scale.set(50, 30, 50);
      else imp.scale.set(node.radius, node.radius * 1.4, node.radius);
      imp.position.y = imp.scale.y / 2;
      imp.visible = false;
      rootGroup.add(imp);
      rootGroup.userData = { nodeGlow: glow, detail, impostor: imp, spin: rare ? detail : null };
      const label = this.makeTextSprite(node.type.toUpperCase(), '#f2f1dc', 190, 54);
      label.scale.set(116, 33, 1);
      label.position.y = Math.max(120, node.radius * 1.9 + 30);
      label.visible = false;
      rootGroup.add(label);
      rootGroup.userData.label = label;
      return rootGroup;
    }

    renderNode(node) {
      const key = `node:${node.id}`;
      const rec = this.entities.get(key) || this.newRecord(key, 'node', [node]);
      if (!rec) return;
      rec.stamp = this.epoch;
      const g = rec.model.root || rec.model;
      const gy = this.groundHeight(node.x, node.y);
      g.position.set(node.x, gy, node.y);
      const depleted = node.amount <= 0;
      g.visible = !depleted || node.regrow > 0;
      if (!g.visible) return;
      const distToHero = Math.hypot(node.x - this.smoothTarget.x, node.y - this.smoothTarget.z);
      const far = distToHero > 1250;
      const ud = g.userData;
      ud.detail.visible = !far;
      ud.impostor.visible = far;
      if (ud.spin && !far) ud.spin.rotation.y = Math.sin(this.clock * 0.4 + node.x) * 0.12;
      const ratio = depleted ? 0.35 : clamp(node.amount / node.capacity, 0.22, 1);
      const target = ratio < 0.55 ? 0.8 : 1;
      g.scale.setScalar(target);
      if (ud.nodeGlow) ud.nodeGlow.material.opacity = node.flash > 0 ? 0.46 : 0.13;
      if (ud.label) ud.label.visible = !far && !depleted && distToHero < 700;
      if (!depleted && distToHero < 1400) {
        const pick = ud.pick || (ud.pick = { x: 0, z: 0, center: new THREE.Vector3(), r2: 0, kind: 'resource' });
        pick.x = node.x;
        pick.z = node.y;
        pick.center.set(node.x, gy + (node.type === 'wood' ? 100 : 48), node.y);
        pick.r2 = (node.type === 'wood' ? 58 : Math.max(38, node.radius * 1.35)) ** 2;
        this.pickables.push(pick);
      }
      const last = this.lastNodeAmount.get(node.id);
      if (last !== undefined && node.amount < last && !depleted) {
        const color = RESOURCE_COLORS[node.type] || '#fff';
        this.burst(node.x, gy + 60, node.y, [color, '#ffffff'], 10, { speed: 130, up: 190, life: 0.6, size: 8, spread: 40 });
      }
      this.lastNodeAmount.set(node.id, node.amount);
    }

    buildingModel(building, preview = false) {
      const group = new THREE.Group();
      const spec = I.BUILDINGS?.[building.type];
      const color = spec?.color || '#bba879';
      const t = building.type;
      const B = (mat, sx, sy, sz, x, y, z, ry = 0) => {
        const m = new THREE.Mesh(GEO.box, typeof mat === 'string' ? this.material(mat) : mat);
        m.scale.set(sx, sy, sz);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };
      const stone = '#8b8474';
      const timber = '#715236';
      const darkWood = '#54402c';
      B(this.noCut(() => this.material('#57544c')), 150, 70, 150, 0, -30, 0).userData.noBake = true;
      B(this.noCut(() => this.material('#6e6a5e')), 140, 14, 140, 0, 4, 0).userData.noBake = true;
      const ud = (group.userData = {});
      if (t === 'wall') {
        B(color, 110, 120, 60, 0, 66, 0);
        for (let k = -2; k <= 2; k += 1) B(color, 16, 18, 64, k * 22, 134, 0);
        B('#7e7c74', 116, 10, 66, 0, 122, 0);
      } else if (t === 'tower') {
        B(stone, 96, 52, 96, 0, 34, 0);
        B(stone, 84, 50, 84, 0, 84, 0);
        B(stone, 72, 48, 72, 0, 132, 0);
        B(timber, 116, 14, 116, 0, 162, 0);
        for (const [x, z] of [[-46, -46], [46, -46], [-46, 46], [46, 46]]) B('#627e91', 24, 44, 24, x, 190, z);
        B('#e8a83c', 18, 24, 6, 0, 100, 44);
        B('#2b2118', 26, 52, 6, 0, 32, 46);
        const gem = new THREE.Mesh(GEO.crystal, this.material('#7fd4ef', { emissive: '#7fd4ef', emissiveIntensity: 0.8 }));
        gem.scale.set(14, 20, 14);
        gem.position.set(0, 196, 0);
        group.add(gem);
        ud.spin = gem;
      } else if (t === 'watchpost') {
        for (const [x, z] of [[-34, -34], [34, -34], [-34, 34], [34, 34]]) B(darkWood, 14, 150, 14, x, 80, z);
        B(timber, 110, 12, 110, 0, 152, 0);
        B(timber, 96, 10, 96, 0, 96, 0);
        for (const [x, z] of [[-46, -46], [46, -46], [-46, 46], [46, 46]]) B(timber, 10, 40, 10, x, 176, z);
        B('#8e2f28', 44, 30, 6, 0, 190, 0);
        B('#3a2c1c', 30, 22, 30, 0, 170, 0);
        const fire = new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ color: '#ff8a2a', toneMapped: false }));
        fire.scale.set(16, 20, 16);
        fire.position.set(0, 190, 0);
        group.add(fire);
        ud.flicker = fire;
      } else if (t === 'hospital') {
        B('#e8e4d4', 120, 52, 100, 0, 34, 0);
        B('#a33c34', 130, 14, 110, 0, 66, 0);
        B('#fff', 34, 12, 4, 0, 40, 51);
        B('#fff', 12, 34, 4, 0, 40, 51);
        B(darkWood, 24, 40, 6, -30, 24, 51);
      } else if (t === 'forge') {
        B('#4a4440', 126, 60, 110, 0, 38, 0);
        B('#332e2b', 90, 60, 70, 0, 90, -10);
        B('#332e2b', 26, 90, 26, 30, 100, -30);
        const glowMat = new THREE.MeshBasicMaterial({ color: '#ff5a1a', toneMapped: false });
        B(glowMat, 40, 22, 6, 0, 30, 56);
        B(glowMat, 30, 16, 30, 0, 128, -10);
        ud.flicker = group.children[group.children.length - 1];
      } else if (t === 'beacon') {
        B(stone, 80, 30, 80, 0, 22, 0);
        B(stone, 56, 60, 56, 0, 64, 0);
        const beamMat = new THREE.MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(16, 26, 420, 10, 1, true), beamMat);
        beam.position.set(0, 300, 0);
        group.add(beam);
        ud.beam = beam;
        const lamp = new THREE.Mesh(GEO.crystal, this.material('#bfe8ff', { emissive: '#bfe8ff', emissiveIntensity: 1 }));
        lamp.scale.set(16, 22, 16);
        lamp.position.set(0, 108, 0);
        group.add(lamp);
        ud.spin = lamp;
      } else if (t === 'shrine') {
        for (let k = 0; k < 6; k += 1) {
          const a = (k / 6) * TAU;
          B('#9aa3b8', 20, 44, 20, Math.cos(a) * 52, 28, Math.sin(a) * 52);
        }
        B(stone, 60, 16, 60, 0, 14, 0);
        const cry = new THREE.Mesh(GEO.crystal, this.material('#b6c6f5', { emissive: '#8fa8f0', emissiveIntensity: 0.7 }));
        cry.scale.set(20, 44, 20);
        cry.position.set(0, 60, 0);
        cry.castShadow = true;
        group.add(cry);
        ud.spin = cry;
        ud.float = cry;
      } else if (t === 'archery') {
        B(timber, 110, 16, 90, 0, 14, 0);
        for (const sx of [-30, 30]) {
          B('#c9b078', 26, 40, 8, sx, 42, -20);
          B('#a33327', 14, 14, 4, sx, 44, -15);
          B(darkWood, 8, 30, 8, sx, 15, -20);
        }
        B(darkWood, 14, 110, 14, -52, 60, 30);
        B('#7a5c38', 70, 12, 60, -20, 112, 30);
      } else if (t === 'depot' || t === 'collector' || t === 'workshop') {
        const wallC = t === 'depot' ? '#a8915e' : t === 'collector' ? '#9a8a76' : '#7d8b96';
        B(wallC, 120, 56, 100, 0, 36, 0);
        B('#5f4128', 134, 18, 114, 0, 72, 0);
        B('#5f4128', 70, 30, 80, 0, 94, 0);
        B('#3a2c1c', 34, 44, 6, 0, 26, 51);
        B('#946946', 34, 30, 32, -44, 22, 62, 0.2);
        B('#946946', 28, 26, 28, -44, 50, 62, -0.15);
        B('#829dab', 30, 34, 30, 44, 24, 62, 0.1);
        if (t === 'workshop') {
          B('#3f3a35', 40, 10, 40, 30, 12, -30);
          B('#565049', 26, 26, 26, 30, 30, -30);
        }
        if (t === 'collector') B('#3f3a35', 20, 60, 20, 44, 100, -20);
      } else if (t === 'hq') {
        B('#c9b078', 132, 60, 112, 0, 38, 0);
        B('#8e2f28', 146, 16, 126, 0, 74, 0);
        B('#8e2f28', 80, 34, 90, 0, 96, 0);
        B('#d8ad49', 16, 40, 16, 0, 128, 0);
        for (const sx of [-52, 52]) {
          B(darkWood, 10, 90, 10, sx, 52, 58);
          B(sx < 0 ? '#3e6fa9' : '#8e2f28', 30, 44, 4, sx, 76, 58);
        }
        B('#3a2c1c', 36, 52, 6, 0, 30, 57);
        B('#e8a83c', 44, 10, 4, -30, 52, 57);
        B('#e8a83c', 44, 10, 4, 30, 52, 57);
      } else {
        B(color, 118, 42, 118, 0, 30, 0);
        B('#675842', 146, 25, 146, 0, 63, 0);
        B(timber, 18, 34, 18, 0, 25, 63);
      }
      this.bake(group);
      const label = this.makeTextSprite((spec?.name || t).toUpperCase(), preview ? '#eaffc8' : '#fff3d0', 300, 62);
      label.scale.set(196, 38, 1);
      label.position.set(0, t === 'tower' || t === 'watchpost' || t === 'beacon' ? 250 : 160, 0);
      group.add(label);
      ud.label = label;
      if (preview) {
        group.traverse((o) => {
          if (o instanceof THREE.Mesh && o.material) {
            const m = o.material.clone();
            m.transparent = true;
            m.opacity = 0.46;
            m.depthWrite = false;
            o.material = m;
            o.castShadow = false;
          }
        });
      }
      return group;
    }

    renderBuilding(building) {
      const key = `building:${building.id || `${building.type}-${building.x}-${building.y}`}`;
      let rec = this.entities.get(key);
      if (!rec || rec.type !== 'building') {
        if (rec) this.removeRecord(rec);
        rec = this.newRecord(key, 'building', [building]);
      }
      rec.stamp = this.epoch;
      const g = rec.model.root || rec.model;
      g.position.set(building.x, this.groundHeight(building.x, building.y), building.y);
      const ud = g.userData || {};
      if (building.type === 'wall') g.rotation.y = 0;
      if (ud.spin) ud.spin.rotation.y += building.type === 'beacon' ? 0.05 : 0.02;
      if (ud.float) ud.float.position.y = 60 + Math.sin(this.clock * 2 + building.x) * 6;
      if (ud.beam) {
        const s = 1 + Math.sin(this.clock * 2.4) * 0.12;
        ud.beam.scale.set(s, 1, s);
      }
      if (ud.flicker) {
        if (!ud.fb) ud.fb = { y: ud.flicker.position.y, x: ud.flicker.scale.x, z: ud.flicker.scale.z };
        const s = 1 + Math.sin(this.clock * 13 + building.x * 0.1) * 0.14;
        ud.flicker.scale.x = ud.fb.x * s;
        ud.flicker.scale.z = ud.fb.z * s;
        ud.flicker.position.y = ud.fb.y + Math.sin(this.clock * 17 + building.y) * 1.5;
      }
      if (ud.label) ud.label.visible = Math.hypot(building.x - this.smoothTarget.x, building.y - this.smoothTarget.z) < 620;
    }

    barracksFootHeight(building) {
      const q = this.world.barracksBounds(building);
      if (!q) return this.groundHeight(building.x, building.y);
      let m = Infinity;
      for (const [x, z] of [[q.left, q.top], [q.right, q.top], [q.left, q.bottom], [q.right, q.bottom], [building.x, building.y]]) {
        m = Math.min(m, this.groundHeight(x, z));
      }
      return m;
    }

    barracksModel(building, preview = false) {
      const group = new THREE.Group();
      const q = this.world.barracksBounds(building);
      if (!q) return group;
      const w = building.w;
      const h = building.h;
      const wallHeight = 110;
      const B = (mat, sx, sy, sz, x, y, z) => {
        const m = new THREE.Mesh(GEO.box, typeof mat === 'string' ? this.material(mat) : mat);
        m.scale.set(sx, sy, sz);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
        return m;
      };
      B(this.noCut(() => this.material('#5d5a52')), w + 60, 90, h + 60, 0, -40, 0).userData.noBake = true;
      B(this.noCut(() => this.material('#c0a779')), w - 40, 8, h - 40, 0, -2, 0).userData.noBake = true;
      for (let fx = -w / 2 + 120; fx < w / 2 - 60; fx += 240) B(this.noCut(() => this.material('#a8895c')), 10, 2, h - 80, fx, 2, 0).userData.noBake = true;
      for (const wall of this.world.barracksWalls(building)) {
        const centerX = wall.x + wall.w / 2 - building.x;
        const centerZ = wall.y + wall.h / 2 - building.y;
        B('#8b8270', wall.w, wallHeight, wall.h, centerX, wallHeight / 2 + 8, centerZ);
        const long = wall.w > wall.h;
        const len = long ? wall.w : wall.h;
        const n = Math.max(2, Math.floor(len / 130));
        for (let k = 0; k < n; k += 1) {
          const off = -len / 2 + (k + 0.5) * (len / n);
          B('#67685d', long ? 60 : wall.w + 8, 20, long ? wall.h + 8 : 60, centerX + (long ? off : 0), wallHeight + 24, centerZ + (long ? 0 : off));
        }
      }
      const gateX = q.right - q.wall / 2 - building.x;
      B('#4a3826', 60, wallHeight + 60, 60, gateX, (wallHeight + 60) / 2, q.doorTop - building.y - 30);
      B('#4a3826', 60, wallHeight + 60, 60, gateX, (wallHeight + 60) / 2, q.doorBottom - building.y + 30);
      B('#4a3826', 60, 40, (q.doorBottom - q.doorTop) + 120, gateX, wallHeight + 110, 0);
      const torchMat = new THREE.MeshBasicMaterial({ color: '#ff9a3c', toneMapped: false });
      for (const tz of [q.doorTop - building.y - 30, q.doorBottom - building.y + 30]) {
        B('#3a2c1c', 12, 40, 12, gateX - 34, wallHeight + 30, tz);
        const fl = new THREE.Mesh(GEO.box, torchMat);
        fl.scale.set(14, 18, 14);
        fl.position.set(gateX - 34, wallHeight + 58, tz);
        group.add(fl);
      }
      for (const cot of this.world.barracksFurniture(building)) {
        const cx = cot.x + cot.w / 2 - building.x;
        const cz = cot.y + cot.h / 2 - building.y;
        B('#775740', cot.w, 26, cot.h, cx, 16, cz);
        B('#e6dbba', cot.w - 14, 12, cot.h - 14, cx, 40, cz);
        B('#7c9d84', cot.w - 44, 10, cot.h - 30, cx + 8, 46, cz);
      }
      B('#8e2f28', 200, 110, 12, -w / 2 + 130, 70, -h / 2 + 120);
      B('#d8ad49', 60, 40, 14, -w / 2 + 130, 76, -h / 2 + 120);
      B('#5f4128', 16, 190, 16, -w / 2 + 60, 100, -h / 2 + 120);
      B('#3e6fa9', 70, 90, 6, -w / 2 + 100, 150, -h / 2 + 120);
      B('#5f4128', 200, 16, 160, w / 4, 130, -h / 4);
      for (const [ox, oz] of [[-80, -60], [80, -60], [-80, 60], [80, 60]]) B('#5f4128', 18, 120, 18, w / 4 + ox, 66, -h / 4 + oz);
      B('#c9b078', 60, 50, 20, w / 4, 40, h / 4);
      this.bake(group);
      const label = this.makeTextSprite(preview ? 'BARRACKS SITE' : building.ownerId === this.world.ownerId ? 'YOUR BARRACKS' : `${String(building.ownerName || 'PLAYER').toUpperCase()} BARRACKS`, '#fff1ce');
      label.scale.set(380, 76, 1);
      label.position.set(0, 260, 0);
      group.add(label);
      group.userData.label = label;
      if (preview) {
        const overlay = new THREE.Mesh(
          GEO.box,
          new THREE.MeshBasicMaterial({ color: '#b8f48a', transparent: true, opacity: 0.22, depthWrite: false }),
        );
        overlay.scale.set(w, 26, h);
        overlay.position.set(0, 12, 0);
        group.add(overlay);
        group.userData.overlay = overlay;
        group.traverse((o) => {
          if (o instanceof THREE.Mesh && o.material && o !== overlay) {
            const m = o.material.clone();
            m.transparent = true;
            m.opacity = 0.55;
            m.depthWrite = false;
            o.material = m;
            o.castShadow = false;
          }
        });
      }
      return group;
    }

    renderBarracks(building, preview = false, keyOverride = '') {
      const key = keyOverride || `${preview ? 'preview' : 'barracks'}:${building.id || `${building.x}-${building.y}`}`;
      let rec = this.entities.get(key);
      if (!rec || rec.type !== 'barracks') {
        if (rec) this.removeRecord(rec);
        rec = this.newRecord(key, 'barracks', [building, preview]);
      }
      rec.stamp = this.epoch;
      const g = rec.model.root || rec.model;
      g.position.set(building.x, this.barracksFootHeight(building), building.y);
      const ud = g.userData || {};
      if (ud.label) ud.label.visible = Math.hypot(building.x - this.smoothTarget.x, building.y - this.smoothTarget.z) < 2200;
      if (preview && ud.overlay) {
        const ok = this.world.checkBarracksPlacement({ x: building.x, y: building.y }).ok;
        ud.overlay.material.color.set(ok ? '#b8f48a' : '#f17870');
      }
    }

    renderTerritories(centerX, centerZ) {
      const w = this.world;
      for (const region of I.REGIONS) {
        if (Math.hypot(region.x - centerX, region.y - centerZ) > 2600) continue;
        const key = `territory:${region.index}`;
        let rec = this.entities.get(key);
        const claim = w.territories?.[region.index];
        const own = claim?.ownerId === (w.ownerId || 'offline-hero');
        const color = claim?.ownerId ? (own ? '#9ee67c' : '#e2a382') : '#e6dfb9';
        if (!rec) {
          const g = new THREE.Group();
          // Everything solid sits at the rim; the middle is open ground you can stand on to claim.
          const parts = [];
          const P = (c, sx, sy, sz, x, y, z) => parts.push({ c, s: [sx, sy, sz], p: [x, y, z], r: [0, 0, 0] });
          P('#8b8878', 150, 6, 150, 0, 3, 0);
          P('#a39f8c', 120, 4, 120, 0, 8, 0);
          for (const [sx, sz] of [[-62, -62], [62, -62], [-62, 62], [62, 62]]) P('#9a9684', 26, 4, 26, sx, 12, sz);
          const plate = new THREE.Mesh(mergeParts(parts), this.vcMat);
          plate.castShadow = true;
          plate.receiveShadow = true;
          g.add(plate);
          const pylon = new THREE.Mesh(GEO.crystal, this.noCut(() => this.material(color, { emissive: color, emissiveIntensity: 0.7 })));
          pylon.scale.set(18, 40, 18);
          pylon.castShadow = true;
          g.add(pylon);
          const ring = new THREE.Mesh(GEO.ringWide, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
          ring.rotation.x = -Math.PI / 2;
          ring.scale.set(115, 115, 115);
          ring.position.y = 4;
          g.add(ring);
          const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
          const beam = new THREE.Mesh(new THREE.CylinderGeometry(20, 34, 520, 10, 1, true), beamMat);
          beam.position.y = 280;
          beam.visible = false;
          g.add(beam);
          const flagPole = new THREE.Mesh(GEO.box, this.material('#4a3826'));
          flagPole.scale.set(8, 120, 8);
          flagPole.position.set(110, 60, 0);
          g.add(flagPole);
          const flag = new THREE.Mesh(GEO.box, this.material(color));
          flag.scale.set(44, 26, 5);
          flag.position.set(134, 100, 0);
          g.add(flag);
          const label = this.makeTextSprite('UNCLAIMED · HOLD 5S', color);
          label.scale.set(290, 58, 1);
          label.position.y = 230;
          label.visible = false;
          g.add(label);
          rec = { key, type: 'territory', model: g, stamp: this.epoch, pylon, ring, label, beam, flag };
          this.entities.set(key, rec);
          this.actorGroup.add(g);
        }
        rec.stamp = this.epoch;
        const gy = this.groundHeight(region.x, region.y);
        rec.model.position.set(region.x, gy, region.y);
        rec.pylon.material = this.noCut(() => this.material(color, { emissive: color, emissiveIntensity: 0.7 }));
        rec.pylon.rotation.y += this.frameDt * 0.7;
        // Floats well above head height, so walking onto the pedestal never clips through it.
        rec.pylon.position.y = 225 + Math.sin(this.clock * 1.8 + region.index) * 8;
        rec.ring.material.color.set(color);
        rec.ring.material.opacity = 0.4 + Math.sin(this.clock * 2.4 + region.index * 2) * 0.12;
        rec.beam.visible = !!claim?.ownerId;
        if (rec.beam.visible) {
          rec.beam.material.color.set(color);
          const sc = 1 + Math.sin(this.clock * 3 + region.index) * 0.08;
          rec.beam.scale.set(sc, 1, sc);
        }
        rec.flag.material = this.material(color);
        const near = Math.hypot(region.x - this.smoothTarget.x, region.y - this.smoothTarget.z) < 1300;
        if (!claim?.ownerId) {
          this.setLabel(rec.label, 'UNCLAIMED · HOLD 5S', '#e6dfb9');
          rec.label.visible = near && this.world.currentRegion()?.index !== region.index;
        } else if (!own) {
          this.setLabel(rec.label, String(claim.name || 'CLAIMED').toUpperCase().slice(0, 20), '#e2a382');
          rec.label.visible = near;
        } else {
          rec.label.visible = false;
        }
      }
    }

    updateFloatingEffects() {
      const alive = new Set(this.world.effects || []);
      for (const e of this.world.effects || []) {
        if (e.dust) continue;
        let item = this.effects.get(e);
        if (!item) {
          const sprite = this.makeTextSprite(e.text || '', '#fff2c8', 380, 78, false);
          sprite.scale.set(260, 54, 1);
          this.actorGroup.add(sprite);
          item = { sprite, x: e.x, z: e.y + 28, text: e.text };
          this.effects.set(e, item);
        }
        const k = clamp(e.life / (e.maxLife || 1), 0, 1);
        item.sprite.position.set(item.x, this.groundHeight(item.x, item.z) + 82 + (1 - k) * 85, item.z);
        item.sprite.material.opacity = k;
      }
      for (const [key, item] of this.effects) {
        if (alive.has(key)) continue;
        this.actorGroup.remove(item.sprite);
        if (item.sprite.userData.ownMap) item.sprite.material.map?.dispose();
        item.sprite.material.dispose();
        this.effects.delete(key);
      }
    }

    renderProjectiles() {
      const w = this.world;
      for (const p of w.projectiles || []) {
        const key = `projectile:${p.id}`;
        let rec = this.entities.get(key);
        if (!rec) {
          const color = p.color || '#f4e7ba';
          let mesh;
          if (p.kind === 'rocket') {
            mesh = new THREE.Group();
            const nose = new THREE.Mesh(GEO.rocket, this.material(color, { emissive: color, emissiveIntensity: 0.4 }));
            nose.rotation.x = Math.PI / 2;
            mesh.add(nose);
            const fin = new THREE.Mesh(GEO.box, this.material('#3f3a35'));
            fin.scale.set(22, 4, 18);
            fin.position.z = -14;
            mesh.add(fin);
          } else if (p.kind === 'grenade') {
            mesh = new THREE.Mesh(GEO.box, this.material(color, { emissive: color, emissiveIntensity: 0.55 }));
            mesh.scale.set(17, 17, 17);
            mesh.castShadow = true;
          } else {
            mesh = new THREE.Group();
            const shaft = new THREE.Mesh(GEO.box, this.material('#6b5136'));
            shaft.scale.set(4, 4, 44);
            mesh.add(shaft);
            const head = new THREE.Mesh(GEO.box, this.material(color, { emissive: color, emissiveIntensity: 0.6 }));
            head.scale.set(8, 8, 14);
            head.position.z = 26;
            mesh.add(head);
          }
          rec = { key, type: 'projectile', model: mesh, stamp: this.epoch, trail: 0 };
          this.entities.set(key, rec);
          this.actorGroup.add(mesh);
        }
        rec.stamp = this.epoch;
        const obj = rec.model;
        const x = p.x;
        const z = p.y;
        const y = this.groundHeight(x, z) + 62;
        obj.position.set(x, y, z);
        const dx = p.vx || 0;
        const dz = p.vy || 0;
        if (Math.abs(dx) + Math.abs(dz) > 1) {
          this.tmpPosition.set(x + dx, y, z + dz);
          obj.lookAt(this.tmpPosition);
        }
        if (p.kind === 'grenade') obj.rotation.z += 0.15;
        rec.trail -= 1;
        if ((p.kind === 'rocket' || p.kind === 'grenade') && rec.trail <= 0) {
          rec.trail = 3;
          this.burst(x, y, z, p.kind === 'rocket' ? ['#ff9a3c', '#5a5a5a'] : [p.color || '#dcbaff'], 1, { speed: 20, up: 30, life: 0.4, gravity: 60, size: 9, spread: 8 });
        }
      }
    }

    renderPickups() {
      if (!this.pickupMats) this.pickupMats = new Map();
      for (const p of this.world.pickups || []) {
        const key = `pickup:${p.kind}:${p.x}:${p.y}`;
        let rec = this.entities.get(key);
        if (!rec) {
          const color = RESOURCE_COLORS[p.kind] || '#f3d57e';
          const g = new THREE.Group();
          const mesh = new THREE.Mesh(GEO.crystal, this.material(color, { emissive: color, emissiveIntensity: 0.6 }));
          mesh.scale.set(17, 24, 17);
          mesh.castShadow = true;
          g.add(mesh);
          const disc = new THREE.Mesh(GEO.circle, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
          disc.rotation.x = -Math.PI / 2;
          disc.scale.set(26, 26, 1);
          disc.position.y = -26;
          g.add(disc);
          rec = { key, type: 'pickup', model: g, stamp: this.epoch, gem: mesh };
          this.entities.set(key, rec);
          this.actorGroup.add(g);
        }
        rec.stamp = this.epoch;
        rec.model.visible = true;
        rec.unseen = 0;
        rec.model.position.set(p.x, this.groundHeight(p.x, p.y) + 36 + Math.sin(this.clock * 3 + p.x) * 5, p.y);
        rec.gem.rotation.y += 0.05;
      }
    }

    renderPaths() {
      const selected = this.world.selectedUnits?.() || [];
      for (const u of selected) {
        if (u.order !== 'move' || !u.path?.length) continue;
        const key = `route:${u.id}`;
        const last = u.path[u.path.length - 1];
        const sig = `${u.path.length}:${last.x.toFixed(0)},${last.y.toFixed(0)}`;
        let rec = this.entities.get(key);
        if (!rec) {
          const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: '#f8edbb', dashSize: 18, gapSize: 16, transparent: true, opacity: 0.85 }));
          const marker = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: '#f8edbb', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
          marker.rotation.x = -Math.PI / 2;
          const g = new THREE.Group();
          g.add(line, marker);
          rec = { key, type: 'route', model: g, stamp: this.epoch, line, marker, sig: '' };
          this.entities.set(key, rec);
          this.actorGroup.add(g);
          this.markOrder(last.x, last.y, u.order === 'attackMove' ? 'attack' : 'move');
        }
        rec.stamp = this.epoch;
        if (rec.sig !== sig) {
          rec.sig = sig;
          const pts = [{ x: u.x, z: u.y }, ...u.path.map((p) => ({ x: p.x, z: p.y }))];
          rec.line.geometry.dispose();
          rec.line.geometry = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p.x, this.groundHeight(p.x, p.z) + 6, p.z)));
          rec.line.computeLineDistances();
          rec.marker.position.set(last.x, this.groundHeight(last.x, last.y) + 5, last.y);
        }
        const s = 22 + Math.sin(this.clock * 6) * 4;
        rec.marker.scale.set(s, s, s);
      }
    }

    renderBolts() {
      const bolts = this.world.v11Bolts || [];
      for (const b of bolts) {
        let rec = this.boltMeshes.get(b);
        if (!rec) {
          const mesh = new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ color: b.color || '#ffffff', transparent: true, toneMapped: false, depthWrite: false }));
          mesh.frustumCulled = false;
          this.fxGroup.add(mesh);
          rec = { mesh };
          this.boltMeshes.set(b, rec);
        }
        const y1 = this.groundHeight(b.x, b.y) + 92;
        const y2 = this.groundHeight(b.toX, b.toY) + 72;
        const dx = b.toX - b.x;
        const dy = y2 - y1;
        const dz = b.toY - b.y;
        const len = Math.max(1, Math.hypot(dx, dy, dz));
        rec.mesh.position.set(b.x + dx / 2, y1 + dy / 2, b.y + dz / 2);
        rec.mesh.scale.set(5, 5, len);
        rec.mesh.lookAt(b.toX, y2, b.toY);
        rec.mesh.material.opacity = clamp(b.life / 0.17, 0, 1);
      }
      for (const [k, rec] of this.boltMeshes) {
        if (bolts.includes(k)) continue;
        this.fxGroup.remove(rec.mesh);
        rec.mesh.material.dispose();
        this.boltMeshes.delete(k);
      }
    }

    renderRemoteOwners() {
      const net = root.__ilmpireSyncClient;
      if (!net?.connected || !net.v7Owners) return;
      const ok = (n) => typeof n === 'number' && Number.isFinite(n);
      for (const [owner, p] of net.v7Owners) {
        if (owner === net.ownerId) continue;
        for (const st of p?.structures || []) {
          if (!I.BUILDINGS?.[st.type] || !ok(st.x) || !ok(st.y)) continue;
          this.renderBuilding({ id: `r:${owner}:${st.id}`, type: st.type, x: st.x, y: st.y });
        }
        for (const shot of p?.projectiles || []) {
          if (!ok(shot.x) || !ok(shot.y)) continue;
          const key = `rshot:${owner}:${shot.id}`;
          let rec = this.entities.get(key);
          if (!rec) {
            const mesh = this.noCut(() => new THREE.Mesh(GEO.crystal, this.material(shot.color || '#e7c9aa', { emissive: shot.color || '#e7c9aa', emissiveIntensity: 0.6 })));
            mesh.scale.set(10, 14, 10);
            rec = { key, type: 'projectile', model: mesh, stamp: this.epoch };
            this.entities.set(key, rec);
            this.actorGroup.add(mesh);
          }
          rec.stamp = this.epoch;
          rec.model.position.set(shot.x, this.groundHeight(shot.x, shot.y) + 62, shot.y);
          rec.model.rotation.y += 0.2;
        }
      }
    }

    syncWorld() {
      const w = this.world;
      this.epoch += 1;
      this.T.sync(w);
      this.pickables.length = 0;
      const centerX = this.placement?.active && this.placement.camera ? this.placement.camera.x : w.hero.x;
      const centerZ = this.placement?.active && this.placement.camera ? this.placement.camera.y : w.hero.y;
      this.ensureChunks(centerX, centerZ);
      this.renderBraziers(centerX, centerZ);
      const viewRadius = clamp(this.cameraDistance * 2.6, 3000, 9000);

      this.actor('hero:local', w.hero, 'hero', 'hero', '', '');
      if (w.hero.walking) {
        this.dustTimer -= 1;
        if (this.dustTimer <= 0) {
          this.dustTimer = 10;
          const gy = this.groundHeight(w.hero.x, w.hero.y);
          this.burst(w.hero.x, gy + 6, w.hero.y, ['#cfc39a', '#a89a7a'], 1, { speed: 40, up: 60, life: 0.5, gravity: 160, size: 7, spread: 24 });
        }
      }
      if (this.lastLevel && w.level > this.lastLevel) {
        const gy = this.groundHeight(w.hero.x, w.hero.y);
        this.burst(w.hero.x, gy + 60, w.hero.y, ['#ffe27a', '#fff6c8', '#d8ad49'], 26, { speed: 200, up: 320, life: 1.1, size: 10, spread: 40 });
      }
      this.lastLevel = w.level;
      for (const soldier of w.soldiers || []) {
        if (Math.hypot(soldier.x - centerX, soldier.y - centerZ) > viewRadius && !this.world.selected?.has(soldier.id)) continue;
        this.actor(`soldier:${soldier.id}`, soldier, 'ally', 'soldier', (I.TROOP_TYPES[soldier.variant]?.label || 'SOLDIER').toUpperCase(), soldier.variant || 'standard');
      }
      for (const other of w.remotePlayers || []) {
        if (other.hero && Math.hypot(other.hero.x - centerX, other.hero.y - centerZ) < viewRadius) {
          const nm = `${String(other.name || 'PLAYER').slice(0, 14)}${other.kind === 'ai' ? ' [AI]' : ''}`;
          this.actor(`remote:${other.id}:hero`, other.hero, 'hero', 'hero', nm, other.kind || 'standard');
        }
        for (const u of other.soldiers || []) {
          if (Math.hypot(u.x - centerX, u.y - centerZ) > viewRadius) continue;
          this.actor(`remote:${other.id}:soldier:${u.id}`, u, 'enemy', 'soldier', '', u.variant || 'standard');
        }
      }
      for (const e of w.enemies || []) {
        const wasAlive = this.lastAlive.get(e.id);
        if (wasAlive && !e.alive) {
          const gy = this.groundHeight(e.x, e.y);
          this.burst(e.x, gy + 50, e.y, ['#c0392b', '#7a5a45', '#e8e2d0'], 22, { speed: 220, up: 260, life: 0.9, size: 10, spread: 40 });
        }
        this.lastAlive.set(e.id, !!e.alive);
        if (this.lastAlive.size > 400) this.lastAlive.clear();
        if (!e.alive || Math.hypot(e.x - centerX, e.y - centerZ) > viewRadius) continue;
        this.actor(`enemy:${e.id}`, e, 'enemy', e.type, I.FOES?.[e.type]?.name || e.name || e.type, 'enemy');
      }
      for (const node of w.nodes || []) {
        if (Math.hypot(node.x - centerX, node.y - centerZ) > viewRadius + node.radius) continue;
        this.renderNode(node);
      }
      for (const b of w.allBarracks?.() || []) this.renderBarracks(b, false);
      for (const b of w.allConstructions?.() || []) this.renderBarracks(b, true, `construction:${b.id || `${b.x}-${b.y}`}`);
      for (const s of w.structures || []) this.renderBuilding(s);
      if (this.placement?.active && this.placement.building) {
        this.renderBarracks({ ...this.placement.building, id: 'placement-preview' }, true, 'placement:preview');
      }
      this.renderTerritories(centerX, centerZ);
      this.renderRemoteOwners();
      this.renderBolts();
      this.renderProjectiles();
      this.renderPickups();
      this.renderPaths();
      this.updateFloatingEffects();

      for (const [key, rec] of this.entities) {
        if (rec.stamp === this.epoch) continue;
        if (rec.type === 'actor' || rec.type === 'node' || rec.type === 'pickup') {
          rec.unseen = (rec.unseen || 0) + 1;
          const root = rec.model.root || rec.model;
          if (root) root.visible = false;
          if (rec.unseen < 45) continue;
        }
        this.removeRecord(rec);
      }
    }

    updateWater(dt) {
      const pulse = 0.88 + Math.sin(this.clock * 1.7) * 0.04;
      for (const m of this.waterMeshes) if (m.material) m.material.opacity = pulse;
      for (const e of this.lavaMats) e.mat.emissiveIntensity = 1.0 + Math.sin(this.clock * 3.2 + e.phase) * 0.35;
      for (const e of this.lavaLights) e.light.intensity = 40 + Math.sin(this.clock * 9 + e.phase) * 9 + Math.sin(this.clock * 23 + e.phase * 2) * 4;
      if (this.sparkles && this.sparkData.length) {
        for (let i = 0; i < this.sparkData.length; i += 1) {
          const s = this.sparkData[i];
          const x = s.x + Math.sin(this.clock * 0.7 + s.phase) * 24 + ((this.clock * s.speed + s.phase * 40) % 120) - 60;
          const tw = 0.5 + 0.5 * Math.sin(this.clock * 3 + s.phase * 3);
          this.tmpPosition.set(x, -9 + Math.sin(this.clock * 2 + s.phase) * 1.5, s.z);
          const sc = 5 + tw * 7;
          this.tmpScale.set(sc, 1.6, sc * 0.6);
          this.tmpMatrix.compose(this.tmpPosition, this.tmpQuaternion, this.tmpScale);
          this.sparkles.setMatrixAt(i, this.tmpMatrix);
        }
        this.sparkles.instanceMatrix.needsUpdate = true;
      }
      this.emberTimer -= dt;
      if (this.emberTimer <= 0 && this.lavaPools.length) {
        this.emberTimer = 0.12;
        const pool = this.lavaPools[(Math.random() * this.lavaPools.length) | 0];
        if (Math.hypot(pool.x - this.smoothTarget.x, pool.z - this.smoothTarget.z) < 2600) {
          this.burst(pool.x + (Math.random() - 0.5) * 300, 0, pool.z + (Math.random() - 0.5) * 220, ['#ff6a1e', '#ffb13c', '#ff3d00'], 2, { speed: 26, up: 120, life: 1.4, gravity: -60, size: 8, spread: 60 });
        }
      }
      if (this.captureArc) {
        const w = this.world;
        const show = w.captureProgress > 0.02 && w.captureRegion >= 0;
        this.captureArc.visible = show;
        if (show) {
          const region = I.REGIONS[w.captureRegion];
          if (region) {
            this.captureArc.position.set(region.x, this.groundHeight(region.x, region.y) + 4, region.y);
            const frac = clamp(w.captureProgress / 5, 0.001, 1);
            if (Math.abs(frac - (this.captureArc.userData.frac || 0)) > 0.02) {
              this.captureArc.userData.frac = frac;
              this.captureArc.geometry.dispose();
              this.captureArc.geometry = new THREE.RingGeometry(88, 116, 48, 1, Math.PI / 2, frac * TAU);
            }
            this.captureArc.material.opacity = 0.65 + Math.sin(this.clock * 6) * 0.2;
          }
        }
      }
    }

    draw() {
      const now = performance.now();
      const dt = Math.min(0.05, this._previous ? (now - this._previous) / 1000 : 0.016);
      this._previous = now;
      this.frameDt = Math.max(0.001, dt);
      this.clock += dt;
      this.frame += 1;
      if (this.lastWorld !== this.world) {
        this.lastWorld = this.world;
        for (const [, rec] of this.entities) this.removeRecord(rec);
        this.entities.clear();
        for (const [, chunk] of this.chunks) this.disposeChunk(chunk);
        this.chunks.clear();
        this.groundMeshes.length = 0;
        this.rebuildQueue.length = 0;
        this.lodDown.length = 0;
        this.firstChunks = true;
        this.featureKey = '';
        this.brazierKey = '';
        for (const [, bolt] of this.boltMeshes) {
          this.fxGroup.remove(bolt.mesh);
          bolt.mesh.material.dispose();
        }
        this.boltMeshes.clear();
        for (const [, item] of this.effects) {
          this.actorGroup.remove(item.sprite);
          if (item.sprite.userData.ownMap) item.sprite.material.map?.dispose();
          item.sprite.material.dispose();
        }
        this.effects.clear();
        this.lastNodeAmount.clear();
        this.lastAlive.clear();
        this.reticles.forEach((e) => this.removeReticle(e));
        this.reticles = [];
        this.slashes.forEach((e) => this.removeSlash(e));
        this.slashes = [];
        this.shadowDirty = true;
      }
      this.updateCamera(dt);
      this.syncWorld();
      this.updateWater(dt);
      this.updateBraziers(dt);
      this.updateParticles(dt);
      this.updateCombatEffects(dt);
      this.updateClouds(dt);
      const anyMoving = this.world.hero.walking || (this.world.soldiers || []).some((u) => u.walking);
      if (anyMoving || this.frame % 2 === 0 || this.shadowDirty) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowDirty = false;
      }
      if (this.contextLost) return;
      this.renderer.render(this.scene, this.camera);
    }

    dispose() {
      this.reticles.forEach((e) => this.removeReticle(e));
      this.slashes.forEach((e) => this.removeSlash(e));
      for (const [, e] of this.labelCache) e.tex.dispose();
      this.labelCache.clear();
      this.resizeObserver?.disconnect();
      this.canvas.removeEventListener('pointerdown', this._orbitDown);
      this.canvas.removeEventListener('pointermove', this._orbitMove);
      window.removeEventListener('pointerup', this._orbitUp);
      this.canvas.removeEventListener('wheel', this._wheel);
      this.canvas.removeEventListener('contextmenu', this._context);
      window.removeEventListener('keydown', this._cameraKey);
      window.removeEventListener('keyup', this._cameraKeyUp);
      window.removeEventListener('resize', this._resize);
      this.renderer.dispose();
    }
  }

  const oldSnapshot = I.Controls.prototype.snapshot;
  const oldApplyMove = I.Controls.prototype.applyMove;
  I.Controls.prototype.applyMove = function (point) {
    const result = oldApplyMove.call(this, point);
    if (result?.ok && point) this.renderer?.markOrder(point.x, point.y, 'move');
    return result;
  };
  I.Controls.prototype.snapshot = function () {
    const input = oldSnapshot.call(this);
    let dx = input.dx;
    let dy = input.dy;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    const yaw = this.renderer?.yaw;
    let rx = dx;
    let ry = dy;
    if (yaw !== undefined) {
      rx = Math.cos(yaw) * dx + Math.sin(yaw) * dy;
      ry = -Math.sin(yaw) * dx + Math.cos(yaw) * dy;
    }
    const now = performance.now();
    const dt = Math.min(0.05, (now - (this._smoothTime || now)) / 1000);
    this._smoothTime = now;
    const sm = this._smoothMove || (this._smoothMove = { x: 0, y: 0 });
    const k = 1 - Math.exp(-dt * (len > 0.02 ? 15 : 24));
    sm.x += (rx - sm.x) * k;
    sm.y += (ry - sm.y) * k;
    if (len < 0.02 && Math.hypot(sm.x, sm.y) < 0.04) { sm.x = 0; sm.y = 0; }
    input.dx = sm.x;
    input.dy = sm.y;
    return input;
  };

  I.Renderer = Renderer3D;
})(globalThis);
/* @3d-end */

