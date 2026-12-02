// Live viewfinder built on getUserMedia.
import { coverCrop, drawSource } from './imaging.js';

export class Camera {
  constructor(video) {
    this.video = video;
    this.stream = null;
    this.facing = 'environment';
    this.torch = false;
  }

  static get supported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext);
  }

  async start(facing = this.facing) {
    this.stop();
    this.facing = facing;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: facing },
        width: { ideal: 2560 },
        height: { ideal: 1920 },
      },
    });
    this.video.srcObject = this.stream;
    this.video.classList.toggle('mirror', this.mirrored);
    await this.video.play().catch(() => {});
    await new Promise((resolve) => {
      if (this.video.videoWidth) return resolve();
      this.video.addEventListener('loadedmetadata', resolve, { once: true });
    });
  }

  get mirrored() {
    return this.facing === 'user';
  }

  get track() {
    return this.stream?.getVideoTracks()[0] || null;
  }

  get canTorch() {
    const caps = this.track?.getCapabilities?.();
    return !!caps?.torch;
  }

  async setTorch(on) {
    if (!this.canTorch) return false;
    try {
      await this.track.applyConstraints({ advanced: [{ torch: on }] });
      this.torch = on;
      return true;
    } catch {
      return false;
    }
  }

  async flip() {
    await this.start(this.facing === 'user' ? 'environment' : 'user');
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.torch = false;
  }

  /** Capture exactly what the (object-fit: cover) viewfinder shows. */
  capture() {
    const v = this.video;
    const box = v.getBoundingClientRect();
    const aspect = box.width / box.height || v.videoWidth / v.videoHeight;
    const crop = coverCrop(v.videoWidth, v.videoHeight, aspect);
    return drawSource(v, crop, { mirror: this.mirrored });
  }
}
