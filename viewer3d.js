/* Kabir Keswani portfolio 3D: character turntable (orbit/zoom/pan, models in their modelled pose) and a walk/fly tour of Blackbell Wood.
   three r147 UMD from jsdelivr; models are the artifact's own files in models/ and env/. */
{
  const V = '0.147.0', CDN = `https://cdn.jsdelivr.net/npm/three@${V}`;
  const LIBS = [`${CDN}/build/three.min.js`, `${CDN}/examples/js/loaders/GLTFLoader.js`,
    `${CDN}/examples/js/controls/OrbitControls.js`, `${CDN}/examples/js/environments/RoomEnvironment.js`];
  let libP = null;
  const loadLibs = () => libP || (libP = LIBS.reduce((p, src) => p.then(() => new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('Could not load ' + src)); document.head.appendChild(s);
  })), Promise.resolve()));
  const BLOB = { boss: '556fa8499430baf685dd1a4872fb60d1', runner: 'c5613098af0afc9ca3213d30b7512d48', assassin: 'adb5cc0f3d1ea4b1a22c31e202a33d2a',
    officer: 'd9f882cba12e69e3225d2f62127118a9', bellwarden: '9f60e5de8b6ecbd7dc7e8ed049d47bbc', tollkeeper: '44be84babd46b56acf75ca373646c82f',
    hound: '2fc433ec5e3a7b9f2e07353c6e7ca318', stag: '2fb32badfa71c8f8aa22884799a05728', wight: '26fb6b82b0e49061d6fa7cd63429d0c7',
    wood: 'ee3e5128aa849c3d46cf24104a050ebd', wood_ground: '48f5fcfc18e78bf55faed8a09f25fbba', wood_trees: 'd4ce6c529f3a85e2d43da6f0b37d3f72',
    wood_firs: '28293bc500b15a0dec40d72996e6ce89', wood_floor: 'ed86f808cbb8e39e4672e919909e96bc' };
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const src = (n, dir) => `${dir}/${n}.glb`;
  // Models use EXT_meshopt_compression (lossless geometry packing); the decoder is the page's own file.
  let decP = null;
  const decoder = () => decP || (decP = import(new URL('meshopt_decoder.mjs', document.baseURI).href).then(async (m) => { await m.MeshoptDecoder.ready; return m.MeshoptDecoder; }));
  // Textures are KTX2 (Basis Universal), which stay compressed in GPU memory instead of unpacking to raw RGBA.
  // The loader and its transcoder are the page's own files in vendor/three; one shared instance (it owns a worker pool).
  let ktxP = null;
  const ktx2 = (renderer) => ktxP || (ktxP = import(new URL('vendor/three/loaders/KTX2Loader.js', document.baseURI).href).then(({ KTX2Loader }) =>
    new KTX2Loader().setTranscoderPath(new URL('vendor/three/libs/basis/', document.baseURI).href).detectSupport(renderer)));
  async function loader(renderer) { const l = new THREE.GLTFLoader(); l.setMeshoptDecoder(await decoder()); l.setKTX2Loader(await ktx2(renderer)); return l; }
  function sharpen(root, renderer) {
    const an = renderer.capabilities.getMaxAnisotropy();
    root.traverse((o) => { if (!o.isMesh) return; [].concat(o.material).forEach((m) => { ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach((k) => { if (m[k]) { m[k].anisotropy = an; m[k].needsUpdate = true; } }); }); });
  }
  const mb = (b) => (b / 1048576).toFixed(1) + ' MB';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function makeRenderer(canvas) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.5), 2)); // supersample on 1x screens for clean edges
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    return r;
  }
  function fit(renderer, camera, box) {
    const w = box.clientWidth, h = box.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  /* ---------- Character studio ---------- */
  const studio = document.getElementById('studio');
  if (studio) {
    const stage = studio.querySelector('.stage'), canvas = stage.querySelector('canvas');
    const status = studio.querySelector('.status'), bar = studio.querySelector('.bar i');
    const picks = [...studio.querySelectorAll('[data-model]')];
    const btnTurn = studio.querySelector('#s-turn'), btnReset = studio.querySelector('#s-reset');
    let S = null, want = picks[0].dataset.model, token = 0;

    async function init() {
      status.textContent = 'Loading the 3D viewer…';
      await loadLibs();
      const renderer = makeRenderer(canvas);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x050505);
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
      // Studio lights ride with the camera (like the engine renders): warm key with soft self-shadows, cool rim, faint fill.
      const key = new THREE.DirectionalLight(0xfff4e8, 3.4); key.castShadow = true;
      key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.015; key.shadow.radius = 3;
      const rim = new THREE.DirectionalLight(0xe6ecff, 2.6);
      const fill = new THREE.DirectionalLight(0xffffff, 0.35);
      [key, rim, fill].forEach((l) => { scene.add(l); scene.add(l.target); });
      scene.add(new THREE.HemisphereLight(0xffffff, 0x0a0a0a, 0.12));
      const rig = [[key, 0.55, 0.75, 0.6], [rim, -0.8, 0.6, -1], [fill, -0.7, 0.1, 0.7]];
      const right = new THREE.Vector3(), up = new THREE.Vector3(), back = new THREE.Vector3();
      const placeLights = () => {
        const t = controls.target, d = camera.position.distanceTo(t);
        camera.matrixWorld.extractBasis(right, up, back);
        for (const [l, x, y, z] of rig) { l.position.copy(t).addScaledVector(right, x * d).addScaledVector(up, y * d).addScaledVector(back, z * d); l.target.position.copy(t); }
        const sc = key.shadow.camera, r = S && S.radius || 2; sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = 0.01; sc.far = d * 4; sc.updateProjectionMatrix();
      };
      const controls = new THREE.OrbitControls(camera, canvas);
      controls.enableDamping = true; controls.dampingFactor = 0.08;
      controls.autoRotateSpeed = 1.2; controls.autoRotate = !reduced;
      const clock = new THREE.Clock();
      S = { renderer, scene, camera, controls, clock, mixer: null, root: null, playing: true, home: null, cache: {} };
      new ResizeObserver(() => fit(renderer, camera, stage)).observe(stage);
      fit(renderer, camera, stage);
      controls.addEventListener('start', () => { controls.autoRotate = false; btnTurn.setAttribute('aria-pressed', 'false'); });
      renderer.setAnimationLoop(() => {
        const dt = Math.min(clock.getDelta(), 0.05);
        if (S.mixer && S.playing) S.mixer.update(dt);
        controls.update(); placeLights(); renderer.render(scene, camera);
      });
      show(want);
    }

    function frame(root) {
      root.updateMatrixWorld(true);
      // Skinned parts report bind-pose bounds in the wrong space, so frame on bone positions plus rigid meshes.
      const box = new THREE.Box3(), v = new THREE.Vector3();
      root.traverse((o) => {
        if (o.isSkinnedMesh) {
          o.skeleton.update();
          const pos = o.geometry.attributes.position, n = pos.count, step = Math.max(1, Math.floor(n / 4000));
          for (let i = 0; i < n; i += step) box.expandByPoint(o.boneTransform(i, v.fromBufferAttribute(pos, i)).applyMatrix4(o.matrixWorld));
        } else if (o.isMesh) box.union(new THREE.Box3().setFromObject(o));
      });
      if (box.isEmpty()) box.setFromObject(root);
      const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      S.radius = size.length() * 0.55;
      const r = Math.max(size.y, size.x * 0.8, size.z * 0.8);
      const d = (r / 2) / Math.tan(THREE.MathUtils.degToRad(S.camera.fov / 2)) * 1.25;
      const dir = new THREE.Vector3(0.45, 0.08, 1).normalize();
      S.camera.position.copy(c).addScaledVector(dir, d);
      S.camera.near = d / 100; S.camera.far = d * 20; S.camera.updateProjectionMatrix();
      S.controls.target.copy(c); S.controls.minDistance = d * 0.18; S.controls.maxDistance = d * 3;
      S.controls.update();
      S.home = { pos: S.camera.position.clone(), tgt: c.clone() };
    }

    function show(name) {
      want = name;
      picks.forEach((p) => p.setAttribute('aria-pressed', String(p.dataset.model === name)));
      if (!S) return;
      const my = ++token;
      const done = (g) => {
        if (my !== token) return;
        if (S.root) S.scene.remove(S.root);
        S.root = g.scene; S.scene.add(g.scene);
        S.mixer = null;
        // Shown in the pose it was modelled in (the rest pose), as in Blender: no idle animation.
        frame(g.scene);
        status.textContent = ''; bar.style.width = '0';
        stage.classList.remove('busy');
      };
      if (S.cache[name]) return done(S.cache[name]);
      stage.classList.add('busy');
      status.textContent = 'Loading ' + picks.find((p) => p.dataset.model === name).querySelector('b').textContent + '…';
      loader(S.renderer).then((L) => L.load(src(name, 'models'), (g) => {
        g.scene.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; [].concat(o.material).forEach((m) => { m.envMapIntensity = 0.45; }); } });
        sharpen(g.scene, S.renderer);
        S.cache[name] = g; done(g);
      }, (e) => {
        if (my !== token) return;
        if (e.total) { bar.style.width = (100 * e.loaded / e.total).toFixed(0) + '%'; status.textContent = `Loading model: ${mb(e.loaded)} of ${mb(e.total)}`; }
        else status.textContent = `Loading model: ${mb(e.loaded)}`;
      }, (err) => { if (my === token) { status.textContent = 'This model could not load. Try another one.'; stage.classList.remove('busy'); } }))
        .catch(() => { if (my === token) { status.textContent = 'The 3D decoder could not load.'; stage.classList.remove('busy'); } });
    }

    picks.forEach((p) => p.addEventListener('click', () => show(p.dataset.model)));
    btnTurn.addEventListener('click', () => { if (!S) return; S.controls.autoRotate = !S.controls.autoRotate; btnTurn.setAttribute('aria-pressed', String(S.controls.autoRotate)); });
    btnReset.addEventListener('click', () => { if (!S || !S.home) return; S.camera.position.copy(S.home.pos); S.controls.target.copy(S.home.tgt); S.controls.update(); });
    document.querySelectorAll('[data-open]').forEach((f) => f.addEventListener('click', () => { show(f.dataset.open); studio.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); }));

    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); init().catch((e) => { status.textContent = e.message; }); } }, { rootMargin: '300px' });
    io.observe(studio);
  }

  /* ---------- Walk Blackbell Wood ---------- */
  // Built from the level's own layout: terrain and buildings (wood), ground layers (wood_ground), and instanced firs,
  // saplings, ferns, grass, rocks and deadwood with distance LODs (wood_trees, wood_firs, wood_floor).
  const tour = document.getElementById('tour');
  if (tour) fetch(src('wood', 'env'), { method: 'HEAD' }).then((r) => { if (r.ok) tour.hidden = false; }).catch(() => {});
  if (tour) {
    const stage = tour.querySelector('.stage'), canvas = stage.querySelector('canvas');
    const gate = tour.querySelector('.gate'), status = tour.querySelector('.status'), bar = tour.querySelector('.bar i');
    const modeBtn = tour.querySelector('#t-mode'), touch = tour.querySelector('.pad');
    let T = null;
    // LOD switch distances (m) per kind, from the camera to the edge of each instance; the last value is the draw distance.
    const RANGES = [[/^SM_Fir(A|B|Dead)$/, [16, 65, 170]], [/^SM_FirSap/, [22, 110]], [/^SM_FirSeed/, [18, 70]], [/^SM_Grass/, [30]], [/^SM_Fern/, [60]],
      [/^SM_DryBranch/, [45]], [/^SM_BW_Reeds/, [90]], [/./, [40, 170]]];

    function skyDome() {
      const m = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: new THREE.Color(0x4d6b8c) }, mid: { value: new THREE.Color(0xa9b7bd) }, low: { value: new THREE.Color(0x6f7a72) }, sun: { value: new THREE.Vector3() } },
        vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
        fragmentShader: 'uniform vec3 top, mid, low, sun; varying vec3 d; void main(){ float h = d.y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, low, min(1.0, -h * 4.0));' +
          ' float s = max(dot(d, normalize(sun)), 0.0); c += vec3(1.0, 0.82, 0.6) * (pow(s, 600.0) * 4.0 + pow(s, 12.0) * 0.25); gl_FragColor = vec4(c, 1.0); }',
      });
      const s = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), m); s.scale.setScalar(1500); s.frustumCulled = false; s.renderOrder = -1;
      return s;
    }

    // Terrain: the UE ground material, ported. Three scanned layers (needles, leaves, mud) blended by the level's baked mask.
    function groundMaterial(g) {
      const mat = (n) => { let m = null; g.scene.traverse((o) => { if (o.isMesh && o.material.name === n) m = o.material; }); return m; };
      const A = mat('GL_A'), B = mat('GL_B'), C = mat('GL_C'), M = mat('GL_M');
      const mask = M.map; mask.encoding = THREE.LinearEncoding; mask.wrapS = mask.wrapT = THREE.ClampToEdgeWrapping; mask.needsUpdate = true;
      [A, B, C].forEach((m) => [m.map, m.normalMap, m.roughnessMap].forEach((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.needsUpdate = true; }));
      const out = new THREE.MeshStandardMaterial({ map: A.map, normalMap: A.normalMap, roughnessMap: A.roughnessMap, metalness: 0, roughness: 1, name: 'BlackbellGround' });
      out.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { tCA: { value: A.map }, tCB: { value: B.map }, tCC: { value: C.map }, tNA: { value: A.normalMap }, tNB: { value: B.normalMap }, tNC: { value: C.normalMap },
          tOA: { value: A.roughnessMap }, tOB: { value: B.roughnessMap }, tOC: { value: C.roughnessMap }, tMk: { value: mask } });
        sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vWN = normalize(mat3(modelMatrix) * objectNormal);')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = 'varying vec3 vWP; varying vec3 vWN; uniform sampler2D tCA, tCB, tCC, tNA, tNB, tNC, tOA, tOB, tOC, tMk;\n' + sh.fragmentShader
          .replace('#include <map_fragment>', `
            vec2 uA = vWP.xz / 3.15, uB = vWP.xz / 1.5, uC = vWP.xz / 2.35;
            vec4 Mk = texture2D(tMk, vec2((vWP.x + 108.0) / 240.0, 1.0 + (vWP.z - 48.0) / 576.0));
            vec4 oa = texture2D(tOA, uA), ob = texture2D(tOB, uB), oc = texture2D(tOC, uC);
            float ab = clamp((Mk.b - 0.52) * 5.0 + (ob.r - 0.5) * 1.2, 0.0, 1.0);
            float pm = clamp(Mk.r * 2.2 - 0.6 + (0.5 - oa.r) * 0.8, 0.0, 1.0) * clamp(Mk.r * 4.0, 0.0, 1.0);
            vec3 gc = mix(mix(texture2D(tCA, uA).rgb, texture2D(tCB, uB).rgb, ab), texture2D(tCC, uC).rgb, pm);
            float wet = clamp(Mk.g + pm * 0.45, 0.0, 1.0);
            float lu = dot(gc, vec3(0.3, 0.59, 0.11));
            gc = mix(gc, vec3(lu), 0.4) * vec3(0.92, 0.95, 0.9);
            float ms = clamp((Mk.b - 0.4) * 3.5 + (lu - 0.12) * 2.0, 0.0, 1.0) * (1.0 - clamp(Mk.r * 2.0, 0.0, 1.0));
            gc = mix(gc, lu * vec3(0.95, 1.25, 0.42), ms * 0.75);
            vec4 orm = mix(mix(oa, ob, ab), oc, pm);
            diffuseColor.rgb *= gc * mix(1.0, 0.5, wet) * mix(1.0, orm.r, 0.6) * 0.95;
            float gR = mix(max(orm.g, 0.55), max(orm.g * 0.6, 0.36), wet);
            vec3 gN = mix(mix(texture2D(tNA, uA).xyz, texture2D(tNB, uB).xyz, ab), texture2D(tNC, uC).xyz, pm) * 2.0 - 1.0; gN.xy *= 1.5;`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
          .replace('#include <normal_fragment_maps>', `
            vec3 Nw = normalize(vWN), Tw = normalize(vec3(1.0, 0.0, 0.0) - Nw * Nw.x), Bw = cross(Tw, Nw);
            normal = normalize((viewMatrix * vec4(normalize(Tw * gN.x + Bw * gN.y + Nw * gN.z), 0.0)).xyz);`);
      };
      return out;
    }

    // Instanced library: every 'I|mesh|chunk' node carries the chunk's instance transforms; 'L|mesh|lod' holds each LOD.
    function instancing(g, scene, chunks, renderer) {
      const lods = {}, an = renderer.capabilities.getMaxAnisotropy();
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => {
        const p = o.name.split('|'); if (p[0] !== 'L') return;
        const parts = []; o.traverse((m) => { if (m.isMesh) parts.push(m); });
        (lods[p[1]] = lods[p[1]] || [])[+p[2]] = parts.map((m) => {
          const mt = m.material;
          if (mt.alphaTest > 0) { mt.alphaToCoverage = true; }
          ['map', 'normalMap'].forEach((k) => { if (mt[k]) mt[k].anisotropy = an; });
          mt.envMapIntensity = 0.6;
          m.geometry.computeBoundingSphere();
          return { geo: m.geometry, mat: mt, r: m.geometry.boundingSphere.radius + m.geometry.boundingSphere.center.length() };
        });
      });
      const inst = [];
      g.scene.traverse((o) => { if (o.name.startsWith('I|')) inst.push(o); });
      // Gather every instance of a mesh (all chunks) so each tree, fern and rock picks its own LOD.
      const byName = {};
      for (const o of inst) {
        const name = o.name.split('|')[1];
        let src = null; o.traverse((m) => { if (!src && m.isInstancedMesh) src = m; });
        if (src && lods[name]) (byName[name] = byName[name] || []).push(src);
        o.parent && o.parent.remove(o);
      }
      for (const [name, srcs] of Object.entries(byName)) {
        const N = srcs.reduce((s, m) => s + m.count, 0), mats = new Float32Array(N * 16), pos = new Float32Array(N * 3), rad = new Float32Array(N);
        const r0 = Math.max(...lods[name][0].map((p) => p.r));
        let k = 0;
        for (const s of srcs) for (let i = 0; i < s.count; i++, k++) {
          const e = s.instanceMatrix.array, o = i * 16; mats.set(e.subarray(o, o + 16), k * 16);
          pos[k * 3] = e[o + 12]; pos[k * 3 + 1] = e[o + 13]; pos[k * 3 + 2] = e[o + 14];
          rad[k] = r0 * Math.hypot(e[o], e[o + 1], e[o + 2]);
        }
        const levels = lods[name].map((parts, li) => {
          const attr = new THREE.InstancedBufferAttribute(new Float32Array(N * 16), 16); attr.setUsage(THREE.DynamicDrawUsage);
          const make = (pt, shadowOnly) => {
            const im = new THREE.InstancedMesh(pt.geo, pt.mat, N);
            im.instanceMatrix = attr; im.count = 0; im.frustumCulled = false; im.matrixAutoUpdate = false;
            if (shadowOnly) { im.castShadow = true; im.layers.set(1); } else { im.castShadow = false; im.receiveShadow = true; }
            scene.add(im); return im;
          };
          const meshes = parts.map((pt) => make(pt, false));
          // Sun shadows come from the lightest LOD (layer 1 is seen only by the shadow camera), so near trees all cast them cheaply.
          const all = lods[name], casts = !/^SM_(Grass|Fern|DryBranch|BW_Reeds)/.test(name) && li < Math.max(1, all.length - 1);
          if (casts) all[all.length - 1].forEach((pt) => meshes.push(make(pt, true)));
          return { attr, meshes };
        });
        chunks.push({ name, N, mats, pos, rad, levels, range: RANGES.find(([re]) => re.test(name))[1], counts: new Int32Array(levels.length) });
      }
    }
    // Per instance: nearest-LOD within range and inside the view (a little margin so shadows from just off-screen still fall in).
    let sph = null;
    function updateLods(kinds, cam, frustum, quality) {
      const cx = cam.x, cy = cam.y, cz = cam.z; sph = sph || new THREE.Sphere();
      for (const c of kinds) {
        const { pos, rad, mats, levels, range, counts } = c, nl = range.length, far = range[nl - 1] * quality;
        counts.fill(0);
        for (let i = 0; i < c.N; i++) {
          const dx = pos[i * 3] - cx, dy = pos[i * 3 + 1] - cy, dz = pos[i * 3 + 2] - cz;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - Math.min(rad[i], 3);
          if (d > far) continue;
          if (d > 4) { sph.center.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); sph.radius = rad[i] * 1.3 + 2; if (!frustum.intersectsSphere(sph)) continue; }
          let lv = 0; while (lv < nl - 1 && d > range[lv] * quality) lv++;
          levels[lv].attr.array.set(mats.subarray(i * 16, i * 16 + 16), counts[lv]++ * 16);
        }
        levels.forEach((l, li) => { const n = counts[li]; l.meshes.forEach((m) => { m.count = n; }); if (n) { l.attr.updateRange.count = n * 16; l.attr.needsUpdate = true; } });
      }
    }

    async function start() {
      gate.querySelector('button').disabled = true;
      status.textContent = 'Loading the 3D viewer…';
      await loadLibs();
      const renderer = makeRenderer(canvas);
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      renderer.toneMappingExposure = 1.0;
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      const scene = new THREE.Scene();
      const fogCol = new THREE.Color(0x9aa8ab);
      scene.fog = new THREE.FogExp2(fogCol, 0.015);
      const sky = skyDome(); scene.add(sky);
      const sunDir = new THREE.Vector3(-0.55, 0.52, 0.65).normalize(); sky.material.uniforms.sun.value.copy(sunDir);
      // Image-based light from the sky itself, so metals, water and wet ground pick up the right tint.
      const pm = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(); envScene.add(skyDome()); envScene.children[0].material.uniforms.sun.value.copy(sunDir);
      scene.environment = pm.fromScene(envScene, 0.02).texture;
      scene.add(new THREE.HemisphereLight(0xbfd0e0, 0x3b3226, 0.55));
      const sun = new THREE.DirectionalLight(0xffdcb0, 2.4); sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
      const sc = sun.shadow.camera; sc.left = sc.bottom = -45; sc.right = sc.top = 45; sc.near = 1; sc.far = 260; sc.updateProjectionMatrix();
      sun.shadow.camera.layers.enable(1); scene.add(sun); scene.add(sun.target);
      const lamps = Array.from({ length: 6 }, () => { const l = new THREE.PointLight(0xff9a4a, 0, 16, 2); scene.add(l); return l; });
      const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1600);
      new ResizeObserver(() => fit(renderer, camera, stage)).observe(stage);
      fit(renderer, camera, stage);

      const L = await loader(renderer);
      const files = ['wood', 'wood_ground', 'wood_trees', 'wood_firs', 'wood_floor'], got = {}, tot = {};
      const progress = () => {
        const a = files.reduce((s, f) => s + (got[f] || 0), 0), b = files.reduce((s, f) => s + (tot[f] || 0), 0);
        if (b) { bar.style.width = (100 * a / b).toFixed(0) + '%'; status.textContent = `Loading Blackbell Wood: ${mb(a)} of ${mb(b)}`; }
      };
      const load = (f) => new Promise((ok, bad) => L.load(src(f, 'env'), ok, (e) => { got[f] = e.loaded; if (e.total) tot[f] = e.total; progress(); }, bad));
      const pending = Object.fromEntries(files.map((f) => [f, load(f)]));
      const [core, ground] = await Promise.all([pending.wood, pending.wood_ground]);

      const walk = [], waterY = core.scene.userData.water ?? null;
      const terrainMat = groundMaterial(ground);
      core.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        const mt = o.material;
        if (mt.name === 'M_ForestFloor') { o.material = terrainMat; o.castShadow = false; walk.push(o); return; }
        if (mt.name.startsWith('M_BW_Water')) { mt.transparent = true; mt.depthWrite = false; mt.envMapIntensity = 1.2; o.castShadow = false; o.receiveShadow = false; return; }
        mt.envMapIntensity = 0.6;
        if (/Floor|Boardwalk|Porch|Masonry|RootPlate|Structure|Loft/.test(o.parent && o.parent.name + o.name)) walk.push(o);
      });
      sharpen(core.scene, renderer);
      scene.add(core.scene);
      const lampPos = (core.scene.userData.lamps || []).map(([x, y, z, k]) => [new THREE.Vector3(x, y, z), k]);

      const spawn = core.scene.getObjectByName('KroweSpawn');
      const look = { yaw: 0, pitch: -0.05 };
      if (spawn) { spawn.getWorldPosition(camera.position); camera.position.y += 1.7; look.yaw = new THREE.Euler().setFromQuaternion(spawn.quaternion, 'YXZ').y; }
      const keys = new Set(), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
      const chunks = [];
      T = { renderer, scene, camera, walk: true, look, keys };
      gate.hidden = true; tour.classList.add('live');
      status.textContent = 'Growing the forest…';
      // Foliage streams in behind the walkable world.
      let left = 3;
      for (const f of ['wood_trees', 'wood_firs', 'wood_floor']) pending[f].then((g) => {
        instancing(g, scene, chunks, renderer);
        if (--left === 0) { status.textContent = ''; bar.style.width = '0'; } else progress();
      }).catch(() => { status.textContent = 'Part of the forest could not load.'; });

      const clock = new THREE.Clock(); const frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
      let since = 1, floor = null, lodT = 1, lampT = 1, quality = 1, frames = 0, ftime = 0;
      const cam2 = new THREE.Vector3();
      const tick = () => {
        const dt = Math.min(clock.getDelta(), 0.05);
        camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
        const sp = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 10 : 3.4) * (T.walk ? 1 : 2.5) * dt;
        const f = new THREE.Vector3(-Math.sin(look.yaw), 0, -Math.cos(look.yaw)), r = new THREE.Vector3(-f.z, 0, f.x);
        if (!T.walk) f.set(-Math.sin(look.yaw) * Math.cos(look.pitch), Math.sin(look.pitch), -Math.cos(look.yaw) * Math.cos(look.pitch));
        const m = new THREE.Vector3();
        if (keys.has('KeyW') || keys.has('ArrowUp') || keys.has('fwd')) m.add(f);
        if (keys.has('KeyS') || keys.has('ArrowDown') || keys.has('back')) m.sub(f);
        if (keys.has('KeyD') || keys.has('ArrowRight')) m.add(r);
        if (keys.has('KeyA') || keys.has('ArrowLeft')) m.sub(r);
        if (!T.walk && (keys.has('KeyE') || keys.has('Space'))) m.y += 1;
        if (!T.walk && (keys.has('KeyQ') || keys.has('KeyC'))) m.y -= 1;
        if (m.lengthSq()) camera.position.addScaledVector(m.normalize(), sp);
        if (T.walk) {
          since += dt;
          if (since > 0.06) {
            since = 0; ray.set(cam2.copy(camera.position).setY(camera.position.y + 1.2), down); ray.far = 80;
            const hit = ray.intersectObjects(walk, false)[0]; floor = hit ? hit.point.y : floor;
            if (waterY !== null && floor !== null) floor = Math.max(floor, waterY - 0.35);
          }
          if (floor !== null) camera.position.y += (floor + 1.7 - camera.position.y) * Math.min(1, dt * 10);
        }
        camera.updateMatrixWorld();
        // Sun shadows follow the walker; LODs and culling per chunk; the nearest lanterns get real lights.
        sun.target.position.copy(camera.position); sun.position.copy(camera.position).addScaledVector(sunDir, 120);
        lodT += dt; lampT += dt;
        if (lodT > 0.1) {
          lodT = 0; pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
          updateLods(chunks, camera.position, frustum, quality);
        }
        if (lampT > 0.4 && lampPos.length) {
          lampT = 0;
          const near = lampPos.map((p) => [p[0].distanceToSquared(camera.position), p]).sort((a, b) => a[0] - b[0]);
          lamps.forEach((l, i) => { const n = near[i]; if (n && n[0] < 4900) { l.position.copy(n[1][0]); l.intensity = 9 * n[1][1]; } else l.intensity = 0; });
        }
        sky.position.copy(camera.position);
        scene.fog.density = 0.015 * Math.max(0.4, Math.min(1, 1 - (camera.position.y - 20) / 90)); // thinner haze when flying high
        renderer.render(scene, camera);
        // Keep it smooth: pull LOD distances in when frames run long, let them back out when there is headroom.
        frames++; ftime += dt;
        if (ftime > 1.5) { const ms = 1000 * ftime / frames; quality = ms > 30 ? Math.max(0.45, quality * 0.85) : ms < 18 ? Math.min(1, quality * 1.06) : quality; frames = 0; ftime = 0; }
      };
      renderer.setAnimationLoop(tick);
      if (local) window.__wood = { T, tick, chunks };
    }

    const lock = () => { if (T && matchMedia('(pointer: fine)').matches) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} } };
    canvas.addEventListener('click', lock);
    document.addEventListener('mousemove', (e) => {
      if (!T || document.pointerLockElement !== canvas) return;
      T.look.yaw -= e.movementX * 0.0022; T.look.pitch = Math.max(-1.45, Math.min(1.45, T.look.pitch - e.movementY * 0.0022));
    });
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } });
    canvas.addEventListener('pointermove', (e) => {
      if (!T || !drag) return;
      T.look.yaw += (e.clientX - drag.x) * 0.005; T.look.pitch = Math.max(-1.45, Math.min(1.45, T.look.pitch + (e.clientY - drag.y) * 0.005));
      drag = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerup', () => { drag = null; });
    const active = () => T && (document.pointerLockElement === canvas || tour.contains(document.activeElement) || tour.matches(':hover'));
    addEventListener('keydown', (e) => { if (!active()) return; if (/^(Key[WASDQEC]|Arrow|Space|Shift)/.test(e.code)) { T.keys.add(e.code); if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); } if (e.code === 'KeyF') toggleMode(); });
    addEventListener('keyup', (e) => T && T.keys.delete(e.code));
    addEventListener('blur', () => T && T.keys.clear());
    function toggleMode() { if (!T) return; T.walk = !T.walk; modeBtn.textContent = T.walk ? 'Switch to fly' : 'Switch to walk'; modeBtn.setAttribute('aria-pressed', String(!T.walk)); }
    modeBtn.addEventListener('click', toggleMode);
    touch.querySelectorAll('[data-k]').forEach((b) => {
      const k = b.dataset.k;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); T && T.keys.add(k); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => T && T.keys.delete(k)));
    });
    gate.querySelector('button').addEventListener('click', () => start().catch((e) => { status.textContent = 'Blackbell Wood could not load: ' + e.message; gate.querySelector('button').disabled = false; }));
  }
}
