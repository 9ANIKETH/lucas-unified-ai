/**
 * DAINA face renderer — ported from Recurziv v16 face (three.js r128).
 * Loads ../assets/models/v16.glb and reproduces the site's wire/iridescent
 * look: vertex-color iridescence, eye arc pulses, traveling neurons, bloom+film.
 * Public API: window.DAINAFACE { ok, ready, talk, speaking, signal, palette, stats }
 */
(() => {
  'use strict';

  const root = document.documentElement;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function getCss(name, fb) {
    const v = getComputedStyle(root).getPropertyValue(name).trim();
    return v || fb;
  }
  function parseColor(input, fb) {
    const s = (input || '').trim();
    if (!s) return { ...fb };
    const ctx = parseColor._ctx || (parseColor._ctx = document.createElement('canvas').getContext('2d'));
    ctx.fillStyle = '#000';
    ctx.fillStyle = s;
    const m = (ctx.fillStyle || '').match(/^#([0-9a-f]{6})$/i);
    if (m) {
      const n = parseInt(m[1], 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    }
    const m2 = s.match(/rgba?\(([^)]+)\)/i);
    if (m2) {
      const p = m2[1].split(',').map(x => parseFloat(x.trim()));
      if (p.length >= 3) return { r: p[0]||0, g: p[1]||0, b: p[2]||0 };
    }
    return { ...fb };
  }
  function hslFromRgb({r,g,b}) {
    const rn=r/255, gn=g/255, bn=b/255;
    const max=Math.max(rn,gn,bn), min=Math.min(rn,gn,bn);
    let h=0,s=0,l=(max+min)/2;
    if (max!==min){ const d=max-min; s=l>0.5?d/(2-max-min):d/(max+min);
      switch(max){case rn:h=(gn-bn)/d+(gn<bn?6:0);break;case gn:h=(bn-rn)/d+2;break;default:h=(rn-gn)/d+4;}
      h/=6;
    }
    return {h,s,l};
  }

  const mount = document.getElementById('faceMount') || document.getElementById('stage') || document.getElementById('faceCanvas')?.parentElement;
  const canvas = document.getElementById('faceCanvas');
  const statusEl = document.getElementById('status');
  const modeEl = document.getElementById('modeReadout');
  // note: #signalReadout is owned by the panel's signal canvas script (SYNC %)

  const state = {
    ok: false, ready: false, speaking: false, signal: 0,
    error: null, lastFrame: 0, fps: 0, frames: 0, fpsAt: 0,
  };

  function setStatus(text, err) {
    if (statusEl) statusEl.textContent = text;
    if (modeEl) modeEl.textContent = err ? 'RENDER ERROR' : (state.speaking ? 'VOICE ACTIVE' : 'FACE LINK');
  }

  if (!mount || !canvas || !window.THREE) {
    state.error = !window.THREE ? 'three.js unavailable' : (!canvas ? 'face canvas missing' : 'face mount missing');
    setStatus('FACE OFFLINE', true);
    window.DAINAFACE = { get ok(){return false;}, get ready(){return false;}, talk(){}, speaking(){}, signal(){}, palette(){}, stats(){return {...state};} };
    return;
  }

  const THREE = window.THREE;

  // --- renderer / composer (site settings) ---
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  if ('outputEncoding' in renderer && THREE.sRGBEncoding) renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 4);

  let composer = null;
  let bloomPass = null;
  let filmPass = null;
  function buildComposer(w, h) {
    if (typeof THREE.EffectComposer !== 'function') return;
    composer = new THREE.EffectComposer(renderer);
    composer.setSize(w, h);
    const rp = new THREE.RenderPass(scene, camera);
    composer.addPass(rp);
    bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(w, h), 0.26, 0.46, 0.5);
    composer.addPass(bloomPass);
    filmPass = new THREE.FilmPass(0, 0, 0, false);
    filmPass.renderToScreen = true;
    composer.addPass(filmPass);
  }

  // lights - cool rig, so the blue skin reads as a hologram on pure black
  scene.add(new THREE.AmbientLight(0xbfd8ff, 0.24));
  // key from front-left: gives the head human volume (brow, nose, cheek shadow)
  const keyLight = new THREE.DirectionalLight(0xdfeaff, 0.46);
  keyLight.position.set(-4, 3, 8);
  scene.add(keyLight);
  const dirLight = new THREE.DirectionalLight(0x2a86e6, 0.24);
  dirLight.position.set(4, 2, 6);
  scene.add(dirLight);
  // rim from behind separates the silhouette from the black background
  const rimLight = new THREE.DirectionalLight(0x66ccff, 0.52);
  rimLight.position.set(3, 1.5, -8);
  scene.add(rimLight);

  // --- state / site constants ---
  const FACE_REF_ASPECT = 16/9;
  const FACE_X_OFFSET = 0; // centered in panel
  const FACE_ZOOM = 0.92;  // closer = clearer face
  const FACE_NDC_X = 0;    // centered
  let FACE_Y_OFFSET = 0;   // recomputed by fitFaceCamera() so the silhouette is centred

  let faceMesh = null;
  let skinMesh = null;
  let eyeSprites = null;
  let gltfScene = null;
  let modelGroup = null;
  let screenOffset = null;
  let modelCenter = new THREE.Vector3();
  let morphCentroidOffsets = [];

  let baseRotX = 0;
  let baseRotYUser = 0;
  let baseRotY = baseRotYUser;
  let targetParallaxX = 0, targetParallaxY = 0;
  let parallaxX = 0, parallaxY = 0;
  // direct manipulation (drag / wheel / double-click reset)
  let userYaw = 0, userPitch = 0, userYawTarget = 0, userPitchTarget = 0;
  let zoomCur = 1, zoomTarget = 1, baseCamZ = 0;
  let dragging = false, dragLastX = 0, dragLastY = 0;
  let clock = 0;
  let _ambClock = 0;
  let _floatK = 0, _floatReady = false, _floatReadyAt = 0, _floatPhase0 = 0, _wasBlocked = false;
  let _sleepTilt = 0, _awakenGlance = 0, _sleepBreath = 0;
  let _faceDormant = false;
  let revealProgress = 0;

  // iridescent
  let iridColorAttr = null;
  let iridVertY = null, iridVertX = null, iridVertZ = null, iridMouthMask = null;
  let iridTalkWeight = 0;
  const _iridCol = new THREE.Color();
  let colorHue = 0.52; // driven by theme

  // visemes
  const DEFAULT_VISEME_SEQUENCE = ["NEUTRAL","A","PP / M / B","E","I","O","U","FF / V /PH","DD / T / N / L","SS / Z / C","CH / SH / J","TH / R","NEUTRAL"];
  const visemeSequence = [...DEFAULT_VISEME_SEQUENCE];
  let currentVisemeIndex = 0;
  let visemeTransition = 0;
  let _mouthReleasing = false;
  const VISEME_WEIGHT = {A:1,O:1,U:.95,E:.82,I:.82,"PP / M / B":1,"FF / V /PH":.85,"CH / SH / J":.9,"TH / R":.55,"DD / T / N / L":.4,"SS / Z / C":.4,NEUTRAL:0};

  // neurons
  let travelPoints = null;
  let travelNeurons = [];
  let meshEdges = [];
  let vertEdgeMap = [];
  const NEURONS_PER_EDGE = 2;
  const _neurObj = new THREE.Object3D();
  const _edgeFwd = new THREE.Vector3();
  const _edgeSide = new THREE.Vector3();
  const _edgeUp = new THREE.Vector3();
  const _EDGE_Y = new THREE.Vector3(0,1,0);
  const _edgeQuat = new THREE.Quaternion();
  const _edgeMat4 = new THREE.Matrix4();
  const _edgeScale = new THREE.Vector3(1,1,1);
  const _NEURON_GEO = new THREE.SphereGeometry(0.012,5,5);
  const NEURON_CORE_R = 0.07;
  const NEURON_GLOW_R = 0.08;
  const NEURON_TRAIL_COUNT = 14;
  const _NEURON_CORE_GEO = new THREE.SphereGeometry(NEURON_CORE_R,6,6);
  const _NEURON_GLOW_GEO = new THREE.SphereGeometry(NEURON_GLOW_R,6,6);

  // eyes
  let eyeLineSegments = null;
  let eyeLSEdges = [];
  let eyeLSVertMap = new Map();
  let eyeGlow = null;
  let eyePulses = [];
  const EYE_PULSE_COUNT = 6;
  const EYE_GLOW_DECAY = 0.82;
  let _eyeWake = 1;

  // public mouth control (site-compatible)
  window.enableMouthAnimation = false;
  window.mouthAnimationIntensity = 1;
  window.mouthOpenSpeed = 0.05;
  window._faceSpeaking = false;
  window._facePrinting = false;
  window._visemeFrac = null;
  window._bootReveal = 1.25;

  function recomputeBaseRotY(){
    if(!camera) return;
    const fov = camera.fov*(Math.PI/180);
    const t = Math.abs(FACE_NDC_X)*Math.tan(fov/2);
    const refAngle = Math.atan(t*FACE_REF_ASPECT);
    const curAngle = Math.atan(t*(window.innerWidth/Math.max(1,window.innerHeight)));
    baseRotY = baseRotYUser + (curAngle-refAngle);
  }
  function rzFaceZoom(){ return FACE_ZOOM; }
  function rzFaceX(){ return 0; } // centered
  function rzFaceY(){ return 0; } // centered

  // ---- iridescent (site) ----
  function initIridescentColors(mesh){
    const geo=mesh.geometry; const pos=geo.getAttribute('position'); const n=pos.count;
    let yMin=Infinity,yMax=-Infinity;
    for(let i=0;i<n;i++){ const y=pos.getY(i); if(y<yMin)yMin=y; if(y>yMax)yMax=y; }
    const yRange=yMax-yMin||1; const mouthTop=yMin+yRange*.28;
    iridVertY=new Float32Array(n); iridVertX=new Float32Array(n); iridVertZ=new Float32Array(n); iridMouthMask=new Float32Array(n);
    for(let i=0;i<n;i++){
      const y=pos.getY(i); iridVertY[i]=(y-yMin)/yRange; iridVertX[i]=pos.getX(i); iridVertZ[i]=pos.getZ(i);
      const below=Math.max(0,mouthTop-y)/(mouthTop-yMin); iridMouthMask[i]=Math.min(1,below*below);
    }
    const colorData=new Float32Array(n*3);
    iridColorAttr=new THREE.BufferAttribute(colorData,3);
    iridColorAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('color', iridColorAttr);
    mesh.material.vertexColors=true;
    mesh.material.color.set(0xffffff);
    mesh.material.needsUpdate=true;
  }
  function updateIridescentColors(){
    if(!iridColorAttr||!faceMesh) return;
    if(!faceMesh.material.visible) return; // wireframe retired (filled skin only)
    const n=iridColorAttr.count;
    const rotY=modelGroup?modelGroup.rotation.y:0;
    const isTalking=!!window.enableMouthAnimation;
    iridTalkWeight+=((isTalking?1:0)-iridTalkWeight)*(isTalking?.06:.025);
    const boot = 1.25; // no boot reveal in panel
    const bootActive = false;
    window._eyeWake = 1;
    for(let i=0;i<n;i++){
      const ny=iridVertY[i], vx=iridVertX[i], vz=iridVertZ[i], mm=iridMouthMask[i];
      let hue=colorHue + ny*.12;
      const wave=Math.sin(vx*1.8+rotY*3+_ambClock*.15)*.07 + Math.cos(vz*2.2+rotY*1.5+_ambClock*.09)*.04;
      hue+=wave;
      let sat=.72+ny*.10; let lit=.52+ny*.16;
      if(iridTalkWeight>.01&&mm>0){
        const pulse=.6+Math.sin(clock*6)*.4;
        const warmHue=.07+Math.sin(clock*3)*.03;
        const warmBlend=mm*iridTalkWeight*pulse;
        hue=hue*(1-warmBlend)+warmHue*warmBlend;
        lit=lit+mm*iridTalkWeight*.22;
        sat=Math.min(1,sat+warmBlend*.15);
      }
      const envStarBlue=Math.max(0,ny-.55)*.06;
      const envNebPurple=Math.max(0,Math.abs(vx)*.4-.1)*.04;
      const envTeal=Math.max(0,vz*.3)*.03;
      hue+=envStarBlue*(.65-hue);
      hue+=envNebPurple*(.78-hue);
      hue+=envTeal*(.5-hue);
      lit=Math.min(.9,lit+envStarBlue*.10+envNebPurple*.05);
      _iridCol.setHSL(((hue%1)+1)%1, clamp(sat,0,1), clamp(lit,0,1));
      iridColorAttr.setXYZ(i,_iridCol.r,_iridCol.g,_iridCol.b);
    }
    iridColorAttr.needsUpdate=true;
  }

  // ---- smooth shading ----
  // The GLB is a patchwork of ~750 loose panels and its triangle winding is
  // inconsistent: roughly a third of the faces are wound inward (they only look
  // right because the material is double sided). Averaging raw face normals per
  // shared position therefore welds opposite vectors and the surface shatters
  // into light/dark shards. So: orient every face outward first (re-winding the
  // inward ones), then average area-weighted per *position* to weld the seams.
  // Same topology, same morph targets; only the normals and the winding change.
  function smoothGeometryNormals(geometry){
    const pos=geometry.getAttribute('position');
    const nor=geometry.getAttribute('normal');
    const idx=geometry.getIndex();
    if(!pos||!nor||!idx) return;
    let cx=0, cy=0, cz=0;
    for(let i=0;i<pos.count;i++){ cx+=pos.getX(i); cy+=pos.getY(i); cz+=pos.getZ(i); }
    cx/=pos.count; cy/=pos.count; cz/=pos.count;

    const buckets=new Map();
    const keyOf=(x,y,z)=>Math.round(x*1e4)+','+Math.round(y*1e4)+','+Math.round(z*1e4);
    const p0=new THREE.Vector3(),p1=new THREE.Vector3(),p2=new THREE.Vector3();
    const e1=new THREE.Vector3(),e2=new THREE.Vector3(),fn=new THREE.Vector3();
    for(let i=0;i<idx.count;i+=3){
      const ia=idx.getX(i), ib=idx.getX(i+1), ic=idx.getX(i+2);
      p0.fromBufferAttribute(pos,ia); p1.fromBufferAttribute(pos,ib); p2.fromBufferAttribute(pos,ic);
      e1.subVectors(p1,p0); e2.subVectors(p2,p0); fn.crossVectors(e1,e2);
      const area=fn.length(); if(area<1e-12) continue;
      fn.multiplyScalar(1/area); // unit face normal, weighted by area below
      // Outward orientation test against the mesh centroid. Inward wound
      // triangles are re-wound, not just re-normalised: with side:DoubleSide
      // three flips the interpolated normal on back faces, so a "fixed" normal
      // on a back-facing triangle lights as if the light were inside the head.
      const mx=(p0.x+p1.x+p2.x)/3-cx, my=(p0.y+p1.y+p2.y)/3-cy, mz=(p0.z+p1.z+p2.z)/3-cz;
      if(fn.x*mx+fn.y*my+fn.z*mz<0){
        idx.setX(i+1,ic); idx.setX(i+2,ib); idx.needsUpdate=true;
        fn.negate();
      }
      for(let t=0;t<3;t++){
        const vi=t===0?ia:(t===1?ib:ic);
        const k=keyOf(pos.getX(vi),pos.getY(vi),pos.getZ(vi));
        let b=buckets.get(k);
        if(!b){ b={x:0,y:0,z:0,w:0}; buckets.set(k,b); }
        b.x+=fn.x*area; b.y+=fn.y*area; b.z+=fn.z*area; b.w+=area;
      }
    }
    for(let i=0;i<pos.count;i++){
      const k=keyOf(pos.getX(i),pos.getY(i),pos.getZ(i));
      const b=buckets.get(k);
      if(!b) continue;
      const len=Math.hypot(b.x,b.y,b.z);
      if(len < 1e-9) continue;
      nor.setXYZ(i,b.x/len,b.y/len,b.z/len);
    }
    nor.needsUpdate=true;
  }

  // ---- filled skin surface (human face instead of bare wireframe) ----
  function makeGlowTexture(){
    const s=64;
    const cv=document.createElement('canvas'); cv.width=cv.height=s;
    const g=cv.getContext('2d');
    const grad=g.createRadialGradient(s/2,s/2,1,s/2,s/2,s/2);
    grad.addColorStop(0.0,'rgba(255,255,255,1)');
    grad.addColorStop(0.2,'rgba(215,250,255,0.9)');
    grad.addColorStop(0.45,'rgba(80,210,255,0.32)');
    grad.addColorStop(1.0,'rgba(0,0,0,0)');
    g.fillStyle=grad; g.fillRect(0,0,s,s);
    const tex=new THREE.CanvasTexture(cv);
    if(THREE.sRGBEncoding) tex.encoding=THREE.sRGBEncoding;
    return tex;
  }

  function buildRegionMesh(sourceMesh, predicate, label, materialOpts, inflate){
    const srcGeo = sourceMesh.geometry;
    const pos = srcGeo.getAttribute('position');
    const idx = srcGeo.getIndex();
    if(!pos || !idx) return null;

    // pick triangles where the majority of vertices satisfy the region predicate
    const srcArr = idx.array;
    const picked = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for(let i=0; i<srcArr.length; i+=3){
      const ia = srcArr[i], ib = srcArr[i+1], ic = srcArr[i+2];
      a.fromBufferAttribute(pos, ia);
      b.fromBufferAttribute(pos, ib);
      c.fromBufferAttribute(pos, ic);
      let votes = 0;
      if(predicate(a.x,a.y,a.z)) votes++;
      if(predicate(b.x,b.y,b.z)) votes++;
      if(predicate(c.x,c.y,c.z)) votes++;
      if(votes >= 2) picked.push(ia, ib, ic);
    }
    if(picked.length === 0) return null;

    const geo = new THREE.BufferGeometry();
    // share vertex attributes (including morph targets) so expressions animate it
    for(const attrName of Object.keys(srcGeo.attributes)){
      geo.setAttribute(attrName, srcGeo.attributes[attrName]);
    }
    if(srcGeo.morphAttributes){
      for(const key of Object.keys(srcGeo.morphAttributes)){
        geo.morphAttributes[key] = srcGeo.morphAttributes[key];
      }
    }
    geo.setIndex(picked);
    geo.groups = srcGeo.groups ? srcGeo.groups.slice() : [];

    const targetOpacity = (materialOpts && materialOpts.opacity != null) ? materialOpts.opacity : 0.98;
    const mat = new THREE.MeshPhongMaterial(Object.assign({
      side: THREE.FrontSide,
      transparent: true,
      depthWrite: true,
      vertexColors: false
    }, materialOpts, { opacity: 0 }));

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = label;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.morphTargetDictionary = sourceMesh.morphTargetDictionary;
    mesh.morphTargetInfluences = sourceMesh.morphTargetInfluences;
    mesh.userData.targetOpacity = targetOpacity;
    // inflate slightly around the head center so it sits just over the skin
    if(inflate && inflate !== 1){
      const box = srcGeo.boundingBox || (srcGeo.computeBoundingBox(), srcGeo.boundingBox);
      const center = new THREE.Vector3();
      box.getCenter(center);
      mesh.scale.setScalar(inflate);
      mesh.position.copy(center).multiplyScalar(1 - inflate);
    }
    sourceMesh.add(mesh);
    return mesh;
  }

  function addHairAndBeard(sourceMesh){
    const box = sourceMesh.geometry.boundingBox;
    if(!box) return;
    const minX=box.min.x, maxX=box.max.x, minY=box.min.y, maxY=box.max.y, minZ=box.min.z, maxZ=box.max.z;
    const cx = (minX+maxX)/2;
    const ySpan = maxY-minY;
    const zSpan = maxZ-minZ;
    // normalised helpers (0..1 over bbox)
    const yn = (y)=> (y-minY)/ySpan;
    const zn = (z)=> (z-minZ)/zSpan;
    const ax = (x)=> Math.abs(x-cx) / ((maxX-minX)/2);

    // HAIR: top dome + back of head + sides above ear line.
    // Keep a clear face opening at the front.
    const isHair = (x,y,z) => {
      const Y = yn(y), Z = zn(z), A = ax(x);
      const topCap = Y > 0.74;                        // crown
      const upperBack = Y > 0.52 && Z < 0.44;         // back of head
      const upperSide = Y > 0.50 && A > 0.62 && Z < 0.60; // sides
      const veryTopSide = Y > 0.62 && A > 0.45 && Z < 0.56;
      // face opening: front-middle area stays clear
      const faceOpening = Z > 0.52 && Y < 0.80 && A < 0.74;
      const foreheadBand = Z > 0.56 && Y < 0.74 && A < 0.56;
      return (topCap || upperBack || upperSide || veryTopSide) && !faceOpening && !foreheadBand;
    };

    // BEARD: jaw, chin, lower cheeks, and a mustache.
    // Avoid the mouth opening so speech morphs stay visible.
    const isBeard = (x,y,z) => {
      const Y = yn(y), Z = zn(z), A = ax(x);
      const front = Z > 0.50;
      const jaw = front && Y < 0.42 && Y > 0.06 && A < 0.92;
      const chin = front && Y < 0.32 && A < 0.72;
      const sideBurn = Y < 0.58 && Y > 0.30 && A > 0.60 && A < 0.96 && Z > 0.34 && Z < 0.62;
      const mustache = front && Y > 0.36 && Y < 0.48 && A < 0.46 && Z > 0.62;
      // keep the mouth/lip opening clear so visemes read
      const mouthHole = Z > 0.64 && Y > 0.30 && Y < 0.44 && A < 0.28;
      const lowerLipGap = Z > 0.68 && Y > 0.28 && Y < 0.36 && A < 0.22;
      return (jaw || chin || sideBurn || mustache) && !mouthHole && !lowerLipGap;
    };

    const hairMat = {
      color: 0x3a2a1c,
      emissive: 0x120c07,
      specular: 0x7a5a3a,
      shininess: 20,
      opacity: 0.98
    };
    const beardMat = {
      color: 0x2f2218,
      emissive: 0x0f0a06,
      specular: 0x6a4e34,
      shininess: 14,
      opacity: 0.97
    };

    buildRegionMesh(sourceMesh, isHair, 'faceHair', hairMat, 1.018);
    buildRegionMesh(sourceMesh, isBeard, 'faceBeard', beardMat, 1.014);
  }

  function addSkinSurface(mesh){
    // Same geometry + same morph influences as the wireframe, so the skin
    // deforms exactly with the visemes. polygonOffset pushes it behind the
    // line geometry so the neon wireframe keeps drawing crisply on top.
    smoothGeometryNormals(mesh.geometry);
    const mat=new THREE.MeshPhongMaterial({
      color:0x2f6fd0,
      emissive:0x04101d,
      specular:0xa8e4ff,
      shininess:40,
      transparent:true,
      opacity:0,
      depthWrite:true,
      side:THREE.DoubleSide,
      polygonOffset:true,
      polygonOffsetFactor:1,
      polygonOffsetUnits:2
    });
    const skin=new THREE.Mesh(mesh.geometry, mat);
    skin.name='faceSkin';
    skin.frustumCulled=false;
    skin.morphTargetDictionary=mesh.morphTargetDictionary;
    skin.morphTargetInfluences=mesh.morphTargetInfluences;
    skin.userData.targetOpacity=0.96;
    mesh.add(skin);
    skinMesh=skin;

    // lines off: the filled skin is the face now (no wireframe / eye outlines)
    mesh.material.visible = false;
    const ptsCloud = mesh.getObjectByName('facePoints');
    if(ptsCloud) ptsCloud.visible = false;
    if(eyeLineSegments) eyeLineSegments.visible = false;

    // hair / beard overlays (same geometry + morphs, different region + material)
    addHairAndBeard(mesh);

    // iris glow so the eyes read as eyes rather than as bare skin
    const eyes=mesh.userData.eyeCentroids;
    if(eyes && eyes.length===2){
      const tex=makeGlowTexture();
      eyeSprites=eyes.map(e=>{
        const m=new THREE.SpriteMaterial({
          map:tex, color:0xdff2ff, transparent:true, opacity:0,
          blending:THREE.AdditiveBlending, depthWrite:false, depthTest:false
        });
        const sp=new THREE.Sprite(m);
        sp.position.set(e.x,e.y,e.z);
        sp.scale.setScalar(e.size);
        sp.renderOrder=6;
        mesh.add(sp);
        return sp;
      });
    }
  }

  // ---- morph / mouth (site) ----
  function animateMouth(intensity=1){
    if(!faceMesh?.morphTargetDictionary) return;
    const seqLen=visemeSequence.length; if(seqLen<1) return;
    if(window._visemeFrac!=null && seqLen>1){
      const pos=Math.max(0,Math.min(.99999,window._visemeFrac))*(seqLen-1);
      currentVisemeIndex=Math.floor(pos);
      visemeTransition=pos-currentVisemeIndex;
    } else {
      visemeTransition+=(window.mouthOpenSpeed||.05)*3;
      if(visemeTransition>=1){ visemeTransition=0; currentVisemeIndex=(currentVisemeIndex+1)%seqLen; }
    }
    const t=visemeTransition;
    const eased=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
    const cur=visemeSequence[currentVisemeIndex];
    const next=visemeSequence[(currentVisemeIndex+1)%seqLen];
    const dict=faceMesh.morphTargetDictionary;
    const influences=faceMesh.morphTargetInfluences;
    // decay all
    for(let i=0;i<influences.length;i++) influences[i]*=0.6;
    const curKey = cur === 'NEUTRAL' ? null : cur;
    const nextKey = next === 'NEUTRAL' ? null : next;
    const wCur = (VISEME_WEIGHT[cur] ?? 0.7) * intensity;
    const wNext = (VISEME_WEIGHT[next] ?? 0.7) * intensity;
    if(curKey && dict[curKey] !== undefined) influences[dict[curKey]] = (1-eased)*wCur;
    if(nextKey && dict[nextKey] !== undefined) influences[dict[nextKey]] = eased*wNext;
  }
  function releaseMouth(){
    if(!faceMesh?.morphTargetInfluences) return;
    const inf=faceMesh.morphTargetInfluences; let maxv=0;
    for(let i=0;i<inf.length;i++){ inf[i]*=.8; if(inf[i]<.004) inf[i]=0; if(inf[i]>maxv) maxv=inf[i]; }
    if(maxv<=0) _mouthReleasing=false;
  }
  // ---- neurons (site) ----
  function extractEdges(mesh){
    const geo=mesh.geometry; const pos=geo.getAttribute('position'); const idx=geo.getIndex();
    const edgeSet=new Map; meshEdges=[]; vertEdgeMap=new Array(pos.count).fill(null).map(()=>[]);
    function addEdge(a,b){
      const key=a<b?`${a}_${b}`:`${b}_${a}`; if(edgeSet.has(key)) return;
      const ei=meshEdges.length;
      meshEdges.push({a,b,ax:pos.getX(a),ay:pos.getY(a),az:pos.getZ(a),bx:pos.getX(b),by:pos.getY(b),bz:pos.getZ(b)});
      edgeSet.set(key,ei); vertEdgeMap[a].push(ei); vertEdgeMap[b].push(ei);
    }
    if(idx){ for(let i=0;i<idx.count;i+=3){ addEdge(idx.getX(i),idx.getX(i+1)); addEdge(idx.getX(i+1),idx.getX(i+2)); addEdge(idx.getX(i+2),idx.getX(i)); } }
    else { for(let i=0;i<pos.count;i+=3){ addEdge(i,i+1); addEdge(i+1,i+2); addEdge(i+2,i); } }
  }

  function createTravelingNeurons(mesh){
    // decoration off: the panel is just the head on black now
    return;
    extractEdges(mesh);
    if(meshEdges.length===0) return;
    const particleCount = meshEdges.length * NEURONS_PER_EDGE;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions,3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors,3));
    const mat = new THREE.PointsMaterial({ size: 0.022, vertexColors: true, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
    travelPoints = new THREE.Points(geo, mat);
    travelPoints.frustumCulled = false;
    mesh.add(travelPoints);

    travelNeurons = [];
    for(let ei=0; ei<meshEdges.length; ei++){
      for(let n=0; n<NEURONS_PER_EDGE; n++){
        travelNeurons.push({ edgeIdx: ei, t: Math.random(), dir: Math.random()<.5?1:-1, speed: 0.003 + Math.random()*0.004, size: 0.7 + Math.random()*0.6, baseOpacity: 0.35 + Math.random()*0.35, phase: Math.random()*Math.PI*2 });
      }
    }
  }

  function updateTravelingNeurons(time){
    if(!travelPoints || travelNeurons.length===0) return;
    const posAttr = travelPoints.geometry.getAttribute('position');
    const colAttr = travelPoints.geometry.getAttribute('color');
    const base = parseColor(getCss('--bright', getCss('--cyan','#b4ffff')), {r:180,g:255,b:255});
    const br=base.r/255, bg=base.g/255, bb=base.b/255;
    for(let i=0;i<travelNeurons.length;i++){
      const n=travelNeurons[i];
      n.t += n.speed * n.dir;
      if(n.t>=1 || n.t<=0){
        const arrivedVert = n.t>=1 ? meshEdges[n.edgeIdx].b : meshEdges[n.edgeIdx].a;
        const neighbors = vertEdgeMap[arrivedVert] || [];
        const choices = neighbors.filter(ei=>ei!==n.edgeIdx);
        if(choices.length>0){
          const nextEdge = choices[Math.floor(Math.random()*choices.length)];
          n.edgeIdx = nextEdge;
          const ne = meshEdges[nextEdge];
          if(ne.a===arrivedVert){ n.t=0; n.dir=1; } else { n.t=1; n.dir=-1; }
        } else { n.dir*=-1; n.t = clamp(n.t,0,1); }
      }
      const e = meshEdges[n.edgeIdx];
      const t = clamp(n.t,0,1);
      posAttr.setXYZ(i, lerp(e.ax,e.bx,t), lerp(e.ay,e.by,t), lerp(e.az,e.bz,t));
      const pulse = 0.5 + 0.28*Math.sin(time*2.2 + n.phase);
      colAttr.setXYZ(i, br*pulse, bg*pulse, bb*pulse);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  // ---- eyes (site) ----
  function detectEyesFromVertexColor(mesh){
    const colors = mesh.geometry.getAttribute('color');
    if(!colors) return;
    const pos = mesh.geometry.getAttribute('position');
    const pts = [];
    for(let v=0; v<pos.count; v++){
      const r=colors.getX(v), g=colors.getY(v), b=colors.getZ(v);
      if(r>.55 && g<.35 && b<.35) pts.push([pos.getX(v), pos.getY(v), pos.getZ(v)]);
    }
    if(pts.length===0) return;
    // split the red bands into the two eye clusters around their mean x
    let mx=0; for(const p of pts) mx+=p[0]; mx/=pts.length;
    const sides=[[],[]];
    for(const p of pts) sides[p[0]<mx?0:1].push(p);
    const centroid=(arr)=>{
      const n=arr.length||1; let x=0,y=0,z=0;
      for(const p of arr){ x+=p[0]; y+=p[1]; z+=p[2]; }
      x/=n; y/=n; z/=n;
      let rad=0;
      for(const p of arr){ const d=Math.hypot(p[0]-x,p[1]-y,p[2]-z); if(d>rad) rad=d; }
      return {x,y,z,rad};
    };
    if(sides[0].length && sides[1].length){
      const e0=centroid(sides[0]), e1=centroid(sides[1]);
      const rad=Math.max(e0.rad,e1.rad)||1;
      mesh.userData.eyeCentroids=[e0,e1].map(e=>({x:e.x,y:e.y,z:e.z,size:rad*4.2}));
    }
    createEyeLineSegments(mesh);
  }

  function createEyeLineSegments(mesh){
    const colors=mesh.geometry.getAttribute('color');
    const pos=mesh.geometry.getAttribute('position');
    const idx=mesh.geometry.getIndex();
    if(!colors||!idx) return;
    const redSet=new Set;
    for(let v=0; v<pos.count; v++){
      if(colors.getX(v)>.55 && colors.getY(v)<.35 && colors.getZ(v)<.35) redSet.add(v);
    }
    if(redSet.size===0) return;
    eyeLSEdges=[]; eyeLSVertMap=new Map; const seen=new Set;
    function tryEdge(a,b){
      if(!redSet.has(a)||!redSet.has(b)) return;
      const key=a<b?`${a}_${b}`:`${b}_${a}`; if(seen.has(key)) return; seen.add(key);
      const ei=eyeLSEdges.length;
      eyeLSEdges.push({a,b,ax:pos.getX(a),ay:pos.getY(a),az:pos.getZ(a),bx:pos.getX(b),by:pos.getY(b),bz:pos.getZ(b)});
      if(!eyeLSVertMap.has(a)) eyeLSVertMap.set(a,[]);
      if(!eyeLSVertMap.has(b)) eyeLSVertMap.set(b,[]);
      eyeLSVertMap.get(a).push(ei); eyeLSVertMap.get(b).push(ei);
    }
    for(let i=0;i<idx.count;i+=3){
      const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
      tryEdge(a,b); tryEdge(b,c); tryEdge(c,a);
    }
    if(eyeLSEdges.length===0) return;
    const n=eyeLSEdges.length;
    const posArr=new Float32Array(n*6);
    const colArr=new Float32Array(n*6);
    const BASE_R=.06, BASE_G=.18, BASE_B=.28;
    for(let i=0;i<n;i++){
      const e=eyeLSEdges[i];
      posArr[i*6]=e.ax; posArr[i*6+1]=e.ay; posArr[i*6+2]=e.az;
      posArr[i*6+3]=e.bx; posArr[i*6+4]=e.by; posArr[i*6+5]=e.bz;
      colArr[i*6]=BASE_R; colArr[i*6+1]=BASE_G; colArr[i*6+2]=BASE_B;
      colArr[i*6+3]=BASE_R; colArr[i*6+4]=BASE_G; colArr[i*6+5]=BASE_B;
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posArr,3));
    const cAttr=new THREE.BufferAttribute(colArr,3); cAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('color', cAttr);
    const mat=new THREE.LineBasicMaterial({vertexColors:true, blending:THREE.AdditiveBlending, depthWrite:false, transparent:true, opacity:0.7});
    eyeLineSegments=new THREE.LineSegments(geo,mat);
    eyeLineSegments.frustumCulled=false;
    mesh.add(eyeLineSegments);
    eyeGlow=new Float32Array(n);
    eyePulses=[];
    for(let p=0;p<EYE_PULSE_COUNT;p++){
      eyePulses.push({edgeIdx:Math.floor(Math.random()*n), t:Math.random(), dir:Math.random()<.5?1:-1, speed:.032+Math.random()*.028});
    }
  }

  function updateEyeLineSegments(){
    if(!eyeLineSegments||eyeLSEdges.length===0) return;
    for(let i=0;i<eyeGlow.length;i++) eyeGlow[i]*=EYE_GLOW_DECAY;
    for(const p of eyePulses){
      p.t += p.speed*p.dir;
      if(p.t>=1 || p.t<=0){
        const arrivedVert = p.t>=1 ? eyeLSEdges[p.edgeIdx].b : eyeLSEdges[p.edgeIdx].a;
        const neighbors = eyeLSVertMap.get(arrivedVert) || [];
        const choices = neighbors.filter(ei=>ei!==p.edgeIdx);
        if(choices.length>0){
          const nextEdge = choices[Math.floor(Math.random()*choices.length)];
          p.edgeIdx=nextEdge;
          const ne=eyeLSEdges[nextEdge];
          if(ne.a===arrivedVert){ p.t=0; p.dir=1; } else { p.t=1; p.dir=-1; }
        } else { p.dir*=-1; p.t=Math.max(0,Math.min(1,p.t)); }
      }
      eyeGlow[p.edgeIdx]=Math.max(eyeGlow[p.edgeIdx],1);
    }
    const cArr=eyeLineSegments.geometry.getAttribute('color').array;
    for(let i=0;i<eyeLSEdges.length;i++){
      const g=eyeGlow[i];
      const r=(.04+g*.32)*_eyeWake;
      const gv=(.11+g*.42)*_eyeWake;
      const b=(.18+g*.4)*_eyeWake;
      cArr[i*6]=r; cArr[i*6+1]=gv; cArr[i*6+2]=b;
      cArr[i*6+3]=r; cArr[i*6+4]=gv; cArr[i*6+5]=b;
    }
    eyeLineSegments.geometry.getAttribute('color').needsUpdate=true;
  }

  // ---- load GLB (site) ----
  let faceBaseHeight = 21;
  const _fitVec = new THREE.Vector3();

  // Project every base vertex and return the silhouette bounds in NDC. Using
  // the real projection (not a bounding box) accounts for perspective: the
  // front of the face sits closer to the camera than its centre plane.
  function projectFaceExtent(){
    const pos = faceMesh.geometry.getAttribute('position');
    const v = _fitVec;
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    faceMesh.updateWorldMatrix(true, false);
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(faceMesh.matrixWorld).project(camera);
      if(v.x<minX)minX=v.x; if(v.x>maxX)maxX=v.x;
      if(v.y<minY)minY=v.y; if(v.y>maxY)maxY=v.y;
    }
    return { minX, maxX, minY, maxY, cx:(minX+maxX)/2, cy:(minY+maxY)/2 };
  }

  // Fit the head to the panel (94% width / 92% height) and centre it.
  function fitFaceCamera(){
    if(!faceMesh || !camera) return;
    const fov = camera.fov*(Math.PI/180);
    camera.updateProjectionMatrix();
    camera.position.z = clamp(faceBaseHeight/Math.tan(fov/2), 2, 400);
    for(let i=0;i<14;i++){
      camera.updateMatrixWorld(true);
      const e = projectFaceExtent();
      const k = Math.max((e.maxX-e.minX)/2/0.94, (e.maxY-e.minY)/2/0.92);
      if(!isFinite(k) || Math.abs(k-1) < 0.004) break;
      camera.position.z = clamp(camera.position.z*k, 2, 400);
    }
    camera.updateMatrixWorld(true);
    const e = projectFaceExtent();
    const halfH = Math.tan(fov/2)*camera.position.z;
    const halfW = halfH*camera.aspect;
    FACE_Y_OFFSET = e.cy*halfH;
    if(screenOffset) screenOffset.position.x = -e.cx*halfW;
    baseCamZ = camera.position.z; // interaction zoom multiplies this below
    state.fit = { camZ:+camera.position.z.toFixed(3), y:+FACE_Y_OFFSET.toFixed(3), ext:[+e.minX.toFixed(3),+e.maxX.toFixed(3),+e.minY.toFixed(3),+e.maxY.toFixed(3)] };
  }

  function loadModel(){
    const loader = new THREE.GLTFLoader();
    const fileUrl = new URL('../assets/models/v16.glb', window.location.href).toString();
    const isFile = window.location.protocol === 'file:';
    const dataUrl = (typeof window.DAINA_FACE_GLB_DATA === 'string' && window.DAINA_FACE_GLB_DATA) ? window.DAINA_FACE_GLB_DATA : null;
    const url = (isFile && dataUrl) ? dataUrl : fileUrl;
    setStatus('LOADING MODEL');

    function handleLoaded(gltf){
      scene.add(gltf.scene);
      gltf.scene.traverse((child)=>{
        if(child.isMesh && child.morphTargetInfluences && child.morphTargetInfluences.length>0){
          faceMesh = child;
          // clear wireframe material (site base) - readable
          child.material = new THREE.MeshBasicMaterial({
            color: new THREE.Color().setHSL(colorHue, 1, .72),
            wireframe: true,
            transparent: true,
            opacity: 0,
            morphTargets: true
          });
          // extra mesh points for clarity (same geometry/morphs)
          const ptsMat = new THREE.PointsMaterial({
            color: new THREE.Color().setHSL(colorHue, 1, .85),
            size: 0.012,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          });
          const pts = new THREE.Points(child.geometry, ptsMat);
          pts.name = 'facePoints';
          pts.frustumCulled = false;
          // share morph targets so points follow face animation
          pts.morphTargetDictionary = child.morphTargetDictionary;
          pts.morphTargetInfluences = child.morphTargetInfluences;
          child.add(pts);
          child.userData.ptsMat = ptsMat;
          for(let i=0;i<faceMesh.morphTargetInfluences.length;i++) faceMesh.morphTargetInfluences[i]=0;
          child.frustumCulled=false;
          revealProgress=1;
          window.faceMesh = faceMesh;
          createTravelingNeurons(faceMesh);
        } else if (child.isMesh) {
          // eye meshes (kept, not altered)
        }
      });

      if(faceMesh) detectEyesFromVertexColor(faceMesh);
      if(faceMesh) initIridescentColors(faceMesh);
      if(faceMesh) addSkinSurface(faceMesh);

      // framing — measure the real base geometry. GLTFLoader inflates
      // geometry.boundingBox by the max morph displacement, so setFromObject()
      // reported a box ~1.7x too wide and shifted. Measure positions directly
      // and fit by projecting them (see fitFaceCamera).
      gltf.scene.position.set(0, 0, 0);
      gltf.scene.rotation.set(0, 0, 0);
      gltf.scene.scale.setScalar(1);
      gltf.scene.updateMatrixWorld(true);
      const posAttr = faceMesh.geometry.getAttribute('position');
      const box = new THREE.Box3().setFromBufferAttribute(posAttr).applyMatrix4(faceMesh.matrixWorld);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      faceBaseHeight = size.y;
      // centre the measured head on the camera axis
      gltf.scene.position.set(-center.x, -center.y - FACE_Y_OFFSET, -center.z);
      gltfScene = gltf.scene;
      modelCenter.set(center.x, center.y, center.z);

      // morph centroid offsets (site) — keeps mesh stable during morphing
      morphCentroidOffsets=[];
      const morphPositions = faceMesh?.geometry?.morphAttributes?.position;
      if(morphPositions && faceMesh){
        const vertCount = faceMesh.geometry.getAttribute('position').count;
        for(const morphAttr of morphPositions){
          let sx=0,sy=0,sz=0;
          for(let v=0; v<vertCount; v++){ sx+=morphAttr.getX(v); sy+=morphAttr.getY(v); sz+=morphAttr.getZ(v); }
          morphCentroidOffsets.push(new THREE.Vector3(sx/vertCount, sy/vertCount, sz/vertCount));
        }
      }

      const rotationPivot = new THREE.Group();
      screenOffset = new THREE.Group();
      rotationPivot.add(gltf.scene);
      screenOffset.add(rotationPivot);
      scene.remove(gltf.scene);
      scene.add(screenOffset);
      screenOffset.position.x = 0;
      screenOffset.position.y = rzFaceY();
      baseRotX = 0;
      baseRotYUser = 0;
      recomputeBaseRotY();
      modelGroup = rotationPivot;
      fitFaceCamera();

      // reveal (clear, readable)
      revealFace(0.4, 0.3, 0.92);

      state.ok = true;
      state.ready = true;
      setStatus('ONLINE');
      flushReady();
      console.log('[DAINA_FACE] model ready', { morphTargets: faceMesh?.morphTargetInfluences?.length || 0, verts: faceMesh?.geometry?.getAttribute('position')?.count || 0 });
    }

    loader.load(url, handleLoaded, function(xhr){
      if(xhr && xhr.lengthComputable){
        const pct = Math.round((xhr.loaded / xhr.total) * 100);
        setStatus('LOADING ' + pct + '%');
      }
    }, function(err){
      // fallback: if file:// blocked CORS or fetch failed, retry with embedded base64 data
      if (url !== dataUrl && dataUrl) {
        console.warn('[DAINA_FACE] retrying with embedded model data');
        loader.load(dataUrl, handleLoaded, undefined, function(err2){
          console.error('[DAINA_FACE] GLB load error', err2);
          state.error = (err2 && err2.message) ? err2.message : 'model load failed';
          setStatus('MODEL ERROR', true);
        });
        return;
      }
      console.error('[DAINA_FACE] GLB load error', err);
      state.error = (err && err.message) ? err.message : 'model load failed';
      setStatus('MODEL ERROR', true);
    });
  }

  function revealFace(bloomStart,bloomEnd,opacityTarget){
    if(!faceMesh) return;
    const OPACITY_TARGET = typeof opacityTarget==='number'?opacityTarget:.55;
    const BLOOM_START = typeof bloomStart==='number'?bloomStart:2.4;
    const BLOOM_END = typeof bloomEnd==='number'?bloomEnd:1.5;
    const DURATION = 1200;
    if(bloomPass) bloomPass.strength = BLOOM_START;
    const start = performance.now();
    (function step(){
      const t = Math.min(1, (performance.now()-start)/DURATION);
      const opEased = 1 - Math.pow(1-t, 2.8);
      if(faceMesh && faceMesh.material) faceMesh.material.opacity = OPACITY_TARGET * opEased;
      const ptsMat = faceMesh?.userData?.ptsMat;
      if(ptsMat) ptsMat.opacity = 0.26 * opEased;
      if(skinMesh && skinMesh.material) skinMesh.material.opacity = (skinMesh.userData.targetOpacity||0.95) * opEased;
      if(faceMesh){
        const hair = faceMesh.getObjectByName('faceHair');
        const beard = faceMesh.getObjectByName('faceBeard');
        if(hair && hair.material) hair.material.opacity = (hair.userData.targetOpacity||0.98) * opEased;
        if(beard && beard.material) beard.material.opacity = (beard.userData.targetOpacity||0.97) * opEased;
      }
      if(eyeSprites) for(const sp of eyeSprites) sp.material.opacity = 0.42 * opEased;

      if(bloomPass) bloomPass.strength = BLOOM_START + (BLOOM_END-BLOOM_START)*t;
      if(t<1) requestAnimationFrame(step);
    })();
  }

  // ---- animation loop (site) ----
  let _lastT = performance.now();
  function animate(now){
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - _lastT) / 1000);
    _lastT = now;
    clock += 0.012;
    _ambClock = clock;

    updateIridescentColors();
    updateTravelingNeurons(_ambClock);
    updateEyeLineSegments();

    if(modelGroup){
      const _speakingNow = !!(window._faceSpeaking || window.enableMouthAnimation);
      const _blocked = _speakingNow ? false : false; // keep floating
      if(!_floatReady){
        if(_floatReadyAt===0) _floatReadyAt=clock;
        else if(clock-_floatReadyAt>0.8) _floatReady=true;
      }
      const _settle = (!_floatReady || _speakingNow) ? 0 : 1;
      if(_speakingNow) _floatPhase0 = clock;
      _wasBlocked = _speakingNow;
      _floatK += (_settle - _floatK) * 0.04;
      const _cl = clock - _floatPhase0;
      const _fa=1, _fs=1;
      const floatY=(Math.sin(_cl*.7*_fs)*.009 + Math.sin(_cl*.275*_fs)*.0045)*_floatK*_fa;
      const floatX=(Math.sin(_cl*.55*_fs)*.011 + Math.sin(_cl*.375*_fs)*.005)*_floatK*_fa;
      const floatZ=Math.sin(_cl*.475*_fs)*.006*_floatK*_fa;
      parallaxX += (targetParallaxX-parallaxX)*.05;
      parallaxY += (targetParallaxY-parallaxY)*.05;
      const px=parallaxX*_floatK, py=parallaxY*_floatK;
      _sleepBreath = _faceDormant ? Math.sin(clock*.8)*.014 : _sleepBreath*.9;
      // ease direct manipulation (drag yaw/pitch, wheel zoom)
      userYaw += (userYawTarget-userYaw)*.14;
      userPitch += (userPitchTarget-userPitch)*.14;
      if(baseCamZ>2){
        zoomCur += (zoomTarget-zoomCur)*.12;
        camera.position.z = baseCamZ/zoomCur;
      }
      modelGroup.rotation.x = baseRotX + _sleepTilt + _sleepBreath + px + userPitch;
      modelGroup.rotation.y = baseRotY + floatY + py + _awakenGlance + userYaw;
      modelGroup.rotation.z = 0;
      // subtle position float
      if(screenOffset){
        screenOffset.position.y = rzFaceY() + floatX*0.2;
      }
      // apply parallax tilt a bit
      modelGroup.rotation.x += px;
    }

    if(window.enableMouthAnimation && faceMesh){
      _mouthReleasing=false;
      animateMouth(window.mouthAnimationIntensity||1);
    } else if(_mouthReleasing && faceMesh?.morphTargetInfluences){
      releaseMouth();
    }

    // morph centroid compensation (site)
    if(gltfScene && morphCentroidOffsets.length>0 && faceMesh?.morphTargetInfluences){
      let sx=0,sy=0,sz=0;
      for(let i=0;i<faceMesh.morphTargetInfluences.length;i++){
        const off=morphCentroidOffsets[i];
        if(off){ const w=faceMesh.morphTargetInfluences[i]; sx+=w*off.x; sy+=w*off.y; sz+=w*off.z; }
      }
      gltfScene.position.set(-modelCenter.x-sx, -modelCenter.y-sy-FACE_Y_OFFSET, -modelCenter.z-sz);
    }

    // fps
    state.frames++;
    if(now - state.fpsAt > 500){
      state.fps = Math.round((state.frames * 1000) / (now - state.fpsAt));
      state.frames = 0; state.fpsAt = now;
    }

    if(composer) composer.render();
    else renderer.render(scene, camera);
  }

  // ---- resize / input ----
  function resize(){
    const w = Math.max(80, mount.clientWidth || 320);
    const h = Math.max(80, mount.clientHeight || 320);
    renderer.setSize(w, h, false);
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    if(faceMesh) fitFaceCamera();
    if(composer) composer.setSize(w,h);
    if(bloomPass && bloomPass.setSize) bloomPass.setSize(w,h);
    recomputeBaseRotY();
  }

  function onPointerMove(e){
    const r = mount.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / Math.max(1,r.width)) * 2 - 1;
    const ny = ((e.clientY - r.top) / Math.max(1,r.height)) * 2 - 1;
    targetParallaxY = nx * 0.09;
    targetParallaxX = ny * 0.06;
    if(dragging){
      const dx = e.clientX - dragLastX;
      const dy = e.clientY - dragLastY;
      dragLastX = e.clientX; dragLastY = e.clientY;
      userYawTarget = clamp(userYawTarget + dx * 0.0045, -0.7, 0.7);
      userPitchTarget = clamp(userPitchTarget + dy * 0.004, -0.34, 0.34);
    }
  }
  function onPointerLeave(){ targetParallaxX = 0; targetParallaxY = 0; }

  function onPointerDown(e){
    if(typeof e.button==='number' && e.button!==0) return;
    dragging = true; dragLastX = e.clientX; dragLastY = e.clientY;
    if(canvas) canvas.style.cursor = 'grabbing';
    try { mount.setPointerCapture(e.pointerId); } catch(_) {}
  }
  function onPointerUp(e){
    if(!dragging) return;
    dragging = false;
    if(canvas) canvas.style.cursor = '';
    try { mount.releasePointerCapture(e.pointerId); } catch(_) {}
  }
  function onWheel(e){
    e.preventDefault();
    // wheel up (negative deltaY) zooms in
    zoomTarget = clamp(zoomTarget * Math.exp(-e.deltaY * 0.0012), 0.78, 1.6);
  }
  function resetView(){
    zoomTarget = 1;
    userYawTarget = 0;
    userPitchTarget = 0;
  }

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('pointerleave', onPointerLeave);
  mount.addEventListener('pointerdown', onPointerDown);
  mount.addEventListener('wheel', onWheel, { passive: false });
  mount.addEventListener('dblclick', resetView);
  new ResizeObserver(resize).observe(mount);

  // ---- palette / theme ----
  function applyPalette(){
    const c = parseColor(getCss('--cyan','#00f0ff'), {r:0,g:240,b:255});
    const hsl = hslFromRgb(c);
    // follow theme hue
    colorHue = hsl.h;
    if(faceMesh && faceMesh.material && !iridColorAttr){
      faceMesh.material.color.setRGB(c.r/255,c.g/255,c.b/255);
    }
    // the skin stays blue on purpose, so the panel is a fixed blue-on-black head
    // whatever palette the shell broadcasts; only the eye glow follows the accent
    if(eyeSprites) for(const sp of eyeSprites) sp.material.color.setRGB(clamp(c.r/255*0.30+0.60,0,1), clamp(c.g/255*0.30+0.68,0,1), 1);
    // keep bloom soft (user requested low light)
    if(bloomPass && !state.speaking) bloomPass.strength = 0.3;
  }

  // ---- public API ----
  let talkTimer = null;
  let talkSeqTimer = null;
  function setSpeaking(on){
    state.speaking = !!on;
    window._faceSpeaking = state.speaking;
    window.enableMouthAnimation = state.speaking;
    if(state.speaking){
      _mouthReleasing = false;
      window.mouthAnimationIntensity = 1.15;
      window.mouthOpenSpeed = 0.035;
      if(bloomPass) bloomPass.strength = 0.42; // gentle lift while speaking
    } else {
      _mouthReleasing = true;
      if(bloomPass) bloomPass.strength = 0.3;
      // ease back to neutral
      window._visemeFrac = null;
    }
    setStatus(state.speaking ? 'SPEAKING' : 'ONLINE');
  }

  function talk(text, opts){
    let duration = 1800;
    if (typeof text === 'number') { duration = text; text = ''; }
    else if (opts && typeof opts.duration === 'number') { duration = opts.duration; }
    else if (typeof text === 'string' && text.length) { duration = text.length * 55; }
    duration = Math.max(600, Math.min(10000, duration));
    clearTimeout(talkTimer);
    clearInterval(talkSeqTimer);
    setSpeaking(true);
    // drive visemeFrac over time for a more natural sweep
    const start = performance.now();
    talkSeqTimer = setInterval(()=>{
      const p = (performance.now()-start) / duration;
      if(p>=1){ clearInterval(talkSeqTimer); talkSeqTimer=null; window._visemeFrac=null; return; }
      const cycles = Math.max(3, duration/650);
      window._visemeFrac = 0.5 - 0.5 * Math.cos(p * Math.PI * 2 * cycles);
    }, 33);
    talkTimer = setTimeout(()=>{ setSpeaking(false); clearInterval(talkSeqTimer); talkSeqTimer=null; window._visemeFrac=null; }, duration);
  }

  const readyCallbacks = [];
  function ready(arg){
    if (typeof arg === 'function') {
      if (state.ready) { try { arg(); } catch(e){} }
      else readyCallbacks.push(arg);
      return state.ready;
    }
    return state.ready;
  }
  function flushReady(){
    while(readyCallbacks.length){ const cb = readyCallbacks.shift(); try{ cb(); }catch(e){} }
  }
  const api = {
    get ok(){ return state.ok; },
    ready,
    talk,
    speaking: setSpeaking,
    signal(level){
      if (level === undefined) return state.signal;
      state.signal = clamp(+level||0,0,1);
      return state.signal;
    },
    palette: applyPalette,
    stats(){ return { ...state, morphTargets: faceMesh?.morphTargetInfluences?.length||0, verts: faceMesh?.geometry?.getAttribute('position')?.count||0, view: { yaw:+userYaw.toFixed(3), pitch:+userPitch.toFixed(3), zoom:+zoomCur.toFixed(3) } }; }
  };
  window.DAINAFACE = api;

  // ---- boot ----
  try {
    buildComposer(mount.clientWidth||320, mount.clientHeight||320);
    resize();
    applyPalette();
    loadModel();
    state.fpsAt = performance.now();
    requestAnimationFrame(animate);
    state.ok = true; // renderer initialized; model loads async
    setStatus('BOOTING LINK');
  } catch (err) {
    console.error('[DAINA_FACE] init failed', err);
    state.error = err && err.message ? err.message : String(err);
    setStatus('FACE OFFLINE', true);
  }
})();
