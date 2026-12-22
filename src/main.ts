import Phaser from 'phaser';
import { GardenAudio } from './audio';
import { getLang, setLang } from './i18n';
import { GardenScene } from './scenes/GardenScene';
import { bindRecordAutoSave, loadPlayerRecord } from './storage';
import type { GameHandle, PlayerRecord } from './types';
import { GardenUI } from './ui';

async function bootstrap(): Promise<void> {
  // Sync initial detected language (<html lang> & title)
  document.documentElement.lang = getLang() === 'zh' ? 'zh-CN' : 'en';

  // Wait for curated offline OFL fonts before rendering canvas/HUD text
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const audio = new GardenAudio();
  const record: PlayerRecord = await loadPlayerRecord();
  const scene = new GardenScene();

  const ui = new GardenUI({
    onStartGame: () => scene.startNewRun(),
    onBark: () => scene.triggerBark(),
    onReadySkipPeek: () => scene.skipPeek(),
    onNextRound: () => scene.advanceToNextRound(),
    onPlayAgain: () => scene.startNewRun(),
    onToggleMute: () => audio.toggleMute(),
    onSaveNickname: (nickname) => scene.updateNickname(nickname),
    onRequestLeaderboard: () => scene.getLeaderboardEntries(),
    onCloseTutorial: () => audio.play('click'),
    onLanguageChanged: () => audio.play('click'),
  });

  ui.setMutedVisual(audio.isMuted());
  scene.initDependencies(audio, ui, record);
  bindRecordAutoSave(() => record);

  const phaserGame = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game-container',
    backgroundColor: '#e9dec7',
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    render: {
      antialias: true,
      mipmapFilter: 'LINEAR_MIPMAP_LINEAR',
      pixelArt: false,
      roundPixels: false,
    },
    scene: [scene],
  });

  // Handle WebGL context loss gracefully
  phaserGame.events.once('ready', () => {
    const canvas = phaserGame.canvas;
    canvas?.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
  });

  // Register deterministic window.game handle for playtesting & inspection
  const handle: GameHandle = {
    get state() {
      return scene.getPublicState();
    },
    sim(seconds: number) {
      scene.stepSimulation(seconds);
    },
    pause() {
      phaserGame.scene.pause('GardenScene');
    },
    resume() {
      phaserGame.scene.resume('GardenScene');
    },
    startGame() {
      scene.startNewRun();
    },
    bark() {
      scene.triggerBark();
    },
    setLang(lang: 'zh' | 'en') {
      setLang(lang, true);
    },
  };

  window.game = handle;
}

void bootstrap();
