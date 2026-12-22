import { Group, Scene, PerspectiveCamera, Vector3, WebGLRenderer, MathUtils } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { surface } from './surface';
import { fitDress } from './dress';
import visemes from './visemes.json';

// The A18.1 file is in T-pose. Reproduce its fitted, relaxed stance for the archive.
function poseModel(vrm, scene) {
  const root = new Group();
  scene.add(root);
  root.add(vrm.scene);
  vrm.humanoid.autoUpdateHumanBones = false;
  const bones = Object.fromEntries(
    Object.keys(vrm.humanoid.humanBones).map((key) => [key, vrm.humanoid.getRawBoneNode(key)]),
  );
  const skins = [],
    morphs = [];
  root.traverse((object) => {
    if (object.isSkinnedMesh) skins.push(object);
    for (const [name, i] of Object.entries(object.morphTargetDictionary || {}))
      morphs.push([object.morphTargetInfluences, i, name]);
  });
  for (const [side, s] of [
    ['left', 1],
    ['right', -1],
  ]) {
    const set = (key, x, y, z) => bones[side + key].rotation.set(x, y, z);
    set('UpperLeg', 0, 0, s * 0.032);
    set('Foot', 0.485, 0, -s * 0.032);
    set('Toes', -0.485, 0, 0);
    set('UpperArm', -0.035, 0, -s * 1.328);
    set('LowerArm', 0, -s * 0.13, s * 0.036);
    set('Hand', 0, s * 0.044, -s * 0.07);
    for (const [i, finger] of ['Index', 'Middle', 'Ring', 'Little'].entries()) {
      const bend = -s * (0.105 + i * 0.026);
      set(finger + 'Proximal', 0, 0, bend);
      set(finger + 'Intermediate', 0, 0, bend * 1.22);
      set(finger + 'Distal', 0, 0, bend * 0.5);
    }
  }
  root.updateMatrixWorld(true);
  const sole = skins.find((m) => m.userData.group === 'Soles');
  const point = new Vector3();
  let floor = Infinity;
  for (let i = 0; i < sole.geometry.attributes.position.count; i++)
    floor = Math.min(floor, sole.getVertexPosition(i, point).y);
  bones.hips.position.y -= floor;
  root.updateMatrixWorld(true);
  const dress = fitDress(root, bones, skins);
  surface(vrm.scene, dress);
  const springs = vrm.springBoneManager;
  springs?.reset();
  for (let i = 0; i < 72; i++) springs?.update(1 / 90);
  return { bones, morphs, springs };
}

const vowels = ['aa', 'ih', 'ou', 'ee', 'oh'];
function face({ bones, morphs }, audio, seconds, still) {
  const talking = audio && !audio.paused && !audio.ended;
  const weights = {};
  const frames = talking && visemes[audio.dataset.clip];
  let jaw = 0,
    open = 0;
  if (frames) {
    // Match on the sound clock, including seeks and buffering. Frames were sampled at 30 fps.
    const frame = audio.currentTime * 30;
    const n = Math.floor(frame);
    for (let i = 0; i < 5; i++) {
      const a = frames[n]?.[i] || 0,
        b = frames[n + 1]?.[i] || 0;
      const w = MathUtils.lerp(a, b, frame - n) / 255;
      weights[vowels[i]] = w;
      open += w;
      jaw += w * [3.35, 0.86, 1.24, 1.66, 2.99][i];
    }
  }
  const blink = still ? 0 : Math.exp(-((((seconds % 4.2) - 3.1) / 0.075) ** 2));
  weights.blinkLeft = weights.blinkRight = blink;
  weights.smile = 0.55 * Math.max(0, 1 - open);
  weights.softBrow = 0.24;
  weights.joyBrow = talking && audio.dataset.clip === '1' ? 0.48 : 0;
  for (const [array, i, key] of morphs) array[i] = weights[key] || 0;
  bones.jaw.rotation.x = MathUtils.degToRad(jaw);
  if (!still)
    bones.head.rotation.set(
      0.015 * Math.sin(seconds * 2.25) + open * 0.03,
      -0.025 * Math.sin(seconds * 1.4),
      0.022 * Math.sin(seconds * 1.73),
    );
}

async function download(url, signal, progress) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error('VRM ' + response.status);
  const size = Number(response.headers.get('Content-Length'));
  if (!size || !response.body || response.headers.get('Content-Encoding')) return response.arrayBuffer();
  const bytes = new Uint8Array(size);
  const reader = response.body.getReader();
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes.set(value, offset);
    offset += value.byteLength;
    progress(Math.round((100 * offset) / size));
  }
  if (offset !== size) throw Error('Incomplete VRM');
  return bytes.buffer;
}

export async function createStage(canvas, url, audio, signal, progress, lost) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new Scene();
  const cam = new PerspectiveCamera(24, 1, 0.01, 20);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let raf,
    observer,
    resize,
    visible = true,
    angle = 0,
    bust = true,
    spin = false,
    model;
  let last = 0,
    seconds = 0,
    dirty = true;
  function release() {
    cancelAnimationFrame(raf);
    resize?.disconnect();
    observer?.disconnect();
    canvas.removeEventListener('webglcontextlost', lost);
    VRMUtils.deepDispose(scene);
    renderer.dispose();
  }
  signal.addEventListener('abort', release, { once: true });
  canvas.addEventListener('webglcontextlost', lost);
  const data = await download(url, signal, progress);
  signal.throwIfAborted();
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const gltf = await loader.parseAsync(data, '');
  if (signal.aborted) {
    VRMUtils.deepDispose(gltf.scene);
    signal.throwIfAborted();
  }
  model = poseModel(gltf.userData.vrm, scene);

  function fit() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    dirty = true;
  }
  function paint(now) {
    const elapsed = now - last;
    if (!dirty && elapsed < 1000 / 32) return;
    if (!dirty && reduced.matches && !spin && audio.paused) return;
    const dt = Math.min(0.05, elapsed / 1000);
    last = now;
    seconds += dt;
    if (spin) angle += dt * 0.62;
    if (dirty || spin) {
      const y = bust ? 1.44 : 0.91;
      const radius = bust ? 2.14 : 5.36;
      cam.fov = bust ? 24 : 21;
      cam.position.set(Math.sin(angle) * radius, y + (bust ? 0.052 : 0), Math.cos(angle) * radius);
      cam.lookAt(0, y, 0);
      cam.updateProjectionMatrix();
    }
    dirty = false;
    face(model, audio, seconds, reduced.matches);
    if (!reduced.matches) {
      scene.updateMatrixWorld(true);
      for (let i = 0; i < 3; i++) model.springs?.update(dt / 3);
    }
    renderer.render(scene, cam);
  }
  function tick(now) {
    if (!visible || signal.aborted) return;
    paint(now);
    raf = requestAnimationFrame(tick);
  }
  observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    cancelAnimationFrame(raf);
    if (visible) {
      dirty = true;
      raf = requestAnimationFrame(tick);
    }
  });
  observer.observe(canvas);
  resize = new ResizeObserver(fit);
  resize.observe(canvas);
  fit();
  paint(performance.now());
  return {
    turn(degrees) {
      angle += MathUtils.degToRad(degrees);
      dirty = true;
    },
    front() {
      angle = 0;
      dirty = true;
    },
    angle(degrees) {
      angle = MathUtils.degToRad(degrees);
      dirty = true;
    },
    zoom(close) {
      bust = close;
      dirty = true;
    },
    spin(on) {
      spin = on;
      dirty = true;
    },
    refresh() {
      dirty = true;
    },
  };
}
