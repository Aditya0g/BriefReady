/**
 * Deep-space planet backdrop — adapted from the Ascend UI template for BriefReady.
 * The scene is the same WebGL planet (custom Earth shader, night lights, clouds,
 * halo, starfield, atmosphere motes, golden land markers) and follows page scroll.
 *
 * It loads lazily so Three.js stays out of the first paint on every other page.
 * Returns a cleanup function that stops the loop and releases the WebGL context.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

const CONFIG = {
  rimColor: "#c1faff",
  rimPower: 2.4,
  nightLights: 10,
  terrainDepth: 0.33,
  terrainShade: 1.3,
  oceanGlint: 0.45,
  oceanDeep: 0.12,
  oceanFlow: 3,
  oceanFlowSpeed: 0.8,
  oceanFlowScale: 2.1,
  glowColor: "#3a6cff",
  glowIntensity: 3.35,
  planetRadius: 1.95,
  spin: 0.03,
  initRotation: 2.07,
  tilt: 0.37,
  autoRotate: 0,
  cloud1Height: 1.005,
  cloud1Opacity: 0.6,
  cloud1Spin: 0.06,
  cloud2Height: 1.03,
  cloud2Opacity: 0.5,
  cloud2Spin: 0.14,
  cloud3Height: 1.075,
  cloud3Opacity: 0.5,
  cloud3Spin: 0.1,
  bgColor: "#040a1e",
  flameColor: "#3a6cff",
  flameColor2: "#c1faff",
  flameAmt: 0.15,
  atmoColor: "#9fc4ff",
  atmoCount: 320,
  atmoSize: 22,
  atmoSpeed: 0.8,
  starColor: "#cfe0ff",
  starCount: 1400,
  starSize: 1.6,
  starFlicker: 1,
  markerColor: "#ffd27a",
  markerCount: 60,
  markerSize: 16,
  markerSpeed: 0.5,
} as const;

const LAYERS = { NONE: 0, TORUS_SCENE: 1, BLOOM_SCENE: 2, ENTIRE_SCENE: 3 } as const;

const ASSET_BASE_URL =
  "https://api.getlayers.ai/storage/v1/object/public/public/assets/ascend-d9857ad1f2";
const PLANET_GLB = `${ASSET_BASE_URL}/planet.glb`;
const PLANET_LIGHTS_GLB = `${ASSET_BASE_URL}/planet-lights.glb`;
const PLANET_CLOUDS_PNG = `${ASSET_BASE_URL}/planet-clouds.png`;

const STOPS_X = [
  { p: 0, v: 0 },
  { p: 0.32, v: -3.1 },
  { p: 0.64, v: 3.2 },
  { p: 1, v: 0 },
];
const STOPS_Y = [
  { p: 0, v: -4.5 },
  { p: 0.32, v: 0.55 },
  { p: 0.64, v: 0.45 },
  { p: 1, v: 0.15 },
];
const STOPS_S = [
  { p: 0, v: 2.15 },
  { p: 0.32, v: 1.0 },
  { p: 0.64, v: 0.92 },
  { p: 1, v: 1.12 },
];
const ENTRY_DUR = 1.9;
const ENTRY_START_Y = -6.5;

const Lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Stop = { p: number; v: number };
const sample = (stops: readonly Stop[], p: number) => {
  if (p <= stops[0].p) return { p: stops[0].p, v: stops[0].v };
  const last = stops[stops.length - 1];
  if (p >= last.p) return { p: last.p, v: last.v };
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (p >= a.p && p <= b.p) {
      const t = (p - a.p) / (b.p - a.p);
      const s = t * t * (3 - 2 * t);
      return { p, v: Lerp(a.v, b.v, s) };
    }
  }
  return { p, v: last.v };
};

/* Shared simplex noise (GLSL) */
const SNOISE = `
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0); const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy)); vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz); vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy); vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + 1.0 * C.xxx; vec3 x2 = x0 - i2 + 2.0 * C.xxx; vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 1.0/7.0; vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z *ns.z);
  vec4 x_ = floor(j * ns.z); vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ *ns.x + ns.yyyy; vec4 y = y_ *ns.x + ns.yyyy; vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy); vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2.0 + 1.0; vec4 s1 = floor(b1)*2.0 + 1.0; vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy; vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 p0 = vec3(a0.xy,h.x); vec3 p1 = vec3(a0.zw,h.y); vec3 p2 = vec3(a1.xy,h.z); vec3 p3 = vec3(a1.zw,h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0); m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}`;

export async function mountPlanetScene(
  canvas: HTMLCanvasElement,
  isCancelled: () => boolean = () => false
): Promise<() => void> {
  const THREE = await import("three");
  const { EffectComposer } = await import(
    "three/examples/jsm/postprocessing/EffectComposer.js"
  );
  const { RenderPass } = await import("three/examples/jsm/postprocessing/RenderPass.js");
  const { UnrealBloomPass } = await import(
    "three/examples/jsm/postprocessing/UnrealBloomPass.js"
  );
  const { ShaderPass } = await import("three/examples/jsm/postprocessing/ShaderPass.js");
  const { GammaCorrectionShader } = await import(
    "three/examples/jsm/shaders/GammaCorrectionShader.js"
  );
  const { CopyShader } = await import("three/examples/jsm/shaders/CopyShader.js");
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const { DRACOLoader } = await import("three/examples/jsm/loaders/DRACOLoader.js");
  const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");

  // The caller cancelled while the modules were loading: do not create a
  // WebGL context that nobody will dispose.
  if (isCancelled()) return () => {};

  const hexToVec3 = (hex: string) => {
    const c = new THREE.Color(hex);
    return new THREE.Vector3(c.r, c.g, c.b);
  };

  const FinalPass = {
    uniforms: {
      iTime: { value: 0 },
      tDiffuse: { value: null },
      torusTexture: { value: null },
      bloomTexture: { value: null },
      haloTexture: { value: null },
      uBg: { value: hexToVec3(CONFIG.bgColor) },
      uFlameA: { value: hexToVec3(CONFIG.flameColor) },
      uFlameB: { value: hexToVec3(CONFIG.flameColor2) },
      uFlameAmt: { value: CONFIG.flameAmt },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float iTime; uniform sampler2D tDiffuse; uniform sampler2D bloomTexture; uniform sampler2D torusTexture; uniform sampler2D haloTexture;
      uniform vec3 uBg; uniform vec3 uFlameA; uniform vec3 uFlameB; uniform float uFlameAmt;
      varying vec2 vUv;
      vec3 warp3d(vec3 pos, float t){ float curv=.8,a=1.9,b=0.7; pos*=2.;
        pos.x+=curv*sin(t+a*pos.y)+t*b; pos.y+=curv*cos(t+a*pos.x);
        pos.y+=curv*sin(t+a*pos.z)+t*b; pos.z+=curv*cos(t+a*pos.y);
        pos.z+=curv*sin(t+a*pos.x)+t*b; pos.x+=curv*cos(t+a*pos.z);
        return 0.5+0.5*cos(pos.xyz+vec3(1,2,4)); }
      void main(){
        vec2 uv = 2.*vUv - 1.;
        vec3 w = pow(warp3d(vec3(uv.x, sin(uv.y), uv.y), iTime*1.5), vec3(1.5));
        vec3 flame = 1.5*uFlameA*w.x; flame*=w.y; flame += uFlameB*w.z;
        flame *= smoothstep(0.25, 1., abs(uv.y));
        float md = smoothstep(-0.7, 1., -uv.y*uv.x); flame *= md*md;
        vec3 bg = uBg * (1.0 - 0.4 * length(uv));
        vec3 halo = texture2D(haloTexture, vUv).xyz;
        gl_FragColor = vec4(bg + flame*uFlameAmt + texture2D(bloomTexture, vUv).xyz + texture2D(torusTexture, vUv).xyz + texture2D(tDiffuse, vUv).xyz + halo, 1.);
      }`,
  };

  let W = window.innerWidth;
  let H = window.innerHeight;

  const renderer = new THREE.WebGL1Renderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, H);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 200);
  camera.position.set(0, 0, 8);
  camera.layers.enable(LAYERS.TORUS_SCENE);
  camera.layers.enable(LAYERS.BLOOM_SCENE);
  camera.layers.enable(LAYERS.ENTIRE_SCENE);
  scene.add(camera);

  // Lights live on ENTIRE_SCENE. The scene passes also enable ENTIRE_SCENE so the
  // planet and cloud materials receive light in every pass.
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.8);
  ambientLight.layers.set(LAYERS.ENTIRE_SCENE);
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
  dirLight.position.set(0, 10, 2);
  dirLight.layers.set(LAYERS.ENTIRE_SCENE);
  scene.add(ambientLight, dirLight);

  const resVec = new THREE.Vector2(W, H);
  const planetTime = { value: 0 };
  const cloudTime = { value: 0 };
  const starTime = { value: 0 };
  const markerTime = { value: 0 };

  /* ---------- World groups ---------- */
  const worldGroup = new THREE.Group();
  const planetGroup = new THREE.Group();
  planetGroup.rotation.z = CONFIG.tilt;
  worldGroup.add(planetGroup);

  const cloudGroup = new THREE.Group();
  cloudGroup.rotation.z = CONFIG.tilt;
  cloudGroup.visible = false;
  worldGroup.add(cloudGroup);

  worldGroup.position.set(STOPS_X[0].v, STOPS_Y[0].v, 0);
  worldGroup.scale.setScalar(STOPS_S[0].v);
  scene.add(worldGroup);

  /* ---------- Atmosphere halo (additive billboard plane) ---------- */
  const glowMat = new THREE.ShaderMaterial({
    uniforms: {
      uGlow: { value: hexToVec3(CONFIG.glowColor) },
      uIntensity: { value: CONFIG.glowIntensity },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uGlow; uniform float uIntensity; varying vec2 vUv;
      void main(){
        float d = length(vUv - 0.5) * 2.0;
        float a = pow(clamp(1.0 - d, 0.0, 1.0), 2.2);
        gl_FragColor = vec4(uGlow * a * uIntensity, a);
      }`,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glowMat);
  glowMesh.scale.setScalar(CONFIG.planetRadius * 2.3);
  // Render the halo with the planet so the opaque globe hides the plane's centre.
  glowMesh.layers.set(LAYERS.TORUS_SCENE);
  glowMesh.frustumCulled = false;
  glowMesh.renderOrder = -1;
  worldGroup.add(glowMesh);

  /* ---------- Ambient atmosphere motes ---------- */
  const atmoGeo = new THREE.BufferGeometry();
  {
    const n = CONFIG.atmoCount;
    const positions = new Float32Array(n * 3);
    const sizes = new Float32Array(n);
    const seeds = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      positions[i * 3] = Math.random() * 2 - 1;
      positions[i * 3 + 1] = Math.random() * 2 - 1;
      positions[i * 3 + 2] = Math.random() * 2 - 1;
      sizes[i] = CONFIG.atmoSize * (0.4 + Math.random());
      seeds[i] = Math.random();
    }
    atmoGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    atmoGeo.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
    atmoGeo.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
  }
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uRes: { value: resVec },
      uColor: { value: hexToVec3(CONFIG.rimColor) },
    },
    vertexShader: `
      attribute float size; attribute float seed; uniform float uTime; uniform vec2 uRes;
      varying float vA;
      vec3 warp(vec3 p, float t){ float c=0.9,a=1.9,b=0.02,s=0.05; p*=2.;
        p.x+=c*sin(s*t+a*p.y)+t*b; p.y+=c*cos(s*t+a*p.x); p.y+=c*sin(s*t+a*p.z)+t*b;
        p.z+=c*cos(s*t+a*p.y); p.z+=c*sin(s*t+a*p.x)+t*b; p.x+=c*cos(s*t+a*p.z);
        return cos(p+vec3(1,2,4)); }
      void main(){
        vec3 v = position*4.0 + warp(position, uTime)*1.2;
        vec4 mv = modelViewMatrix * vec4(v, 1.0);
        float r = length(v); float farF = 1.0 - smoothstep(5.0, 6.5, r); float nearF = smoothstep(0.0, 0.5, -mv.z);
        vA = farF * nearF;
        gl_PointSize = size * uRes.y / 900.0 / -mv.z; gl_PointSize = max(gl_PointSize, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; varying float vA;
      void main(){ vec2 p = gl_PointCoord - 0.5; float l = length(p); if (l > 0.5) discard;
        float tex = smoothstep(0.5, 0.0, l); gl_FragColor = vec4(uColor * tex, tex * vA * 0.55); }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
  const atmoPoints = new THREE.Points(atmoGeo, atmoMat);
  atmoPoints.layers.set(LAYERS.BLOOM_SCENE);
  atmoPoints.frustumCulled = false;
  atmoPoints.renderOrder = 1;
  scene.add(atmoPoints);

  /* ---------- Starfield ---------- */
  const starGeo = new THREE.BufferGeometry();
  {
    const n = CONFIG.starCount;
    const positions = new Float32Array(n * 3);
    const seeds = new Float32Array(n);
    const brights = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const z = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.max(0, 1 - z * z));
      positions[i * 3] = 90 * rr * Math.cos(a);
      positions[i * 3 + 1] = 90 * rr * Math.sin(a);
      positions[i * 3 + 2] = 90 * z;
      seeds[i] = Math.random();
      brights[i] = 0.35 + Math.random() * 0.65;
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
    starGeo.setAttribute("bright", new THREE.BufferAttribute(brights, 1));
  }
  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: starTime,
      uSize: { value: CONFIG.starSize },
      uFlicker: { value: CONFIG.starFlicker },
      uColor: { value: hexToVec3(CONFIG.starColor) },
      uRes: { value: resVec },
    },
    vertexShader: `
      attribute float seed; attribute float bright;
      uniform float uTime; uniform float uSize; uniform float uFlicker; uniform vec2 uRes;
      varying float vTw;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float tw = 0.6 + 0.4 * sin(uTime * uFlicker + seed);
        vTw = bright * tw;
        gl_PointSize = max(uSize * uRes.y / 900.0 * (90.0 / max(-mv.z, 1.0)), 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; varying float vTw;
      void main(){
        vec2 p = gl_PointCoord - 0.5; float l = length(p); if (l > 0.5) discard;
        float core = smoothstep(0.5, 0.0, l);
        gl_FragColor = vec4(uColor, core * vTw);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.layers.set(LAYERS.BLOOM_SCENE);
  starPoints.frustumCulled = false;
  scene.add(starPoints);

  /* ---------- Composers ---------- */
  const torusComposer = new EffectComposer(renderer);
  torusComposer.renderToScreen = false;
  torusComposer.addPass(new RenderPass(scene, camera));
  torusComposer.addPass(new ShaderPass(GammaCorrectionShader));
  torusComposer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.22, 0.2, 0));
  torusComposer.addPass(new ShaderPass(CopyShader));

  const bloomComposer = new EffectComposer(renderer);
  bloomComposer.renderToScreen = false;
  bloomComposer.addPass(new RenderPass(scene, camera));
  bloomComposer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.6, 0));
  bloomComposer.addPass(new ShaderPass(GammaCorrectionShader));

  const finalComposer = new EffectComposer(renderer);
  finalComposer.addPass(new RenderPass(scene, camera));
  // The FinalPass uniform object is cloned by ShaderPass, so keep the instance.
  const finalPass = new ShaderPass(FinalPass as any);
  finalComposer.addPass(finalPass);
  finalPass.uniforms.bloomTexture.value = bloomComposer.renderTarget1.texture;
  finalPass.uniforms.torusTexture.value = torusComposer.renderTarget1.texture;

  // Drive the flame time + motes from the motes render callback.
  atmoPoints.onBeforeRender = (_r, _s, cam) => {
    const now = performance.now() * 0.001;
    atmoMat.uniforms.uTime.value = now * CONFIG.atmoSpeed * 8;
    finalPass.uniforms.iTime.value = now;
    atmoPoints.position.copy(cam.position);
  };

  /* ---------- OrbitControls (present, never captures input) ---------- */
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.enabled = false;
  controls.autoRotate = true;
  controls.autoRotateSpeed = CONFIG.autoRotate;
  controls.minDistance = 3.5;
  controls.maxDistance = 16;
  controls.target.set(0, 0, 0);

  /* ---------- Resize ---------- */
  const applySize = () => {
    W = window.innerWidth;
    H = window.innerHeight;
    resVec.set(W, H);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    for (const composer of [torusComposer, bloomComposer, finalComposer]) {
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      composer.setSize(W, H);
    }
  };
  window.addEventListener("resize", applySize);

  /* ---------- Scroll + frame state ---------- */
  let curP = 0;
  let curX: number = STOPS_X[0].v;
  let curY: number = STOPS_Y[0].v;
  let curS: number = STOPS_S[0].v;
  let spinPhase = 0;
  let planetLoaded = false;
  let entryStart: number | null = null;
  const cloudMeshes: Array<{ mesh: any; spinKey: keyof typeof CONFIG }> = [];
  let markerPoints: any = null;
  let disposed = false;
  let rafId = 0;

  const clock = new THREE.Clock();

  function animate() {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);

    planetTime.value += dt / 12;
    cloudTime.value += dt / 20;
    starTime.value += dt;
    markerTime.value += dt;
    spinPhase += dt * CONFIG.spin;

    // Scroll progress: 0 at top, 1 at bottom.
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pTarget = clamp(window.scrollY / maxScroll, 0, 1);
    curP += (pTarget - curP) * Math.min(1, dt * 4.5);

    const sideScale = clamp(window.innerWidth / 1200, 0.5, 1);
    const targetX = sample(STOPS_X, curP).v * sideScale;
    const targetY = sample(STOPS_Y, curP).v;
    const targetS = sample(STOPS_S, curP).v;
    const k = Math.min(1, dt * 3.2);
    curX = Lerp(curX, targetX, k);
    curY = Lerp(curY, targetY, k);
    curS = Lerp(curS, targetS, k);

    // One-time float-up entrance once the planet has loaded.
    let entryY = 0;
    if (planetLoaded) {
      if (entryStart === null) entryStart = clock.elapsedTime;
      const t = clamp((clock.elapsedTime - entryStart) / ENTRY_DUR, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      entryY = ENTRY_START_Y * (1 - eased);
    }

    worldGroup.position.set(curX, curY + entryY, 0);
    worldGroup.scale.setScalar(curS);

    planetGroup.rotation.y = CONFIG.initRotation + spinPhase + curP * Math.PI * 1.6;
    planetGroup.rotation.z = CONFIG.tilt;
    cloudGroup.rotation.z = CONFIG.tilt;

    for (const c of cloudMeshes) c.mesh.rotation.y += dt * (CONFIG[c.spinKey] as number);

    glowMesh.quaternion.copy(camera.quaternion);
    atmoPoints.position.copy(camera.position);

    camera.layers.set(LAYERS.TORUS_SCENE);
    camera.layers.enable(LAYERS.ENTIRE_SCENE);
    torusComposer.render();

    camera.layers.set(LAYERS.BLOOM_SCENE);
    camera.layers.enable(LAYERS.ENTIRE_SCENE);
    bloomComposer.render();

    camera.layers.set(LAYERS.ENTIRE_SCENE);
    finalComposer.render();
  }
  animate();

  /* ---------- Asset loading ---------- */
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.5/");
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  const loadGLB = (url: string) =>
    new Promise<any>((resolve, reject) => gltfLoader.load(url, resolve, undefined, reject));
  const loadTexture = (url: string) =>
    new Promise<any>((resolve, reject) =>
      new THREE.TextureLoader().load(url, resolve, undefined, reject)
    );
  const firstMesh = (root: any): any => {
    let found: any = null;
    root.traverse((o: any) => {
      if (!found && o.isMesh) found = o;
    });
    return found;
  };

  function buildPlanetMaterial(baseMaterial: any, nightTexture: any) {
    const mat = baseMaterial.clone();
    mat.metalness = 0;
    mat.roughness = 1;
    mat.envMapIntensity = 0;
    mat.customProgramCacheKey = () => "ascend-planet";
    mat.onBeforeCompile = (shader: any) => {
      shader.uniforms.time = planetTime;
      shader.uniforms.noiseScale = { value: 30 };
      shader.uniforms.speedX = { value: 1.5 };
      shader.uniforms.speedY = { value: 2.0 };
      shader.uniforms.speedZ = { value: 2.5 };
      shader.uniforms.rimColor = { value: hexToVec3(CONFIG.rimColor) };
      shader.uniforms.rimPower = { value: CONFIG.rimPower };
      shader.uniforms.nightBlendTexture = { value: nightTexture };
      shader.uniforms.nightLights = { value: CONFIG.nightLights };
      shader.uniforms.terrainDepth = { value: CONFIG.terrainDepth };
      shader.uniforms.terrainShade = { value: CONFIG.terrainShade };
      shader.uniforms.oceanGlint = { value: CONFIG.oceanGlint };
      shader.uniforms.oceanDeep = { value: CONFIG.oceanDeep };
      shader.uniforms.oceanFlow = { value: CONFIG.oceanFlow };
      shader.uniforms.oceanFlowSpeed = { value: CONFIG.oceanFlowSpeed };
      shader.uniforms.oceanFlowScale = { value: CONFIG.oceanFlowScale };

      shader.vertexShader =
        "varying vec2 vCustomUv;\n" +
        shader.vertexShader.replace("void main() {", "void main() {\n  vCustomUv = uv;");

      const uniformsBlock = `
        uniform float time; uniform float noiseScale; uniform float speedX; uniform float speedY; uniform float speedZ;
        uniform vec3 rimColor; uniform float rimPower; uniform sampler2D nightBlendTexture; uniform float nightLights;
        uniform float terrainDepth; uniform float terrainShade; uniform float oceanGlint; uniform float oceanDeep;
        uniform float oceanFlow; uniform float oceanFlowSpeed; uniform float oceanFlowScale;
        varying vec2 vCustomUv;
        ${SNOISE}
      `;

      const injected = `
        #include <dithering_fragment>
        vec3 normalizedNormal = normalize(vNormal);
        vec3 viewDir = normalize(vViewPosition);
        float rim = 1.0 - max(dot(viewDir, normalizedNormal), 0.0);
        rim = pow(rim, rimPower); rim = pow(rim, 1.5); rim *= 0.7;
        vec3 currentColor = gl_FragColor.rgb;
        float blueDom = currentColor.b - max(currentColor.r, currentColor.g);
        float waterMask = clamp(smoothstep(-0.005, 0.03, blueDom), 0.0, 1.0);
        float shimmer = snoise(vec3(vCustomUv.x * noiseScale + time * speedX, vCustomUv.y * noiseScale - time * speedY, time * speedZ));
        gl_FragColor.rgb += waterMask * shimmer * 0.025;
        float fT = time * oceanFlowSpeed * 4.0;
        float fS = 4.0 * oceanFlowScale;
        float warp = snoise(vec3(vCustomUv.x * fS - fT * 0.5, vCustomUv.y * fS + fT * 0.4, fT * 0.5));
        float flow = snoise(vec3(vCustomUv.x * fS * 2.0 + fT * 0.6 + warp, vCustomUv.y * fS * 2.0 - fT * 0.5, fT * 0.7));
        flow = warp * 0.6 + flow * 0.4;
        gl_FragColor.rgb += waterMask * flow * 0.12 * oceanFlow;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.01, 0.06, 0.16), waterMask * oceanDeep);
        vec3 finalColor = mix(gl_FragColor.rgb, rimColor, rim);
        gl_FragColor = vec4(finalColor, 1.0);
        vec3 surfPos = -vViewPosition;
        float terrH = dot(texture2D(map, vCustomUv).rgb, vec3(0.299, 0.587, 0.114));
        vec3 sigX = dFdx(surfPos), sigY = dFdy(surfPos);
        vec3 vR1 = cross(sigY, normalizedNormal), vR2 = cross(normalizedNormal, sigX);
        float fDet = dot(sigX, vR1);
        vec3 vGrad = sign(fDet) * (dFdx(terrH) * vR1 + dFdy(terrH) * vR2);
        vec3 bumpedNormal = normalize(abs(fDet) * normalizedNormal - terrainDepth * vGrad);
        vec3 shadeNormal = mix(bumpedNormal, normalizedNormal, waterMask);
        vec3 cityLights = texture2D(nightBlendTexture, vCustomUv).rgb * gl_FragColor.rgb * nightLights;
        vec3 viewSunDir = normalize(vec3(-0.9, 0.18, 0.4));
        float ndl = dot(normalizedNormal, viewSunDir);
        float dayAmt = smoothstep(-0.05, 0.35, ndl);
        float relief = dot(shadeNormal, viewSunDir) - ndl;
        gl_FragColor.rgb *= clamp(1.0 + relief * terrainShade * dayAmt, 0.55, 1.6);
        float nightFactor  = smoothstep(0.18, -0.30, ndl);
        float lightsFactor = smoothstep(0.30, -0.35, ndl);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.08, nightFactor);
        gl_FragColor.rgb += cityLights * lightsFactor;
        vec3 halfDir = normalize(viewSunDir + viewDir);
        float ripple = snoise(vec3(vCustomUv * 240.0, time * 4.0));
        float ndh = max(dot(normalizedNormal, halfDir) + ripple * 0.02, 0.0);
        float glint = pow(ndh, 140.0);
        gl_FragColor.rgb += glint * waterMask * dayAmt * oceanGlint * vec3(1.0, 0.97, 0.88);
      `;

      shader.fragmentShader =
        uniformsBlock + "\n" + shader.fragmentShader.replace("#include <dithering_fragment>", injected);
    };
    mat.needsUpdate = true;
    return mat;
  }

  function buildClouds(cloudTexture: any) {
    cloudTexture.wrapS = THREE.RepeatWrapping;
    cloudTexture.wrapT = THREE.RepeatWrapping;
    cloudTexture.repeat.set(5, 5);

    const layers = [
      { h: CONFIG.cloud1Height, o: CONFIG.cloud1Opacity, spinKey: "cloud1Spin" as const, ry: 0.0, phase: 0.0 },
      { h: CONFIG.cloud2Height, o: CONFIG.cloud2Opacity, spinKey: "cloud2Spin" as const, ry: 2.2, phase: 13.0 },
      { h: CONFIG.cloud3Height, o: CONFIG.cloud3Opacity, spinKey: "cloud3Spin" as const, ry: 4.3, phase: 27.0 },
    ];

    for (const layer of layers) {
      const mat = new THREE.MeshStandardMaterial({
        map: cloudTexture,
        transparent: true,
        depthWrite: false,
      });
      mat.customProgramCacheKey = () => "ascend-cloud";
      mat.onBeforeCompile = (shader: any) => {
        shader.uniforms.uTime = cloudTime;
        shader.uniforms.noiseScale = { value: 20 };
        shader.uniforms.uSpeedX = { value: 1 };
        shader.uniforms.uSpeedY = { value: 2 };
        shader.uniforms.uSpeedZ = { value: 2 };
        shader.uniforms.uOpacity = { value: layer.o };
        shader.uniforms.uPhase = { value: layer.phase };

        shader.vertexShader =
          "varying vec2 vCloudUv;\n" +
          shader.vertexShader.replace("void main() {", "void main() {\n  vCloudUv = uv;");

        const uniformsBlock = `
          uniform float uTime; uniform float noiseScale; uniform float uSpeedX; uniform float uSpeedY; uniform float uSpeedZ;
          uniform float uOpacity; uniform float uPhase; varying vec2 vCloudUv;
          ${SNOISE}
        `;
        const injected = `
          #include <dithering_fragment>
          gl_FragColor.rgb = vec3(1.0);
          float cloudNoise = snoise(vec3(vCloudUv.x * noiseScale + uTime * uSpeedX + uPhase, vCloudUv.y * noiseScale - uTime * uSpeedY + uPhase, uTime * uSpeedZ + uPhase));
          float cloudNdv = max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0);
          float cloudEdge = pow(1.0 - cloudNdv, 3.0);
          float cloudMod = mix(cloudNoise, 1.0, cloudEdge);
          float cloudNdl = dot(normalize(vNormal), normalize(vec3(-0.9, 0.18, 0.4)));
          float cloudDay = 1.0 - smoothstep(0.30, -0.30, cloudNdl) * 0.9;
          gl_FragColor.a *= cloudMod * uOpacity * cloudDay;
        `;
        shader.fragmentShader =
          uniformsBlock + "\n" + shader.fragmentShader.replace("#include <dithering_fragment>", injected);
      };

      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(CONFIG.planetRadius * layer.h, 64, 64),
        mat
      );
      mesh.rotation.y = layer.ry;
      mesh.renderOrder = 2;
      mesh.layers.set(LAYERS.TORUS_SCENE);
      cloudGroup.add(mesh);
      cloudMeshes.push({ mesh, spinKey: layer.spinKey });
    }
  }

  function buildLandMarkers(planetMesh: any, planetMat: any) {
    const geom = planetMesh.geometry;
    const posAttr = geom.attributes.position;
    const uvAttr = geom.attributes.uv;
    const map = planetMat.map;
    if (!posAttr || !uvAttr || !map || !map.image) return null;

    const img = map.image;
    const iw = img.width || img.naturalWidth || 0;
    const ih = img.height || img.naturalHeight || 0;
    if (!iw || !ih) return null;

    let pixels: Uint8ClampedArray;
    try {
      const cvs = document.createElement("canvas");
      cvs.width = iw;
      cvs.height = ih;
      const ctx = cvs.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, iw, ih);
      pixels = ctx.getImageData(0, 0, iw, ih).data;
    } catch {
      return null;
    }

    const indexAttr = geom.index;
    const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
    if (!triCount) return null;

    const idx = (t: number, corner: number) =>
      indexAttr ? indexAttr.getX(t * 3 + corner) : t * 3 + corner;

    // Cumulative triangle areas for area-weighted sampling.
    const cumulative = new Float32Array(triCount);
    let totalArea = 0;
    for (let t = 0; t < triCount; t++) {
      const ia = idx(t, 0),
        ib = idx(t, 1),
        ic = idx(t, 2);
      const ax = posAttr.getX(ia),
        ay = posAttr.getY(ia),
        az = posAttr.getZ(ia);
      const bx = posAttr.getX(ib),
        by = posAttr.getY(ib),
        bz = posAttr.getZ(ib);
      const cx = posAttr.getX(ic),
        cy = posAttr.getY(ic),
        cz = posAttr.getZ(ic);
      const ux = bx - ax,
        uy = by - ay,
        uz = bz - az;
      const vx = cx - ax,
        vy = cy - ay,
        vz = cz - az;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      totalArea += 0.5 * Math.sqrt(nx * nx + ny * ny + nz * nz);
      cumulative[t] = totalArea;
    }
    if (totalArea <= 0) return null;

    const positions: number[] = [];
    const seeds: number[] = [];

    for (let m = 0; m < CONFIG.markerCount; m++) {
      let placed = false;
      for (let attempt = 0; attempt < 800 && !placed; attempt++) {
        const target = Math.random() * totalArea;
        let lo = 0,
          hi = triCount - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (cumulative[mid] < target) lo = mid + 1;
          else hi = mid;
        }
        const ia = idx(lo, 0),
          ib = idx(lo, 1),
          ic = idx(lo, 2);

        const r1 = Math.sqrt(Math.random());
        const r2 = Math.random();
        const wA = 1 - r1;
        const wB = r1 * (1 - r2);
        const wC = r1 * r2;

        const u = uvAttr.getX(ia) * wA + uvAttr.getX(ib) * wB + uvAttr.getX(ic) * wC;
        const v = uvAttr.getY(ia) * wA + uvAttr.getY(ib) * wB + uvAttr.getY(ic) * wC;
        const uu = u - Math.floor(u);
        const vv = v - Math.floor(v);
        const px = Math.min(iw - 1, Math.max(0, Math.floor(uu * iw)));
        const row = map.flipY ? 1 - vv : vv;
        const py = Math.min(ih - 1, Math.max(0, Math.floor(row * ih)));
        const off = (py * iw + px) * 4;
        const cr = pixels[off],
          cg = pixels[off + 1],
          cb = pixels[off + 2],
          ca = pixels[off + 3];
        if (ca < 16) continue;
        if (cb > cr + 6 && cb > cg + 6) continue; // ocean

        const wx = posAttr.getX(ia) * wA + posAttr.getX(ib) * wB + posAttr.getX(ic) * wC;
        const wy = posAttr.getY(ia) * wA + posAttr.getY(ib) * wB + posAttr.getY(ic) * wC;
        const wz = posAttr.getZ(ia) * wA + posAttr.getZ(ib) * wB + posAttr.getZ(ic) * wC;
        positions.push(wx * 1.012, wy * 1.012, wz * 1.012);
        seeds.push(Math.random());
        placed = true;
      }
    }

    if (positions.length === 0) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("seed", new THREE.Float32BufferAttribute(seeds, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: markerTime,
        uColor: { value: hexToVec3(CONFIG.markerColor) },
        uSize: { value: CONFIG.markerSize },
        uSpeed: { value: CONFIG.markerSpeed },
        uRes: { value: resVec },
      },
      vertexShader: `
        attribute float seed; uniform float uSize; uniform vec2 uRes;
        varying float vSeed; varying float vFade;
        void main(){
          vSeed = seed;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vec3 vn = normalize(normalMatrix * normalize(position));
          vec3 vd = normalize(-mv.xyz);
          vFade = smoothstep(0.15, 0.5, dot(vn, vd));
          gl_PointSize = max(uSize * uRes.y / 900.0 * (7.0 / max(-mv.z, 1.0)), 2.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uTime; uniform float uSpeed;
        varying float vSeed; varying float vFade;
        void main(){
          if (vFade <= 0.001) discard;
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p) * 2.0;
          if (d > 1.0) discard;
          float core = smoothstep(0.30, 0.0, d) * 1.2;
          float ph = fract(uTime * uSpeed + vSeed);
          float ring = smoothstep(0.07, 0.0, abs(d - ph)) * (1.0 - ph);
          gl_FragColor = vec4(uColor, clamp(core + ring, 0.0, 1.0) * vFade);
        }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: true,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    points.layers.set(LAYERS.TORUS_SCENE);
    points.frustumCulled = false;
    points.renderOrder = 3;
    planetMesh.add(points);
    return points;
  }

  async function loadAssets() {
    try {
      const fallbackNight = new THREE.DataTexture(
        new Uint8Array([0, 0, 0, 255]),
        1,
        1,
        THREE.RGBAFormat
      );
      fallbackNight.needsUpdate = true;

      let nightTex: any = fallbackNight;
      const [lightsGltf, planetGltf, cloudTex] = await Promise.all([
        loadGLB(PLANET_LIGHTS_GLB).catch((err) => {
          console.error("[BriefReady] Night lights GLB failed to load", err);
          return null;
        }),
        loadGLB(PLANET_GLB),
        loadTexture(PLANET_CLOUDS_PNG).catch((err) => {
          console.error("[BriefReady] Cloud texture failed to load", err);
          return null;
        }),
      ]);

      if (disposed) return;

      if (lightsGltf) {
        const lightsMesh = firstMesh(lightsGltf.scene);
        if (lightsMesh && lightsMesh.material && lightsMesh.material.map) {
          nightTex = lightsMesh.material.map;
        }
      }

      // ---- Planet ----
      const rawPlanet = firstMesh(planetGltf.scene);
      if (!rawPlanet) throw new Error("planet.glb has no mesh");
      rawPlanet.geometry.computeBoundingSphere();
      const bs = rawPlanet.geometry.boundingSphere;
      const planetScale = CONFIG.planetRadius / bs.radius;
      const planetMat = buildPlanetMaterial(rawPlanet.material, nightTex);

      const planetMesh = new THREE.Mesh(rawPlanet.geometry, planetMat);
      planetMesh.scale.setScalar(planetScale);
      planetMesh.position.copy(bs.center).multiplyScalar(-planetScale);
      planetMesh.layers.set(LAYERS.TORUS_SCENE);
      planetMesh.frustumCulled = false;
      planetGroup.add(planetMesh);

      // ---- Clouds ----
      if (cloudTex) buildClouds(cloudTex);

      // ---- Land markers (golden radar pings) ----
      try {
        markerPoints = buildLandMarkers(planetMesh, planetMat);
      } catch (err) {
        console.error("[BriefReady] Land marker sampling failed", err);
      }

      cloudGroup.visible = true;
      planetLoaded = true;
    } catch (err) {
      console.error("[BriefReady] Planet assets failed to load", err);
    }
  }

  void loadAssets();

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener("resize", applySize);
    controls.dispose();
    dracoLoader.dispose();
    renderer.dispose();
    try {
      renderer.forceContextLoss();
    } catch {
      // Ignore context loss errors on older browsers
    }
    void markerPoints;
  };
}
