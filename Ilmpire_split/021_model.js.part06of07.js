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
  // Beveled voxel edges: retains the cubic silhouette with a small smooth chamfer.
  const softBox = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
  { const a = softBox.attributes.position;
    for (let i=0;i<a.count;i++) {
      const x=a.getX(i),y=a.getY(i),z=a.getZ(i),b=0.09;
      const px=Math.min(.5-b,Math.max(-.5+b,x));
      const py=Math.min(.5-b,Math.max(-.5+b,y));
      const pz=Math.min(.5-b,Math.max(-.5+b,z));
      const dx=x-px,dy=y-py,dz=z-pz,len=Math.hypot(dx,dy,dz)||1;
      a.setXYZ(i,px+b*dx/len,py+b*dy/len,pz+b*dz/len);
    }
    softBox.computeVertexNormals();
  }
  GEO.softBox=softBox;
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
      this.maxDpr = 0.72; // Low default: quality controller can raise this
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
      this.scene.background = new THREE.Color('#9fced8');
      this.scene.fog = new THREE.Fog('#b8cfcc', 2300, 6000);
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
      this.contextLost = false;
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.contextLost = true; });
      canvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; this.shadowDirty = true; });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.06;
      this.renderer.shadowMap.enabled = false; // Low preset; settings can enable shadows
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;

      this.hemi = new THREE.HemisphereLight('#effaff', '#5c6144', 1.38);
      this.scene.add(this.hemi);
      this.bounceLight = new THREE.AmbientLight('#8da66b', 0.17);
      this.scene.add(this.bounceLight);
      this.sun = new THREE.DirectionalLight('#ffddb0', 2.35);
      this.sun.position.set(0, 3000, 0);
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(512, 512);
      this.sun.shadow.camera.near = 100;
      this.sun.shadow.camera.far = 9000;
      this.sun.shadow.camera.left = -1500;
      this.sun.shadow.camera.right = 1500;
      this.sun.shadow.camera.top = 1500;
      this.sun.shadow.camera.bottom = -1500;
      this.sun.shadow.bias = -0.00025;
      this.sun.shadow.normalBias = 0.025;
      this.scene.add(this.sun, this.sun.target);
      this.fill = new THREE.DirectionalLight('#9ecce3', 0.55);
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
      this.capMat = new THREE.MeshStandardMaterial({ map: this.capTexture, roughness: 0.94, metalness: 0.0 });
      this.bodyMat = new THREE.MeshStandardMaterial({ map: this.sideTexture, roughness: 0.98, metalness: 0.0 });
      this.leafMat = this.patchCut(new THREE.MeshStandardMaterial({ map: this.capTexture, roughness: 0.94, metalness: 0.0 }));
      if(!GEO.voxelShadowPlane){GEO.voxelShadowPlane=new THREE.PlaneGeometry(1,1);GEO.voxelShadowPlane.rotateX(-Math.PI/2);SHARED_GEOS.add(GEO.voxelShadowPlane);}
      const shc=document.createElement('canvas');shc.width=64;shc.height=64;
      const shg=shc.getContext('2d'),sg=shg.createRadialGradient(32,32,1,32,32,31);
      sg.addColorStop(0,'rgba(18,35,25,.38)');sg.addColorStop(.45,'rgba(22,43,29,.24)');sg.addColorStop(1,'rgba(22,43,29,0)');
      shg.fillStyle=sg;shg.fillRect(0,0,64,64);
      this.voxelShadowMap=new THREE.CanvasTexture(shc);
      this.voxelShadowMat=new THREE.MeshBasicMaterial({map:this.voxelShadowMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:THREE.DoubleSide});
      this.trunkMat = this.patchCut(new THREE.MeshStandardMaterial({ map: this.sideTexture, color: '#92694b', roughness: 0.96 }));
      this.rockMat = this.patchCut(new THREE.MeshStandardMaterial({ map: this.capTexture, roughness: 0.99 }));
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
      const next = Math.max(0.5, Math.min(window.devicePixelRatio || 1, this.maxDpr ?? 0.72));
      if(!this.appliedDpr||Math.abs(next-this.appliedDpr)>0.01){
        this.dpr=next;this.appliedDpr=next;this.renderer.setPixelRatio(next);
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
          if (Math.abs(px) > I.CONFIG.worldLimit+500 || Math.abs(pz) > I.CONFIG.worldLimit+500) break;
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
        biome === 'Forest' ? '#4c9b53' : biome === 'Lava' ? '#755856' : biome === 'Desert' ? '#dbb978' : biome === 'Frost' ? '#b8d6dd' : '#78b75b',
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
        c.set('#a3a294');
        c.multiplyScalar(0.9 + hash(Math.floor(x / 22), Math.floor(z / 22)) * 0.2);
      }
      if (terrain.kind === 'bridge') c.set('#b58c60');
      if (WATER_KINDS.has(terrain.kind)) c.set('#407f8f');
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
      const dirt = new THREE.Color('#7e5740');
      const stone = new THREE.Color('#86817a');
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
      const leaves = new THREE.InstancedMesh((this.qualityPreset==='high'||this.qualityPreset==='ultra')?GEO.softBox:GEO.box, this.leafMat, 260);
      const tufts = new THREE.InstancedMesh(GEO.box, this.leafMat, 170);
      const rocks = new THREE.InstancedMesh((this.qualityPreset==='high'||this.qualityPreset==='ultra')?GEO.softBox:GEO.box, this.rockMat, 150);
      const heads = new THREE.InstancedMesh(GEO.box, this.leafMat, 80);
      const shade = new THREE.InstancedMesh(GEO.voxelShadowPlane, this.voxelShadowMat, 70);
      const embers = new THREE.InstancedMesh(GEO.box, this.emberMat, 44);
      const c = { t: 0, l: 0, g: 0, r: 0, hd: 0, em: 0, sh: 0 };
      const cap = { t: 70, l: 260, g: 170, r: 150, hd: 80, em: 44, sh: 70 };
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
              set(shade, 'sh', x, h + 1.6, z, 120 + seed * 55, 1, 118 + seed2 * 42);
              set(trunks, 't', x, h + th / 2, z, 20, th, 20);
              if (pine) {
                const w0 = 86 + seed * 30;
                const leaf = biome === 'Frost' ? '#7ba6a2' : '#367d48';
                set(leaves, 'l', x, h + th + 18, z, w0, 30, w0, leaf);
                set(leaves, 'l', x, h + th + 48, z, w0 * 0.68, 28, w0 * 0.68, leaf);
                set(leaves, 'l', x, h + th + 76, z, w0 * 0.4, 26, w0 * 0.4, biome === 'Frost' ? '#e8f2f0' : '#4b8c3c');
              } else {
                const leaf = seed < 0.08 ? '#358c52' : '#499b52';
                const size = 74 + seed2 * 36;
                set(leaves, 'l', x, h + th + size * 0.3, z, size, size * 0.7, size, leaf);
                set(leaves, 'l', x + 10, h + th + size * 0.72, z - 8, size * 0.58, size * 0.42, size * 0.58, '#6cbf61');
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
      shade.count = c.sh;
      trunks.count = c.t;
      leaves.count = c.l;
      tufts.count = c.g;
      rocks.count = c.r;
      heads.count = c.hd;
      embers.count = c.em;
      const group = new THREE.Group();
      const shadowed = new Set([trunks, leaves, rocks]);
      for (const m of [trunks, leaves, tufts, rocks, heads, embers, shade]) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.castShadow = shadowed.has(m);
        if (m===shade){m.renderOrder=1;m.castShadow=false;m.receiveShadow=false;}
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
