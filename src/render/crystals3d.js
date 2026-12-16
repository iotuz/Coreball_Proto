/* Self-contained module: publishes its API on window.COREBALL_*; imported by src/main.js in a fixed order. */
/* Live, flat-shaded 3D meshes for all crystal tiers. No external libraries. */
(() => {
  'use strict';
  const surface = document.createElement('canvas');
  let gl = null,
    instancing = null,
    program = null,
    meshes = [],
    enabled = true,
    available = false,
    healthy = false,
    lastError = '',
    software = false,
    softwareFrame = -1;
  try {
    enabled = localStorage.getItem('coreball-gray-3d') !== 'off';
  } catch {}
  const vertexSource = `
precision highp float;
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec4 aInstance;
attribute vec3 aBary;
attribute vec3 aEdges;
uniform vec2 uBoard;
uniform float uTime;
uniform vec3 uTint;
uniform float uStrength;
uniform float uTier;
varying vec3 vNormal;
varying vec3 vPosition;
varying float vAlpha;
varying vec3 vBary;
varying vec3 vEdges;
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
void main(){
 float seed=aInstance.z;
 float ax=.45+sin(uTime*.38+seed)*.22;
 float ay=-.20+cos(uTime*.31+seed*1.7)*.28;
 float az=sin(seed*2.7)*.26+sin(uTime*.18+seed)*.08;
 mat3 rotation=rz(az)*ry(ay)*rx(ax);
 vec3 position=rotation*aPosition;
 float scale=8.2;
 float perspective=1./(1.-position.z*.32);
 vec2 world=vec2(aInstance.x+position.x*scale*perspective,aInstance.y-position.y*scale*perspective);
 gl_Position=vec4(world.x/uBoard.x*2.-1.,1.-world.y/uBoard.y*2.,-position.z*.1,1.);
 vNormal=rotation*aNormal;vPosition=position;vAlpha=aInstance.w;vBary=aBary;vEdges=aEdges;
}`;
  const fragmentSource = `
precision highp float;
uniform float uTime;
uniform vec3 uTint;
uniform float uStrength;
uniform float uTier;
varying vec3 vNormal;
varying vec3 vPosition;
varying float vAlpha;
varying vec3 vBary;
varying vec3 vEdges;
vec3 environment(vec3 ray){
 float sky=smoothstep(-.65,.8,ray.y);
 vec3 color=mix(vec3(.025,.035,.055),vec3(.72,.80,.88),sky);
 float box=pow(max(0.,dot(ray,normalize(vec3(-.6,.8,1.)))),18.);
 float strip=pow(max(0.,1.-abs(ray.x*.48+ray.y+.2)*3.8),10.);
 float edge=pow(max(0.,dot(ray,normalize(vec3(.8,-.35,.7)))),65.);
 return color+vec3(1.1,1.15,1.2)*box+vec3(.65,.78,.92)*strip*.8+vec3(.8,.9,1.)*edge*.55;
}
void main(){
 vec3 n=normalize(vNormal),view=vec3(0.,0.,1.);
 if(!gl_FrontFacing)n=-n;
 float facing=abs(dot(n,view));
 float fresnel=.065+.85*pow(1.-facing,3.);
 vec3 reflected=environment(reflect(-view,n));
 vec3 refracted=environment(refract(-view,n,1./1.52));
 vec3 key=normalize(vec3(-.55,.65,.9));
 float spec=pow(max(0.,dot(n,normalize(key+view))),48.);
 float glint=pow(max(0.,dot(n,normalize(vec3(sin(uTime*.22)*.7,.3,1.)))),75.);
 float fire=pow(max(0.,sin(atan(n.y,n.x)*3.+n.z*7.+uTime*.15)),8.);
 float caustic=pow(max(0.,1.-abs(vPosition.x*.8-vPosition.y*.55+vPosition.z*.4)*2.8),13.);
 vec3 color=mix(refracted*.30,reflected,.55+fresnel*.35)+vec3(.035,.055,.075);
 color+=vec3(1.,1.,1.)*(spec*2.3+glint*1.35+fire*1.05);
 color+=vec3(.4,.55,.7)*caustic*.1;
 color=pow(clamp(color,0.,1.),vec3(.82));
 color=mix(color,color*uTint,.78);
 color=mix(color,uTint*(.22+length(reflected)*.50),.22);
 float line=1.-smoothstep(.007,.027,min(min(vBary.x+(1.-vEdges.x),vBary.y+(1.-vEdges.y)),vBary.z+(1.-vEdges.z)));
 float edgeLight=line*(.38+.44*fresnel);
 color=mix(color,mix(uTint,vec3(1.),.72),edgeLight);
 float opacity=clamp(.24+fresnel*.38+spec*.65+glint*.42+fire*.35+edgeLight*.5,.08,.86)*vAlpha;
 if(uTier<.5){color+=vec3(.12,.16,.21);color=mix(color,vec3(.83,.92,1.),edgeLight*.8);}
 else if(uTier<1.5){color+=vec3(.21,.22,.23);color=mix(color,vec3(1.),edgeLight*.9);}
 else{color+=uTint*.16;}
 float polish=pow(max(0.,1.-abs(vPosition.x*.55+vPosition.y-.32-sin(uTime*.24)*.35)*8.),12.);
 color=mix(color,vec3(1.),polish*.85);
 opacity=min(.88,opacity*uStrength);if(!gl_FrontFacing)opacity*=.45;gl_FragColor=vec4(color*opacity,opacity);
}`;
  function shader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(s) || 'Gray crystal shader failed');
    return s;
  }
  function geometry(outline) {
    const vertices = [],
      normals = [];
    const point = (p, scale, z) => [p[0] * scale, p[1] * scale, z];
    function triangle(a, b, c) {
      const u = b.map((x, i) => x - a[i]),
        v = c.map((x, i) => x - a[i]);
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const length = Math.hypot(...n) || 1;
      n = n.map((x) => x / length);
      for (const p of [a, b, c]) {
        vertices.push(...p);
        normals.push(...n);
      }
    }
    const count = outline.length;
    // Staggered crown stars and a two-ring pavilion. These are different cuts,
    // not extra coplanar triangles: each surface has its own reflection normal.
    const table = outline.map((p) => point(p, 0.43, 0.44));
    const stars = outline.map((p, i) => {
      const q = outline[(i + 1) % count];
      return [(p[0] + q[0]) * 0.43, (p[1] + q[1]) * 0.43, 0.24];
    });
    const lower = outline.map((p, i) => {
      const q = outline[(i + 1) % count];
      return [(p[0] + q[0]) * 0.31, (p[1] + q[1]) * 0.31, -0.47];
    });
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count,
        k = (i + count - 1) % count,
        gi = point(outline[i], 1, 0),
        gj = point(outline[j], 1, 0),
        bi = point(outline[i], 0.98, -0.07),
        bj = point(outline[j], 0.98, -0.07);
      triangle([0, 0, 0.44], table[i], table[j]);
      triangle(table[i], stars[i], table[j]);
      triangle(table[i], gi, stars[i]);
      triangle(table[i], stars[k], gi);
      triangle(stars[i], gi, gj);
      triangle(gi, bi, bj);
      triangle(gi, bj, gj);
      triangle(bi, lower[i], bj);
      triangle(bi, lower[k], lower[i]);
      triangle(lower[k], [0, 0, -0.92], lower[i]);
    }
    const bary = [],
      edges = [],
      adjacent = new Map(),
      key = (p) => p.map((x) => x.toFixed(5)).join(','),
      edgeKey = (a, b) => [key(a), key(b)].sort().join('|');
    for (let i = 0; i < vertices.length; i += 9)
      for (let e = 0; e < 3; e++) {
        const a = vertices.slice(i + ((e + 1) % 3) * 3, i + ((e + 1) % 3) * 3 + 3),
          b = vertices.slice(i + ((e + 2) % 3) * 3, i + ((e + 2) % 3) * 3 + 3),
          k = edgeKey(a, b);
        if (!adjacent.has(k)) adjacent.set(k, []);
        adjacent.get(k).push({ triangle: i, normal: normals.slice(i, i + 3), a, b });
      }
    const facetEdges = [];
    for (const entries of adjacent.values()) {
      const a = entries[0],
        b = entries[1];
      if (!b || a.normal.reduce((v, x, i) => v + x * b.normal[i], 0) < 0.985) facetEdges.push(a);
    }
    const cuts = new Set(facetEdges.map((e) => edgeKey(e.a, e.b)));
    for (let i = 0; i < vertices.length; i += 9) {
      const mask = [];
      for (let e = 0; e < 3; e++) {
        const a = vertices.slice(i + ((e + 1) % 3) * 3, i + ((e + 1) % 3) * 3 + 3),
          b = vertices.slice(i + ((e + 2) % 3) * 3, i + ((e + 2) % 3) * 3 + 3);
        mask.push(cuts.has(edgeKey(a, b)) ? 1 : 0);
      }
      bary.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
      edges.push(...mask, ...mask, ...mask);
    }
    return {
      positions: new Float32Array(vertices),
      normals: new Float32Array(normals),
      bary: new Float32Array(bary),
      edges: new Float32Array(edges),
      facetEdges,
      count: vertices.length / 3,
    };
  }
  function makeMesh(outline) {
    const model = geometry(outline),
      baryBuffer = gl.createBuffer(),
      edgeBuffer = gl.createBuffer(),
      position = gl.createBuffer(),
      normal = gl.createBuffer(),
      instances = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, position);
    gl.bufferData(gl.ARRAY_BUFFER, model.positions, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, normal);
    gl.bufferData(gl.ARRAY_BUFFER, model.normals, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, baryBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, model.bary, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, edgeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, model.edges, gl.STATIC_DRAW);
    return {
      ...model,
      position,
      normal,
      baryBuffer,
      edgeBuffer,
      instances,
      data: new Float32Array(256 * 4),
    };
  }
  function shapes() {
    const round = Array.from({ length: 16 }, (_, i) => {
      const a = (i * Math.PI) / 8 + Math.PI / 16;
      return [Math.cos(a), Math.sin(a)];
    });
    const emerald = [
      [-0.48, -1],
      [0.48, -1],
      [0.72, -0.72],
      [0.72, 0.72],
      [0.48, 1],
      [-0.48, 1],
      [-0.72, 0.72],
      [-0.72, -0.72],
    ];
    const pear = [
      [0, 1.06],
      [-0.45, 0.55],
      [-0.72, 0],
      [-0.65, -0.65],
      [-0.35, -0.95],
      [0, -1.05],
      [0.35, -0.95],
      [0.65, -0.65],
      [0.72, 0],
      [0.45, 0.55],
    ];
    const princess = [
      [-0.48, -0.95],
      [0.48, -0.95],
      [0.88, -0.5],
      [0.88, 0.5],
      [0.48, 0.95],
      [-0.48, 0.95],
      [-0.88, 0.5],
      [-0.88, -0.5],
    ];

    return [round, emerald, pear, princess];
  }
  const softwareModels = shapes().map(geometry),
    softwareAtlas = document.createElement('canvas');
  softwareAtlas.width = softwareAtlas.height = 960;
  const softwareCtx = softwareAtlas.getContext('2d');
  const fireAtlas = document.createElement('canvas');
  fireAtlas.width = fireAtlas.height = 960;
  const fireCtx = fireAtlas.getContext('2d');

  function setup() {
    available = false;
    healthy = false;
    gl = surface.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      depth: true,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    });
    if (!gl) {
      software = true;
      available = true;
      healthy = true;
      lastError = '';
      return;
    }
    instancing = gl.getExtension('ANGLE_instanced_arrays');
    if (!instancing) {
      software = true;
      available = true;
      healthy = true;
      lastError = '';
      return;
    }
    const vs = shader(gl.VERTEX_SHADER, vertexSource),
      fs = shader(gl.FRAGMENT_SHADER, fragmentSource);
    program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program) || 'Gray crystal program failed');
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    program.bary = gl.getAttribLocation(program, 'aBary');
    program.edges = gl.getAttribLocation(program, 'aEdges');
    program.position = gl.getAttribLocation(program, 'aPosition');
    program.normal = gl.getAttribLocation(program, 'aNormal');
    program.instance = gl.getAttribLocation(program, 'aInstance');
    program.board = gl.getUniformLocation(program, 'uBoard');
    program.time = gl.getUniformLocation(program, 'uTime');
    program.tint = gl.getUniformLocation(program, 'uTint');
    program.strength = gl.getUniformLocation(program, 'uStrength');
    program.tier = gl.getUniformLocation(program, 'uTier');
    meshes = shapes().map(makeMesh);
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // Render both sides: a pavilion remains visible while the gem rocks.
    gl.enable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.clearColor(0, 0, 0, 0);
    software = false;
    available = true;
    healthy = true;
    lastError = '';
  }

  const palette = [
    '#b4c8df',
    '#ffffff',
    '#32e8a6',
    '#36caff',
    '#b46bff',
    '#ffb342',
    '#ff4b82',
    '#575575',
    '#b5c7de',
    '#dfae55',
  ];
  const hpTiers = [1, 2, 3, 5, 10, 15, 20, 25, 30, 40];
  function tierOf(g) {
    if (g.boss) return 5;
    if (g.super) return 4;
    const i = hpTiers.findIndex((hp) => g.hp <= hp);
    return i < 0 ? 9 : i;
  }
  const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const coloredAtlases = palette.map(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 960;
    return c;
  });
  let colorFrame = -1;
  const tintScratch = document.createElement('canvas');
  tintScratch.width = tintScratch.height = 960;
  const atlasFrames = Array(10).fill(-1),
    bossGlass = document.createElement('canvas');
  bossGlass.width = bossGlass.height = 960;
  let bossGlassFrame = -1;
  function atlasFor(tier, time) {
    softwareTiles(time);
    if (atlasFrames[tier] !== softwareFrame) {
      atlasFrames[tier] = softwareFrame;
      const c = coloredAtlases[tier].getContext('2d');
      c.clearRect(0, 0, 960, 960);
      c.drawImage(softwareAtlas, 0, 0);
      c.globalCompositeOperation = 'source-atop';
      c.globalAlpha = tier === 0 ? 0.27 : tier === 1 ? 0.18 : 0.43;
      c.fillStyle = palette[tier];
      c.fillRect(0, 0, 960, 960);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
      const scratch = tintScratch.getContext('2d');
      scratch.clearRect(0, 0, 960, 960);
      scratch.drawImage(coloredAtlases[tier], 0, 0);
      c.globalAlpha = tier === 0 ? 0.45 : 0.5;
      c.drawImage(tintScratch, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'screen';
      c.globalAlpha = tier === 0 ? 0.85 : 1;
      c.drawImage(fireAtlas, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-atop';
      for (let row = 0; row < 4; row++) {
        const y = row * 240 + 120 + Math.sin(time * 0.00024 + row) * 36,
          shine = c.createLinearGradient(0, y - 12, 0, y + 12);
        shine.addColorStop(0, '#ffffff00');
        shine.addColorStop(0.45, '#ffffff00');
        shine.addColorStop(0.5, tier === 0 ? '#e5f5ffdf' : '#ffffffdf');
        shine.addColorStop(0.6, '#ffffff00');
        shine.addColorStop(1, '#ffffff00');
        c.fillStyle = shine;
        c.fillRect(0, row * 240, 960, 240);
      }
      c.globalCompositeOperation = 'source-over';
    }
    return coloredAtlases[tier];
  }
  function bossAtlas(time) {
    softwareTiles(time);
    if (bossGlassFrame !== softwareFrame) {
      bossGlassFrame = softwareFrame;
      const c = bossGlass.getContext('2d');
      c.clearRect(0, 0, 960, 960);
      c.drawImage(softwareAtlas, 0, 0);
      c.globalCompositeOperation = 'source-atop';
      c.globalAlpha = 0.66;
      c.fillStyle = '#ffd879';
      c.fillRect(0, 0, 960, 960);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
      const tmp = tintScratch.getContext('2d');
      tmp.clearRect(0, 0, 960, 960);
      tmp.drawImage(bossGlass, 0, 0);
      c.globalAlpha = 0.45;
      c.drawImage(tintScratch, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'screen';
      c.drawImage(fireAtlas, 0, 0);
      c.globalCompositeOperation = 'source-over';
    }
    return bossGlass;
  }
  function visualPhase(g) {
    if (g.visualPhase === undefined)
      g.visualPhase = Math.abs(Math.floor(g.x * 0.127 + g.y * 0.071)) % 4;
    return g.visualPhase;
  }
  function drawCrystal(target, g, time, x = g.x, y = g.y, r = 7.2) {
    if (!api.ready) return false;
    const atlas = g.boss ? bossAtlas(time) : atlasFor(tierOf(g), time),
      phase = visualPhase(g),
      size = (240 * r) / 82.5;
    target.save();
    if (g.boss) {
      target.globalAlpha *= 1;
      target.translate(x, y);
      target.scale(0.88, 1.08);
      target.rotate(Math.PI / 4);
      x = y = 0;
    }
    target.imageSmoothingEnabled = true;
    target.imageSmoothingQuality = 'high';
    target.drawImage(
      atlas,
      ((g.boss ? 3 : g.variant || 0) % 4) * 240,
      phase * 240,
      240,
      240,
      x - size / 2,
      y - size / 2,
      size,
      size,
    );
    target.restore();
    return true;
  }

  const sphereCache = {};
  // Ray-project a unit sphere. Every texel has its own 3D surface normal,
  // Fresnel rim and specular reflections; cache at 160px for Retina display.
  function sphereImage(kind) {
    if (sphereCache[kind]) return sphereCache[kind];
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const cx = c.getContext('2d'),
      im = cx.createImageData(160, 160),
      dark = kind === 'bomb';
    for (let y = 0; y < 160; y++)
      for (let x = 0; x < 160; x++) {
        const nx = (x - 79.5) / 76,
          ny = (79.5 - y) / 76,
          d = nx * nx + ny * ny;
        if (d > 1.015) continue;
        const nz = Math.sqrt(Math.max(0, 1 - d)),
          diff = Math.max(0, -nx * 0.43 + ny * 0.52 + nz * 0.74),
          spec = Math.pow(Math.max(0, -nx * 0.24 + ny * 0.3 + nz * 0.923), 65),
          rim = Math.pow(1 - nz, 3),
          strip =
            Math.pow(Math.max(0, 1 - Math.abs(nx * 0.62 + ny - 0.45) * 5), 12) *
            Math.max(0, nz) *
            0.24;
        const base = dark ? [0.022, 0.028, 0.042] : [0.95, 0.72, 0.45],
          i = (y * 160 + x) * 4;
        for (let k = 0; k < 3; k++) {
          const v =
            base[k] * (0.2 + diff * 0.8) +
            (dark ? 0.55 : 1.1) * spec +
            strip +
            (dark ? [0.18, 0.25, 0.34][k] : [0.36, 0.65, 0.85][k]) * rim;
          im.data[i + k] = Math.round(Math.min(1, v) * 255);
        }
        im.data[i + 3] = Math.round(Math.min(1, Math.max(0, (1.015 - d) * 75)) * 255);
      }
    cx.putImageData(im, 0, 0);
    sphereCache[kind] = c;
    return c;
  }
  function drawSphere(target, x, y, r, kind = 'ball', time = 0) {
    if (!api.ready) return false;
    target.save();
    const halo = target.createRadialGradient(x, y, r * 0.7, x, y, r * 1.7);
    halo.addColorStop(0, kind === 'bomb' ? '#000000c0' : '#ffc6a840');
    halo.addColorStop(1, '#00000000');
    target.fillStyle = halo;
    target.beginPath();
    target.arc(x, y, r * 1.7, 0, Math.PI * 2);
    target.fill();
    target.drawImage(sphereImage(kind), x - r * 1.053, y - r * 1.053, r * 2.106, r * 2.106);
    if (kind === 'bomb') {
      target.strokeStyle = '#c6a46d';
      target.lineWidth = 1.25;
      target.lineCap = 'round';
      target.beginPath();
      target.moveTo(x + r * 0.2, y - r * 0.85);
      target.quadraticCurveTo(x + r * 0.15, y - r * 1.5, x + r * 0.65, y - r * 1.27);
      target.stroke();
      const sx = x + r * 0.65,
        sy = y - r * 1.27;
      target.shadowColor = '#ff9f22';
      target.shadowBlur = 4;
      target.fillStyle = '#ffe2a0';
      target.beginPath();
      target.arc(sx, sy, 0.8 + Math.sin(time * 0.018) * 0.3, 0, 7);
      target.fill();
    }
    target.restore();
    return true;
  }
  const softwareCanvas = document.createElement('canvas'),
    softwareCanvasCtx = softwareCanvas.getContext('2d');
  function rotated(v, ax, ay, az) {
    const cx = Math.cos(ax),
      sx = Math.sin(ax),
      cy = Math.cos(ay),
      sy = Math.sin(ay),
      cz = Math.cos(az),
      sz = Math.sin(az);
    const x = v[0],
      y = v[1] * cx - v[2] * sx,
      z = v[1] * sx + v[2] * cx;
    const xx = x * cy + z * sy,
      zz = -x * sy + z * cy;
    return [xx * cz - y * sz, xx * sz + y * cz, zz];
  }
  function shadeNormal(normal, time, position) {
    const norm = (v) => {
        const m = Math.hypot(...v) || 1;
        return v.map((x) => x / m);
      },
      dot = (x, y) => x.reduce((sum, n, i) => sum + n * y[i], 0),
      smooth = (a, b, v) => {
        const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
        return t * t * (3 - 2 * t);
      };
    const n = normal[2] < 0 ? normal.map((x) => -x) : normal,
      facing = Math.abs(n[2]),
      fresnel = 0.065 + 0.85 * Math.pow(1 - facing, 3);
    const env = (ray) => {
      const sky = smooth(-0.65, 0.8, ray[1]),
        box = Math.pow(Math.max(0, dot(ray, norm([-0.6, 0.8, 1]))), 18),
        strip = Math.pow(Math.max(0, 1 - Math.abs(ray[0] * 0.48 + ray[1] + 0.2) * 3.8), 10),
        edge = Math.pow(Math.max(0, dot(ray, norm([0.8, -0.35, 0.7]))), 65);
      return [0.025, 0.035, 0.055].map(
        (low, k) =>
          low +
          ([0.72, 0.8, 0.88][k] - low) * sky +
          [1.1, 1.15, 1.2][k] * box +
          [0.65, 0.78, 0.92][k] * strip * 0.8 +
          [0.8, 0.9, 1][k] * edge * 0.55,
      );
    };
    const reflected = env([2 * n[2] * n[0], 2 * n[2] * n[1], 2 * n[2] * n[2] - 1]),
      eta = 1 / 1.52,
      k = 1 - eta * eta * (1 - facing * facing),
      co = eta * facing - Math.sqrt(Math.max(0, k)),
      refracted = env([co * n[0], co * n[1], -eta + co * n[2]]);
    const key = norm([-0.55, 0.65, 0.9]),
      half = norm([key[0], key[1], key[2] + 1]),
      spec = Math.pow(Math.max(0, dot(n, half)), 48),
      glint = Math.pow(Math.max(0, dot(n, norm([Math.sin(time * 0.22) * 0.7, 0.3, 1]))), 75),
      mix = 0.55 + fresnel * 0.35;
    const fire = Math.pow(
      Math.max(0, Math.sin(Math.atan2(n[1], n[0]) * 3 + n[2] * 7 + time * 0.15)),
      8,
    );
    const caustic = Math.pow(
      Math.max(0, 1 - Math.abs(position[0] * 0.8 - position[1] * 0.55 + position[2] * 0.4) * 2.8),
      13,
    );
    const rgb = reflected.map((r, i) =>
      Math.round(
        Math.pow(
          Math.max(
            0,
            Math.min(
              1,
              refracted[i] * 0.22 * (1 - mix) +
                r * mix * 1.35 +
                [0.025, 0.04, 0.065][i] +
                spec * 2.3 +
                glint * 1.35 +
                fire * 1.05 +
                [0.4, 0.55, 0.7][i] * caustic * 0.1,
            ),
          ),
          0.82,
        ) * 255,
      ),
    );
    const alpha = Math.max(
      0.12,
      Math.min(0.9, 0.3 + fresnel * 0.44 + spec * 0.65 + glint * 0.42 + fire * 0.35),
    );
    return 'rgba(' + rgb.join(',') + ',' + (alpha * (normal[2] < 0 ? 0.45 : 1)).toFixed(3) + ')';
  }
  function softwareTiles(time) {
    const frame = Math.floor(time / (1000 / 15));
    if (frame === softwareFrame) return;
    softwareFrame = frame;
    softwareCtx.clearRect(0, 0, 960, 960);
    fireCtx.clearRect(0, 0, 960, 960);
    const seconds = time * 0.001;
    for (let variant = 0; variant < 4; variant++)
      for (let phase = 0; phase < 4; phase++) {
        const seed = phase * 1.7,
          ax = 0.45 + Math.sin(seconds * 0.38 + seed) * 0.22,
          ay = -0.2 + Math.cos(seconds * 0.31 + seed * 1.7) * 0.28,
          az = Math.sin(seed * 2.7) * 0.26 + Math.sin(seconds * 0.18 + seed) * 0.08,
          model = softwareModels[variant],
          triangles = [];
        for (let i = 0; i < model.positions.length; i += 9) {
          const points = [0, 3, 6].map((offset) =>
              rotated(
                [
                  model.positions[i + offset],
                  model.positions[i + offset + 1],
                  model.positions[i + offset + 2],
                ],
                ax,
                ay,
                az,
              ),
            ),
            normal = rotated(
              [model.normals[i], model.normals[i + 1], model.normals[i + 2]],
              ax,
              ay,
              az,
            );
          triangles.push({
            points,
            z: points.reduce((sum, p) => sum + p[2], 0) / 3,
            color: shadeNormal(normal, seconds, points[0]),
          });
        }
        triangles.sort((a, b) => a.z - b.z);
        const ox = variant * 240 + 120,
          oy = phase * 240 + 120;
        for (const tri of triangles) {
          softwareCtx.fillStyle = tri.color;
          softwareCtx.beginPath();
          for (let i = 0; i < 3; i++) {
            const p = tri.points[i],
              x = ox + (p[0] * 82.5) / (1 - p[2] * 0.32),
              y = oy - (p[1] * 82.5) / (1 - p[2] * 0.32);
            if (i === 0) softwareCtx.moveTo(x, y);
            else softwareCtx.lineTo(x, y);
          }
          softwareCtx.closePath();
          softwareCtx.fill();
          const values = tri.color.match(/[\d.]+/g).map(Number);
          const brightness = (values[0] + values[1] + values[2]) / 765;
          if (brightness > 0.68) {
            fireCtx.fillStyle =
              'rgba(237,248,255,' + Math.min(0.9, (brightness - 0.68) * 2.8).toFixed(3) + ')';
            fireCtx.beginPath();
            tri.points.forEach((p, i) => {
              const x = ox + (p[0] * 82.5) / (1 - p[2] * 0.32),
                y = oy - (p[1] * 82.5) / (1 - p[2] * 0.32);
              i ? fireCtx.lineTo(x, y) : fireCtx.moveTo(x, y);
            });
            fireCtx.closePath();
            fireCtx.fill();
          }
        }
        softwareCtx.lineWidth = 1.35;
        softwareCtx.lineJoin = 'round';
        for (const edge of model.facetEdges) {
          const n = rotated(edge.normal, ax, ay, az);
          if (n[2] < 0) continue;
          const a = rotated(edge.a, ax, ay, az),
            b = rotated(edge.b, ax, ay, az),
            rim = Math.pow(1 - Math.abs(n[2]), 2);
          softwareCtx.strokeStyle = 'rgba(205,236,255,' + (0.38 + rim * 0.38).toFixed(3) + ')';
          softwareCtx.beginPath();
          softwareCtx.moveTo(
            ox + (a[0] * 82.5) / (1 - a[2] * 0.32),
            oy - (a[1] * 82.5) / (1 - a[2] * 0.32),
          );
          softwareCtx.lineTo(
            ox + (b[0] * 82.5) / (1 - b[2] * 0.32),
            oy - (b[1] * 82.5) / (1 - b[2] * 0.32),
          );
          softwareCtx.stroke();
        }
      }
  }
  function renderSoftware(gems, time, width, height, pixelWidth, pixelHeight, ceiling) {
    if (softwareCanvas.width !== pixelWidth || softwareCanvas.height !== pixelHeight) {
      softwareCanvas.width = pixelWidth;
      softwareCanvas.height = pixelHeight;
    }
    const target = softwareCanvasCtx;
    target.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    target.clearRect(0, 0, width, height);
    target.imageSmoothingEnabled = true;
    target.imageSmoothingQuality = 'high';
    softwareTiles(time);
    const size = (240 * 8.2) / 82.5;
    for (const gem of gems) {
      if (gem.dead || gem.boss || gem.super || gem.bomb) continue;
      let y = gem.y,
        alpha = 1;
      if (gem.emerge > 0) {
        const u = 1 - gem.emerge / 18;
        y = ceiling + 10 + (gem.y - ceiling - 10) * (1 - Math.pow(1 - u, 3));
        alpha = Math.min(1, u * 4);
      }
      target.globalAlpha = alpha;
      const phase = visualPhase(gem);
      target.drawImage(
        atlasFor(tierOf(gem), time),
        ((gem.variant || 0) % 4) * 240,
        phase * 240,
        240,
        240,
        gem.x - size / 2,
        y - size / 2,
        size,
        size,
      );
    }
    target.globalAlpha = 1;
    return softwareCanvas;
  }

  function render(gems, time, width, height, pixelWidth, pixelHeight, ceiling) {
    if (!api.ready) return null;
    if (software) {
      try {
        return renderSoftware(gems, time, width, height, pixelWidth, pixelHeight, ceiling);
      } catch (error) {
        healthy = false;
        lastError = error.message;
        return null;
      }
    }
    try {
      pixelWidth = Math.round(pixelWidth * 1.35);
      pixelHeight = Math.round(pixelHeight * 1.35);
      if (surface.width !== pixelWidth || surface.height !== pixelHeight) {
        surface.width = pixelWidth;
        surface.height = pixelHeight;
      }
      gl.viewport(0, 0, surface.width, surface.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform2f(program.board, width, height);
      gl.uniform1f(program.time, time * 0.001);
      for (let tier = 0; tier < palette.length; tier++) {
        gl.uniform1f(program.tier, tier);
        gl.uniform3f(program.tint, ...(tier === 1 ? [1, 1, 1] : rgbOf(palette[tier])));
        gl.uniform1f(program.strength, tier === 0 ? 1.65 : tier === 1 ? 1.8 : 1.85);
        const counts = [0, 0, 0, 0];
        for (const gem of gems) {
          if (gem.dead || gem.boss || gem.super || gem.bomb) continue;
          if (tierOf(gem) !== tier) continue;
          const variant = (gem.variant || 0) % 4,
            mesh = meshes[variant],
            index = counts[variant]++;
          if ((index + 1) * 4 > mesh.data.length) {
            const larger = new Float32Array(mesh.data.length * 2);
            larger.set(mesh.data);
            mesh.data = larger;
          }
          let y = gem.y,
            alpha = 1;
          if (gem.emerge > 0) {
            const u = 1 - gem.emerge / 18,
              eased = 1 - Math.pow(1 - u, 3);
            y = ceiling + 10 + (gem.y - ceiling - 10) * eased;
            alpha = Math.min(1, u * 4);
          }
          mesh.data.set([gem.x, y, gem.x * 0.127 + gem.y * 0.071, alpha], index * 4);
        }
        for (let i = 0; i < 4; i++) {
          const mesh = meshes[i],
            count = counts[i];
          if (!count) continue;
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.position);
          gl.enableVertexAttribArray(program.position);
          gl.vertexAttribPointer(program.position, 3, gl.FLOAT, false, 0, 0);
          instancing.vertexAttribDivisorANGLE(program.position, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normal);
          gl.enableVertexAttribArray(program.normal);
          gl.vertexAttribPointer(program.normal, 3, gl.FLOAT, false, 0, 0);
          instancing.vertexAttribDivisorANGLE(program.normal, 0);
          for (const [buffer, attribute] of [
            [mesh.baryBuffer, program.bary],
            [mesh.edgeBuffer, program.edges],
          ]) {
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.enableVertexAttribArray(attribute);
            gl.vertexAttribPointer(attribute, 3, gl.FLOAT, false, 0, 0);
            instancing.vertexAttribDivisorANGLE(attribute, 0);
          }
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.instances);
          gl.bufferData(gl.ARRAY_BUFFER, mesh.data.subarray(0, count * 4), gl.DYNAMIC_DRAW);
          gl.enableVertexAttribArray(program.instance);
          gl.vertexAttribPointer(program.instance, 4, gl.FLOAT, false, 0, 0);
          instancing.vertexAttribDivisorANGLE(program.instance, 1);
          gl.cullFace(gl.FRONT);
          instancing.drawArraysInstancedANGLE(gl.TRIANGLES, 0, mesh.count, count);
          gl.cullFace(gl.BACK);
          instancing.drawArraysInstancedANGLE(gl.TRIANGLES, 0, mesh.count, count);
        }
      }
      return surface;
    } catch (error) {
      healthy = false;
      lastError = error.message;
      return null;
    }
  }
  const api = {
    drawCrystal,
    drawSphere,
    diagnostics: () => ({
      available,
      enabled,
      healthy,
      renderer: software ? 'software-3d' : 'webgl',
      lastError,
    }),
    get available() {
      return available;
    },
    get enabled() {
      return enabled;
    },
    get ready() {
      return available && healthy && enabled;
    },
    setEnabled(value) {
      enabled = !!value;
      try {
        localStorage.setItem('coreball-gray-3d', enabled ? 'on' : 'off');
      } catch {}
      return api.ready;
    },
    render,
  };
  window.COREBALL_GREY3D = api;
  surface.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    healthy = false;
  });
  surface.addEventListener('webglcontextrestored', () => {
    try {
      setup();
    } catch {
      healthy = false;
    }
  });
  try {
    setup();
  } catch (error) {
    lastError = error.message;
    software = true;
    available = true;
    healthy = true;
  }
})();
