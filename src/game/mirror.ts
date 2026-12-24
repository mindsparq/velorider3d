import * as THREE from 'three';

/**
 * Toggleable Live Rear-View Mirror using a single shared low-res RenderTarget updated at 30 Hz.
 * Disabled automatically on Low preset (0 ms GPU cost).
 */
export class LiveMirrorManager {
  private target: THREE.WebGLRenderTarget | null = null;
  private rearCam: THREE.PerspectiveCamera;
  private frameCounter = 0;
  private currentW = 0;
  private currentH = 0;

  constructor() {
    this.rearCam = new THREE.PerspectiveCamera(62, 2.0, 0.5, 160);
    this.rearCam.position.set(0, 1.38, 0.35);
    this.rearCam.lookAt(0, 1.1, 40);
  }

  public configure(enabled: boolean, width: number, height: number): THREE.Texture | null {
    if (!enabled || width <= 0 || height <= 0) {
      this.dispose();
      return null;
    }
    if (!this.target || this.currentW !== width || this.currentH !== height) {
      this.dispose();
      this.target = new THREE.WebGLRenderTarget(width, height, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true
      });
      this.currentW = width;
      this.currentH = height;
    }
    return this.target.texture;
  }

  public render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    cockpitGroup: THREE.Object3D,
    playerX: number,
    enabled: boolean
  ): void {
    if (!enabled || !this.target) return;
    this.frameCounter++;
    if (this.frameCounter % 2 !== 0) return; // 30 Hz throttled update

    const prevTarget = renderer.getRenderTarget();
    const prevVis = cockpitGroup.visible;
    cockpitGroup.visible = false;

    this.rearCam.position.set(0, 1.38, 0.25);
    this.rearCam.lookAt(-playerX * 0.04, 1.0, 42);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.rearCam);
    renderer.setRenderTarget(prevTarget);

    cockpitGroup.visible = prevVis;
  }

  public dispose(): void {
    if (this.target) {
      this.target.dispose();
      this.target = null;
      this.currentW = 0;
      this.currentH = 0;
    }
  }
}
