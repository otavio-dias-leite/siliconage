import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface GameRendererRig {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  resize: (w: number, h: number) => void;
  afterDraw: (cb: () => void, assignHandle: (id: number) => void) => void;
  dispose: () => void;
}

export function createGameRenderer(mountEl: HTMLElement): GameRendererRig {
  const isSoftwareGl = detectSoftwareWebGL();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const width = Math.max(320, mountEl.clientWidth || window.innerWidth);
  const height = Math.max(240, mountEl.clientHeight || window.innerHeight);
  renderer.setSize(width, height, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  mountEl.innerHTML = '';
  mountEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // Deep violet-indigo gothic night atmosphere matched to horizon fog
  const skyFogColor = new THREE.Color(0x160d26);
  scene.background = skyFogColor;
  scene.fog = new THREE.FogExp2(0x160d26, 0.0115);

  // Mandatory Studio Environment Reflection for dark iron armor, obsidian stone & cyan tech
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.52;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(56, width / height, 0.2, 260);
  camera.position.set(0, 4.8, 52);

  // Warm crimson-amber moonlight key light + cool twilight violet hemisphere fill
  const hemiLight = new THREE.HemisphereLight(0x7c5ca8, 0x1c1224, 0.95);
  hemiLight.position.set(0, 60, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffb4a2, 1.45);
  keyLight.position.set(22, 42, 26);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 110;
  const sd = 34;
  keyLight.shadow.camera.left = -sd;
  keyLight.shadow.camera.right = sd;
  keyLight.shadow.camera.top = sd;
  keyLight.shadow.camera.bottom = -sd;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.025;
  scene.add(keyLight);
  scene.add(keyLight.target);

  // Cool cyan silicon rim light from the Arcane Tower north-east
  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.72);
  rimLight.position.set(-28, 22, -45);
  scene.add(rimLight);

  const maxAnisotropy = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

  function resize(w: number, h: number): void {
    const rw = Math.max(320, w);
    const rh = Math.max(240, h);
    camera.aspect = rw / rh;
    camera.updateProjectionMatrix();
    renderer.setSize(rw, rh, false);
  }

  function afterDraw(cb: () => void, assignHandle: (id: number) => void): void {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          assignHandle(window.setTimeout(poll, 5));
        } else {
          if (sync) gl.deleteSync(sync);
          assignHandle(window.setTimeout(cb, 80));
        }
      };
      assignHandle(window.setTimeout(poll, 5));
    } else {
      assignHandle(window.setTimeout(cb, 85));
    }
  }

  function dispose(): void {
    envTex.dispose();
    renderer.dispose();
    if (renderer.domElement.parentElement === mountEl) {
      mountEl.removeChild(renderer.domElement);
    }
  }

  return {
    renderer,
    scene,
    camera,
    keyLight,
    hemiLight,
    rimLight,
    isSoftwareGl,
    maxAnisotropy,
    resize,
    afterDraw,
    dispose,
  };
}
