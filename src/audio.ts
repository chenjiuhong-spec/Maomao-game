import { createAudio, type AudioManager } from '@pillowfort/web-kit/audio';

const SFX_TRACKS: Record<string, string> = {
  bgm: 'assets/audio/bgm_garden.mp3',
  flip: 'assets/audio/sfx_flip.wav',
  match: 'assets/audio/sfx_match.wav',
  golden: 'assets/audio/sfx_golden.wav',
  bark: 'assets/audio/sfx_bark.wav',
  miss: 'assets/audio/sfx_miss.wav',
  decoy: 'assets/audio/sfx_decoy.wav',
  swoop: 'assets/audio/sfx_swoop.wav',
  win: 'assets/audio/sfx_win.wav',
  click: 'assets/audio/sfx_click.wav',
};

export class GardenAudio {
  private manager: AudioManager;
  private loaded = false;
  private loadingPromise: Promise<void> | null = null;
  private bgmStarted = false;

  constructor() {
    this.manager = createAudio({
      bgmVolume: 0.34,
      sfxVolume: 0.72,
      muteStorageKey: 'shihtzu_garden_muted',
      defaultSfxMinGapMs: 55,
    });
  }

  public unlockAndStartBgm(): void {
    this.manager.unlock();
    if (!this.loaded && !this.loadingPromise) {
      this.loadingPromise = this.manager
        .load(SFX_TRACKS)
        .then(() => {
          this.loaded = true;
          if (!this.bgmStarted) {
            this.bgmStarted = true;
            this.manager.playBgm('bgm', { loop: true, volume: 0.34, fadeMs: 900 });
          }
        })
        .catch(() => {
          // Graceful fallback if audio decoding fails in headless mode
        });
    } else if (this.loaded && !this.bgmStarted) {
      this.bgmStarted = true;
      this.manager.playBgm('bgm', { loop: true, volume: 0.34, fadeMs: 600 });
    }
  }

  public play(key: keyof typeof SFX_TRACKS, rate = 1.0): void {
    if (!this.loaded) return;
    this.manager.playSfx(key, { rate, jitter: 0.04 });
  }

  public toggleMute(): boolean {
    this.manager.unlock();
    const muted = this.manager.toggleMute();
    if (!muted && this.loaded && !this.bgmStarted) {
      this.bgmStarted = true;
      this.manager.playBgm('bgm', { loop: true, volume: 0.34, fadeMs: 400 });
    }
    return muted;
  }

  public isMuted(): boolean {
    return this.manager.isMuted();
  }
}
