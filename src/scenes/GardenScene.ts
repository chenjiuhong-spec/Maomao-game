import Phaser from 'phaser';
import type { GardenAudio } from '../audio';
import {
  formatFoundItemFloat,
  formatMatchFloat,
  formatTrailHitFloat,
  formatTrailNeedFloat,
  formatTrailPeekToast,
  getLang,
  t,
} from '../i18n';
import { MochiCompanion, type BoardBounds } from '../mochiCompanion';
import { generateRoundConfig } from '../roundGenerator';
import { buildDailyLeaderboard, getAverageSteps, sanitizeNickname, savePlayerRecord } from '../storage';
import type {
  ItemKey,
  PlayerRecord,
  PublicGameState,
  RoundConfig,
  TileSpec,
} from '../types';
import type { GardenUI } from '../ui';

interface TileVisual {
  spec: TileSpec;
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Graphics;
  cardBg: Phaser.GameObjects.Graphics;
  backArt: Phaser.GameObjects.Image;
  icon: Phaser.GameObjects.Image;
  badgeBg: Phaser.GameObjects.Graphics;
  badgeText: Phaser.GameObjects.Text;
  checkMark: Phaser.GameObjects.Text;
  isFaceUp: boolean;
  isSolved: boolean;
  isGoldenClaimed: boolean;
  baseX: number;
  baseY: number;
  size: number;
}

interface ActiveTrap {
  tileId: number;
  sprite: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Graphics;
  kind: 'trap_bird' | 'trap_butterfly';
  bobPhase: number;
}

interface AmbientPetal {
  gfx: Phaser.GameObjects.Ellipse;
  vx: number;
  vy: number;
  wobble: number;
}

export class GardenScene extends Phaser.Scene {
  private audio!: GardenAudio;
  private ui!: GardenUI;
  private record!: PlayerRecord;

  // Scene objects
  private bgImage!: Phaser.GameObjects.Image;
  private boardMat!: Phaser.GameObjects.Graphics;
  private mochi!: MochiCompanion;
  private mochiHomeX = 140;
  private mochiHomeY = 420;
  private mochiBaseScale = 0.34;
  private butterflyTime = 0;

  private tiles: TileVisual[] = [];
  private activeTrap: ActiveTrap | null = null;
  private petals: AmbientPetal[] = [];
  private titleButterfly: Phaser.GameObjects.Image | null = null;

  // Run state
  private screen: PublicGameState['screen'] = 'title';
  private phase: PublicGameState['phase'] = 'idle';
  private currentConfig: RoundConfig | null = null;
  private roundNumber = 1;
  private score = 0;
  private streak = 0;
  private stepsLeft = 14;
  private runRoundsCleared = 0;
  private runRemainingStepsSum = 0;
  private flipsSinceBreeze = 0;

  // Puzzle state
  private firstFlippedTile: TileVisual | null = null;
  private nextTrailExpected = 1;
  private foundShoppingItems = new Set<ItemKey>();
  private matchedPairsCount = 0;
  private totalPairsCount = 0;

  // Timers (driven in update() so sim(seconds) works deterministically!)
  private peekRemainingMs = 0;
  private resolveDelayMs = 0;
  private resolveAction: (() => void) | null = null;
  private trapCountdownMs = 8000;
  private gamepadBarkWasDown = false;

  // Resize handler reference for clean unsubscribe
  private resizeHandler?: (gameSize: Phaser.Structs.Size) => void;

  constructor() {
    super({ key: 'GardenScene' });
  }

  public initDependencies(audio: GardenAudio, ui: GardenUI, record: PlayerRecord): void {
    this.audio = audio;
    this.ui = ui;
    this.record = record;
  }

  public preload(): void {
    this.load.image('bg_living_room', 'assets/backgrounds/bg_living_room.png');
    this.load.image('bg_sunny_garden', 'assets/backgrounds/bg_sunny_garden.png');
    this.load.image('bg_flower_market', 'assets/backgrounds/bg_flower_market.png');

    this.load.spritesheet('shih_tzu', 'assets/sprites/shih_tzu_sheet_4x1.png', {
      frameWidth: 512,
      frameHeight: 512,
    });

    this.load.image('trap_bird', 'assets/sprites/trap_bird.png');
    this.load.image('trap_butterfly', 'assets/sprites/trap_butterfly.png');

    const items: ItemKey[] = [
      'item_bone',
      'item_ball',
      'item_duck',
      'item_yarn',
      'item_sunflower',
      'item_rose',
      'item_teacup',
      'item_golden_treat',
      'item_decoy',
    ];
    for (const key of items) {
      this.load.image(key, `assets/sprites/${key}.png`);
    }
  }

  public create(): void {
    // Reset per-run flags safely
    this.screen = 'title';
    this.phase = 'idle';
    this.tiles = [];
    this.activeTrap = null;
    this.firstFlippedTile = null;
    this.resolveAction = null;
    this.resolveDelayMs = 0;
    this.peekRemainingMs = 0;

    this.ensureCardBackTexture();

    // Background
    this.bgImage = this.add.image(0, 0, 'bg_sunny_garden').setOrigin(0.5, 0.5).setDepth(0);

    // Warm translucent board mat
    this.boardMat = this.add.graphics().setDepth(5).setVisible(false);

    // Ambient sunlit drifting petals
    this.createAmbientPetals();

    // Lively interactive Shih Tzu companion ("Mochi")
    this.mochi = new MochiCompanion(this, () => {
      this.audio.unlockAndStartBgm();
      this.audio.play('match', 1.18);
      if (this.screen === 'playing') {
        this.ui.showToast(t('toastPetMochi'), 1500);
      }
    });

    // Decorative butterfly on title screen
    this.titleButterfly = this.add
      .image(this.scale.width * 0.78, this.scale.height * 0.3, 'trap_butterfly')
      .setScale(0.32)
      .setDepth(18);

    // Keyboard shortcuts
    this.input.keyboard?.on('keydown-SPACE', (ev: KeyboardEvent) => {
      if (this.ui.isModalOpen()) return;
      ev.preventDefault();
      if (this.screen === 'playing') {
        if (this.phase === 'peek') {
          this.skipPeek();
        } else {
          this.triggerBark();
        }
      }
    });

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (this.screen === 'title' && !this.ui.isModalOpen()) {
        this.startNewRun();
      }
    });

    // Resize listener with clean teardown
    this.resizeHandler = (gameSize: Phaser.Structs.Size) => {
      this.layoutScene(gameSize.width, gameSize.height);
    };
    this.scale.on('resize', this.resizeHandler);
    this.events.once('shutdown', () => {
      if (this.resizeHandler) {
        this.scale.off('resize', this.resizeHandler);
      }
    });

    this.layoutScene(this.scale.width, this.scale.height);
    this.ui.showTitle(this.record);
  }

  private ensureCardBackTexture(): void {
    if (this.textures.exists('paw_emblem')) return;
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xc9ad84, 0.55);
    // Main paw pad
    g.fillEllipse(64, 76, 46, 36);
    // Four toe beans
    g.fillCircle(40, 48, 11);
    g.fillCircle(56, 37, 11);
    g.fillCircle(74, 37, 11);
    g.fillCircle(90, 48, 11);
    g.generateTexture('paw_emblem', 128, 128);
    g.destroy();
  }

  private createAmbientPetals(): void {
    this.petals = [];
    const colors = [0xfff6d6, 0xf8d3dc, 0xe8f3d6, 0xfce7b2];
    for (let i = 0; i < 14; i++) {
      const px = Math.random() * Math.max(800, this.scale.width);
      const py = Math.random() * Math.max(600, this.scale.height);
      const gfx = this.add
        .ellipse(px, py, 8 + Math.random() * 6, 5 + Math.random() * 4, colors[i % colors.length], 0.58)
        .setDepth(3);
      this.petals.push({
        gfx,
        vx: 10 + Math.random() * 14,
        vy: 8 + Math.random() * 12,
        wobble: Math.random() * Math.PI * 2,
      });
    }
  }

  // ---------- PUBLIC ACTIONS ----------

  public startNewRun(): void {
    this.audio.unlockAndStartBgm();
    this.audio.play('click');

    this.roundNumber = 1;
    this.score = 0;
    this.streak = 0;
    this.runRoundsCleared = 0;
    this.runRemainingStepsSum = 0;

    if (this.titleButterfly) {
      this.titleButterfly.setVisible(false);
    }

    this.ui.showGameplay();
    this.startRound(1);

    if (!this.record.hasSeenTutorial) {
      this.record.hasSeenTutorial = true;
      void savePlayerRecord(this.record);
      this.ui.showToast(t('toastFirstRound'), 4200);
    }
  }

  public advanceToNextRound(): void {
    this.audio.play('click');
    this.roundNumber += 1;
    this.startRound(this.roundNumber);
  }

  public skipPeek(): void {
    if (this.screen !== 'playing' || this.phase !== 'peek') return;
    this.audio.play('click');
    this.peekRemainingMs = 0;
    this.finishPeekPhase();
  }

  public triggerBark(): void {
    if (this.screen !== 'playing' || this.phase === 'peek') return;
    this.audio.unlockAndStartBgm();
    this.audio.play('bark');

    if (this.activeTrap) {
      const trap = this.activeTrap;
      this.activeTrap = null;
      this.ui.updateBarkLabel(false);

      // Mochi bravely lunges & puffs up toward the visitor with sound-wave rings!
      this.mochi.reactBark(trap.sprite.x, trap.sprite.y);

      // Award Bark Bonus and send visitor fluttering away!
      this.score += 50;
      this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
      this.spawnFloatingText(trap.sprite.x, trap.sprite.y - 24, t('floatWoofBonus'), '#b54c2e');
      this.ui.showToast(t('toastGoodBark'), 1800);

      trap.ring.destroy();
      this.tweens.add({
        targets: trap.sprite,
        x: trap.sprite.x + (Math.random() > 0.5 ? 360 : -360),
        y: -120,
        angle: 28,
        alpha: 0,
        duration: 580,
        ease: 'Back.easeIn',
        onComplete: () => trap.sprite.destroy(),
      });
    } else {
      this.mochi.reactBark();
      const pos = this.mochi.getPosition();
      this.spawnFloatingText(pos.x, pos.y - 78, t('floatWoof'), '#5d8259');
    }
  }

  public getLeaderboardEntries() {
    const liveAvg =
      this.runRoundsCleared > 0
        ? Math.round((this.runRemainingStepsSum / this.runRoundsCleared) * 10) / 10
        : getAverageSteps(this.record);
    return buildDailyLeaderboard(this.record, this.streak, this.score, liveAvg);
  }

  public updateNickname(nickname: string): void {
    this.record.nickname = sanitizeNickname(nickname);
    void savePlayerRecord(this.record);
  }

  public getPublicState(): PublicGameState {
    const pos = this.mochi ? this.mochi.getPosition() : { x: 0, y: 0 };
    return {
      screen: this.screen,
      phase: this.phase,
      round: this.roundNumber,
      score: this.score,
      lives: this.stepsLeft,
      stepsLeft: this.stepsLeft,
      streak: this.streak,
      mode: this.currentConfig?.mode ?? 'pairs',
      setting: this.currentConfig?.setting ?? 'sunny_garden',
      lang: getLang(),
      activeTrapTileId: this.activeTrap ? this.activeTrap.tileId : null,
      player: pos,
    };
  }

  public stepSimulation(seconds: number): void {
    const stepMs = 16.666;
    const totalMs = Math.max(0, seconds * 1000);
    let elapsed = 0;
    while (elapsed < totalMs) {
      const dt = Math.min(stepMs, totalMs - elapsed);
      this.tickLogic(dt);
      elapsed += dt;
    }
  }

  // ---------- ROUND LIFECYCLE ----------

  private startRound(roundNum: number): void {
    this.clearBoard();

    const config = generateRoundConfig(roundNum);
    this.currentConfig = config;
    this.screen = 'playing';
    this.phase = 'peek';
    this.stepsLeft = config.patienceSteps;
    this.firstFlippedTile = null;
    this.nextTrailExpected = 1;
    this.foundShoppingItems.clear();
    this.flipsSinceBreeze = 0;
    this.matchedPairsCount = 0;
    this.totalPairsCount =
      config.mode === 'pairs'
        ? Math.floor(config.tiles.filter((t) => !t.isDecoy && !t.isGolden).length / 2)
        : 0;
    this.peekRemainingMs = config.peekDurationMs;
    this.trapCountdownMs = config.trapIntervalMs;

    // Switch cozy watercolor setting
    this.bgImage.setTexture(config.bgKey);
    this.boardMat.setVisible(true);

    // Build tile visuals
    this.buildTiles(config);
    this.layoutScene(this.scale.width, this.scale.height);
    this.mochi.resetForRound();

    // Update UI
    this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
    this.ui.updateRoundBanner(config, this.foundShoppingItems);
    this.ui.setPeekState(true);
    this.ui.updateBarkLabel(false);

    // Reveal all tiles during Peek phase
    for (const tv of this.tiles) {
      this.setTileFace(tv, true, false);
    }

    if (config.twists.includes('mirror')) {
      this.ui.showToast(t('toastMirrorPeek'), 2600);
    } else if (config.mode === 'trail') {
      this.ui.showToast(formatTrailPeekToast(config.trailLength), 2400);
    } else if (config.mode === 'shopping') {
      this.ui.showToast(t('toastShoppingPeek'), 2400);
    } else {
      this.ui.showToast(t('toastPairsPeek'), 2200);
    }
  }

  private clearBoard(): void {
    for (const tv of this.tiles) {
      tv.container.destroy();
    }
    this.tiles = [];
    if (this.activeTrap) {
      this.activeTrap.sprite.destroy();
      this.activeTrap.ring.destroy();
      this.activeTrap = null;
    }
    this.resolveAction = null;
    this.resolveDelayMs = 0;
  }

  private buildTiles(config: RoundConfig): void {
    for (const spec of config.tiles) {
      const container = this.add.container(0, 0).setDepth(15);

      const shadow = this.add.graphics();
      const cardBg = this.add.graphics();
      const backArt = this.add.image(0, 0, 'paw_emblem').setOrigin(0.5);
      const icon = this.add.image(0, 0, spec.itemKey).setOrigin(0.5).setVisible(false);

      const badgeBg = this.add.graphics().setVisible(false);
      const badgeText = this.add
        .text(0, 0, spec.trailIndex > 0 ? String(spec.trailIndex) : '', {
          fontFamily: 'Spectral, Georgia, serif',
          fontSize: '22px',
          fontStyle: 'bold',
          color: '#fffdf8',
        })
        .setOrigin(0.5)
        .setVisible(false);

      const checkMark = this.add
        .text(0, 0, '✓', {
          fontFamily: 'VarelaRound, sans-serif',
          fontSize: '24px',
          fontStyle: 'bold',
          color: '#436140',
        })
        .setOrigin(0.5)
        .setVisible(false);

      container.add([shadow, cardBg, backArt, icon, badgeBg, badgeText, checkMark]);

      const tv: TileVisual = {
        spec,
        container,
        shadow,
        cardBg,
        backArt,
        icon,
        badgeBg,
        badgeText,
        checkMark,
        isFaceUp: false,
        isSolved: false,
        isGoldenClaimed: false,
        baseX: 0,
        baseY: 0,
        size: 100,
      };

      container.setInteractive(
        new Phaser.Geom.Rectangle(-50, -50, 100, 100),
        Phaser.Geom.Rectangle.Contains,
      );
      container.on('pointerdown', () => this.onTileTapped(tv));
      this.tiles.push(tv);
    }
  }

  private finishPeekPhase(): void {
    if (this.phase !== 'peek' || !this.currentConfig) return;
    this.phase = 'active';
    this.ui.setPeekState(false);

    // Flip all tiles face-down
    for (const tv of this.tiles) {
      this.setTileFace(tv, false, true);
    }

    // Mirror Twist: gracefully mirror columns left-to-right so players track the spatial flip!
    if (this.currentConfig.twists.includes('mirror')) {
      const cols = this.currentConfig.cols;
      for (const tv of this.tiles) {
        tv.spec.col = cols - 1 - tv.spec.col;
      }
      this.layoutBoardTiles(true);
      this.audio.play('swoop', 1.15);
      this.ui.showToast(t('toastMirrorFlipped'), 2300);
    }
  }

  // ---------- TILE INTERACTION ----------

  private onTileTapped(tv: TileVisual): void {
    if (this.screen !== 'playing' || this.phase !== 'active') return;
    if (this.ui.isModalOpen()) return;
    if (tv.isFaceUp || tv.isSolved) return;

    this.audio.unlockAndStartBgm();

    // Check if guarded by a swooping bird or butterfly
    if (this.activeTrap && this.activeTrap.tileId === tv.spec.id) {
      this.audio.play('miss', 1.1);
      this.mochi.reactConfused(false);
      this.spawnFloatingText(tv.baseX, tv.baseY - tv.size * 0.45, t('floatPressBark'), '#b54c2e');
      this.tweens.add({
        targets: this.activeTrap.sprite,
        angle: { from: -12, to: 12 },
        duration: 90,
        yoyo: true,
        repeat: 2,
      });
      return;
    }

    // Spend 1 patience step
    this.stepsLeft = Math.max(0, this.stepsLeft - 1);
    this.flipsSinceBreeze += 1;
    this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);

    // Send Mochi trotting eagerly right up beside the tile to sniff!
    this.mochi.onTileTapped(tv.baseX, tv.baseY, tv.size);

    // Flip tile face-up
    this.audio.play('flip');
    this.setTileFace(tv, true, true);

    const config = this.currentConfig!;

    // 1. Handle Decoy Sock (costs 1 extra patience step!)
    if (tv.spec.isDecoy) {
      this.audio.play('decoy');
      this.stepsLeft = Math.max(0, this.stepsLeft - 1);
      this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
      this.mochi.reactConfused(true);
      this.spawnFloatingText(tv.baseX, tv.baseY - 26, t('floatDecoy'), '#8a321a');
      this.ui.showToast(t('toastDecoySock'), 1900);

      // Flip decoy back down after a short moment (and any first pair card if open)
      this.phase = 'resolving';
      this.resolveDelayMs = 820;
      this.resolveAction = () => {
        this.setTileFace(tv, false, true);
        if (this.firstFlippedTile && !this.firstFlippedTile.isSolved) {
          this.setTileFace(this.firstFlippedTile, false, true);
          this.firstFlippedTile = null;
        }
        this.phase = 'active';
        this.checkPostFlipEvents();
      };
      return;
    }

    // 2. Handle standalone Golden Treat bonus (outside trail finale)
    if (tv.spec.isGolden && !tv.isGoldenClaimed && tv.spec.trailIndex === 0) {
      tv.isGoldenClaimed = true;
      tv.isSolved = true;
      this.redrawTileCard(tv);
      this.audio.play('golden');
      this.mochi.reactHappy(true);
      this.score += 150;
      this.stepsLeft += 2;
      this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
      this.spawnFloatingText(tv.baseX, tv.baseY - 26, t('floatGolden'), '#b57b10');
      this.checkPostFlipEvents();
      return;
    }

    // 3. Mode-specific logic
    if (config.mode === 'pairs') {
      this.handlePairsFlip(tv);
    } else if (config.mode === 'trail') {
      this.handleTrailFlip(tv);
    } else {
      this.handleShoppingFlip(tv);
    }
  }

  private handlePairsFlip(tv: TileVisual): void {
    if (!this.firstFlippedTile) {
      this.firstFlippedTile = tv;
      this.checkOutOfStepsOnly();
      return;
    }

    const first = this.firstFlippedTile;
    this.firstFlippedTile = null;

    if (first.spec.itemKey === tv.spec.itemKey) {
      // Match!
      first.isSolved = true;
      tv.isSolved = true;
      this.redrawTileCard(first);
      this.redrawTileCard(tv);
      this.matchedPairsCount += 1;
      const pts = 60 + (this.currentConfig?.difficultyTier ?? 1) * 15;
      this.score += pts;
      this.audio.play('match');
      this.mochi.reactHappy(false);
      this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
      this.spawnFloatingText(tv.baseX, tv.baseY - 24, formatMatchFloat(pts), '#436140');

      if (this.matchedPairsCount >= this.totalPairsCount) {
        this.handleRoundWin();
      } else {
        this.checkPostFlipEvents();
      }
    } else {
      // Mismatch — gently flip both back down & show Mochi's curious head tilt
      this.audio.play('miss');
      this.mochi.reactConfused(false);
      this.phase = 'resolving';
      this.resolveDelayMs = 760;
      this.resolveAction = () => {
        this.setTileFace(first, false, true);
        this.setTileFace(tv, false, true);
        this.phase = 'active';
        this.checkPostFlipEvents();
      };
    }
  }

  private handleTrailFlip(tv: TileVisual): void {
    const config = this.currentConfig!;
    if (tv.spec.trailIndex === this.nextTrailExpected) {
      tv.isSolved = true;
      this.redrawTileCard(tv);
      this.nextTrailExpected += 1;
      const pts = 70 + config.difficultyTier * 15;
      this.score += pts;
      const isFinale = tv.spec.trailIndex === config.trailLength;
      this.audio.play(isFinale ? 'golden' : 'match', 0.95 + tv.spec.trailIndex * 0.05);
      this.mochi.reactHappy(isFinale);
      this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
      this.spawnFloatingText(tv.baseX, tv.baseY - 24, formatTrailHitFloat(tv.spec.trailIndex, pts), '#436140');

      if (this.nextTrailExpected > config.trailLength) {
        this.handleRoundWin();
      } else {
        this.checkPostFlipEvents();
      }
    } else {
      this.audio.play('miss');
      this.mochi.reactConfused(false);
      this.spawnFloatingText(tv.baseX, tv.baseY - 24, formatTrailNeedFloat(this.nextTrailExpected), '#8a321a');
      this.phase = 'resolving';
      this.resolveDelayMs = 700;
      this.resolveAction = () => {
        this.setTileFace(tv, false, true);
        this.phase = 'active';
        this.checkPostFlipEvents();
      };
    }
  }

  private handleShoppingFlip(tv: TileVisual): void {
    const config = this.currentConfig!;
    if (tv.spec.isShoppingTarget && !this.foundShoppingItems.has(tv.spec.itemKey)) {
      tv.isSolved = true;
      this.foundShoppingItems.add(tv.spec.itemKey);
      this.redrawTileCard(tv);
      const pts = 85 + config.difficultyTier * 15;
      this.score += pts;
      this.audio.play('match');
      this.mochi.reactHappy(false);
      this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
      this.ui.updateRoundBanner(config, this.foundShoppingItems);
      this.spawnFloatingText(tv.baseX, tv.baseY - 24, formatFoundItemFloat(tv.spec.itemKey, pts), '#436140');

      if (this.foundShoppingItems.size >= config.shoppingTargets.length) {
        this.handleRoundWin();
      } else {
        this.checkPostFlipEvents();
      }
    } else {
      this.audio.play('miss');
      this.mochi.reactConfused(false);
      this.spawnFloatingText(tv.baseX, tv.baseY - 24, t('floatNotOnList'), '#8a321a');
      this.phase = 'resolving';
      this.resolveDelayMs = 680;
      this.resolveAction = () => {
        this.setTileFace(tv, false, true);
        this.phase = 'active';
        this.checkPostFlipEvents();
      };
    }
  }

  private checkOutOfStepsOnly(): void {
    if (this.stepsLeft <= 0) {
      this.handleGameOver();
    }
  }

  private checkPostFlipEvents(): void {
    if (this.stepsLeft <= 0) {
      this.handleGameOver();
      return;
    }

    // Breeze Twist: every 4 flips, gently swap two face-down unsolved tiles!
    if (
      this.currentConfig?.twists.includes('breeze') &&
      this.flipsSinceBreeze >= 4 &&
      !this.firstFlippedTile
    ) {
      this.flipsSinceBreeze = 0;
      this.triggerBreezeSwap();
    }
  }

  private triggerBreezeSwap(): void {
    const candidates = this.tiles.filter(
      (t) => !t.isFaceUp && !t.isSolved && (!this.activeTrap || this.activeTrap.tileId !== t.spec.id),
    );
    if (candidates.length < 2) return;

    const idxA = Math.floor(Math.random() * candidates.length);
    let idxB = Math.floor(Math.random() * (candidates.length - 1));
    if (idxB >= idxA) idxB += 1;

    const a = candidates[idxA];
    const b = candidates[idxB];

    const tmpRow = a.spec.row;
    const tmpCol = a.spec.col;
    a.spec.row = b.spec.row;
    a.spec.col = b.spec.col;
    b.spec.row = tmpRow;
    b.spec.col = tmpCol;

    this.layoutBoardTiles(true);
    this.audio.play('swoop', 1.25);
    this.ui.showToast(t('toastBreezeSwap'), 2100);
  }

  private handleRoundWin(): void {
    const config = this.currentConfig!;
    this.screen = 'round_clear';
    this.phase = 'idle';

    // Clear any remaining trap
    if (this.activeTrap) {
      this.activeTrap.sprite.destroy();
      this.activeTrap.ring.destroy();
      this.activeTrap = null;
      this.ui.updateBarkLabel(false);
    }

    this.streak += 1;
    this.runRoundsCleared += 1;
    this.runRemainingStepsSum += this.stepsLeft;

    const roundPoints =
      100 * config.difficultyTier + this.stepsLeft * 35 + this.streak * 50;
    this.score += roundPoints;

    // Update persistent lifetime records
    this.record.bestStreak = Math.max(this.record.bestStreak, this.streak);
    this.record.bestScore = Math.max(this.record.bestScore, this.score);
    this.record.totalRoundsCleared += 1;
    this.record.totalRemainingSteps += this.stepsLeft;
    void savePlayerRecord(this.record);

    this.audio.play('win');
    // Joyful victory zoomies around the board!
    this.mochi.reactVictoryZoomies();
    this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);

    this.time.delayedCall(750, () => {
      if (this.screen === 'round_clear') {
        this.ui.showRoundClear({
          roundNumber: this.roundNumber,
          roundPoints,
          remainingSteps: this.stepsLeft,
          streak: this.streak,
          totalScore: this.score,
          setting: config.setting,
          settingLabel: config.settingLabel,
        });
      }
    });
  }

  private handleGameOver(): void {
    this.screen = 'gameover';
    this.phase = 'idle';
    if (this.activeTrap) {
      this.activeTrap.sprite.destroy();
      this.activeTrap.ring.destroy();
      this.activeTrap = null;
      this.ui.updateBarkLabel(false);
    }

    this.record.bestStreak = Math.max(this.record.bestStreak, this.streak);
    this.record.bestScore = Math.max(this.record.bestScore, this.score);
    void savePlayerRecord(this.record);

    const avgSteps =
      this.runRoundsCleared > 0
        ? Math.round((this.runRemainingStepsSum / this.runRoundsCleared) * 10) / 10
        : 0;

    this.audio.play('miss', 0.8);
    this.mochi.reactSleepy();
    this.ui.showGameOver({
      roundNumber: this.roundNumber,
      finalScore: this.score,
      runStreak: this.streak,
      avgRemainingSteps: avgSteps,
      bestStreak: this.record.bestStreak,
    });
  }

  // ---------- SWOOPING TRAPS ----------

  private spawnTrap(): void {
    if (this.activeTrap || this.screen !== 'playing' || this.phase !== 'active') return;
    const candidates = this.tiles.filter((t) => !t.isFaceUp && !t.isSolved);
    if (candidates.length === 0) return;

    const target = candidates[Math.floor(Math.random() * candidates.length)];
    const kind: 'trap_bird' | 'trap_butterfly' =
      Math.random() > 0.5 ? 'trap_bird' : 'trap_butterfly';

    const startX = Math.random() > 0.5 ? -80 : this.scale.width + 80;
    const startY = -60;

    const ring = this.add.graphics().setDepth(28);
    ring.lineStyle(4, 0xc86446, 0.9);
    ring.strokeRoundedRect(
      target.baseX - target.size * 0.5,
      target.baseY - target.size * 0.5,
      target.size,
      target.size,
      14,
    );

    const sprite = this.add
      .image(startX, startY, kind)
      .setDepth(32)
      .setScale((target.size * 0.72) / 256);

    this.activeTrap = {
      tileId: target.spec.id,
      sprite,
      ring,
      kind,
      bobPhase: 0,
    };

    this.audio.play('swoop');
    this.ui.updateBarkLabel(true);
    this.ui.showToast(
      kind === 'trap_bird' ? t('toastBirdTrap') : t('toastButterflyTrap'),
      2600,
    );

    this.tweens.add({
      targets: sprite,
      x: target.baseX,
      y: target.baseY - target.size * 0.08,
      duration: 580,
      ease: 'Cubic.easeOut',
    });
  }

  // ---------- VISUAL HELPERS ----------

  private setTileFace(tv: TileVisual, faceUp: boolean, animated: boolean): void {
    tv.isFaceUp = faceUp;
    const applyVisuals = () => {
      tv.backArt.setVisible(!faceUp);
      tv.icon.setVisible(faceUp);
      const showTrailBadge = faceUp && tv.spec.trailIndex > 0;
      tv.badgeBg.setVisible(showTrailBadge);
      tv.badgeText.setVisible(showTrailBadge);
      this.redrawTileCard(tv);
    };

    if (!animated) {
      applyVisuals();
      return;
    }

    this.tweens.add({
      targets: tv.container,
      scaleX: 0.05,
      duration: 110,
      ease: 'Quad.easeIn',
      onComplete: () => {
        applyVisuals();
        this.tweens.add({
          targets: tv.container,
          scaleX: 1,
          duration: 130,
          ease: 'Quad.easeOut',
        });
      },
    });
  }

  private redrawTileCard(tv: TileVisual): void {
    const s = tv.size;
    const half = s / 2;
    const radius = Math.max(10, Math.round(s * 0.14));

    tv.shadow.clear();
    tv.shadow.fillStyle(0x3c2a1e, 0.2);
    tv.shadow.fillRoundedRect(-half + 3, -half + 5, s, s, radius);

    tv.cardBg.clear();
    if (tv.isSolved) {
      tv.cardBg.fillStyle(0xe6f2e2, 0.96);
      tv.cardBg.lineStyle(3, 0x5d8259, 1);
    } else if (tv.isFaceUp) {
      const fill = tv.spec.isGolden ? 0xfff3c4 : tv.spec.isDecoy ? 0xf2e8f5 : 0xfffaf0;
      const border = tv.spec.isGolden ? 0xd89b2d : tv.spec.isDecoy ? 0x8e6b9e : 0xc9b08a;
      tv.cardBg.fillStyle(fill, 0.98);
      tv.cardBg.lineStyle(3, border, 1);
    } else {
      // Cozy cream watercolor card back
      tv.cardBg.fillStyle(0xf6ead0, 0.97);
      tv.cardBg.lineStyle(3, 0xb89668, 1);
    }
    tv.cardBg.fillRoundedRect(-half, -half, s, s, radius);
    tv.cardBg.strokeRoundedRect(-half, -half, s, s, radius);

    // Subtle inner stitched border on face-down cards
    if (!tv.isFaceUp) {
      tv.cardBg.lineStyle(1.5, 0xd4bb94, 0.75);
      tv.cardBg.strokeRoundedRect(-half + 6, -half + 6, s - 12, s - 12, Math.max(6, radius - 4));
    }

    tv.checkMark.setVisible(tv.isSolved);
    tv.checkMark.setPosition(half - 16, -half + 16);

    if (tv.spec.trailIndex > 0) {
      const br = Math.max(13, Math.round(s * 0.16));
      tv.badgeBg.clear();
      tv.badgeBg.fillStyle(0xc86446, 0.95);
      tv.badgeBg.lineStyle(2, 0xfffaf0, 1);
      tv.badgeBg.fillCircle(-half + br + 4, -half + br + 4, br);
      tv.badgeBg.strokeCircle(-half + br + 4, -half + br + 4, br);
      tv.badgeText.setPosition(-half + br + 4, -half + br + 4);
      tv.badgeText.setFontSize(`${Math.max(15, Math.round(s * 0.22))}px`);
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: 'VarelaRound, PingFang SC, Microsoft YaHei, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color,
        stroke: '#fffaf0',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(60);

    this.tweens.add({
      targets: label,
      y: y - 42,
      alpha: 0,
      duration: 1050,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  // ---------- RESPONSIVE LAYOUT ----------

  private layoutScene(width: number, height: number): void {
    if (!this.bgImage) return;

    // Cover-scale background smoothly with zero letterboxing
    const bgScale = Math.max(width / 2048, height / 1024);
    this.bgImage.setPosition(width / 2, height / 2).setScale(bgScale);

    const isPortrait = height > width;
    const isShort = height < 460;
    const bottomSafe = isShort ? 62 : 84;

    this.mochiBaseScale = Phaser.Math.Clamp(Math.min(width, height) / 1380, 0.23, 0.42);

    if (this.currentConfig && this.tiles.length > 0) {
      this.layoutBoardTiles(false);
    } else {
      // Showcase Mochi patrolling the sunny garden below-left on title screen
      this.mochiHomeX = isPortrait ? Math.max(58, width * 0.16) : width * 0.15;
      this.mochiHomeY = isPortrait ? height - bottomSafe - 6 : height * 0.86;
      this.mochi.setLayout(width, height, this.mochiHomeX, this.mochiHomeY, this.mochiBaseScale, null, true);
    }
  }

  private layoutBoardTiles(animate: boolean): void {
    const config = this.currentConfig;
    if (!config) return;

    const width = this.scale.width;
    const height = this.scale.height;
    const isPortrait = height > width;
    const isShort = height < 460;

    const topSafe = isShort ? 72 : isPortrait ? 142 : 108;
    const bottomSafe = isShort ? 66 : isPortrait ? 124 : 86;
    const sideSafe = isPortrait ? 16 : 28;

    // Keep board centered on desktop with room for Mochi to patrol beside its edges
    const mochiSideRoom = isPortrait ? 0 : Math.min(175, width * 0.16);
    const availW = Math.max(220, width - sideSafe * 2 - mochiSideRoom);
    const availH = Math.max(180, height - topSafe - bottomSafe);

    const gap = Math.max(8, Math.min(16, Math.round(Math.min(availW, availH) * 0.03)));
    const tileW = (availW - gap * (config.cols - 1)) / config.cols;
    const tileH = (availH - gap * (config.rows - 1)) / config.rows;
    const tileSize = Math.floor(Math.min(tileW, tileH, 136));

    const boardW = config.cols * tileSize + (config.cols - 1) * gap;
    const boardH = config.rows * tileSize + (config.rows - 1) * gap;

    // Center the board cleanly, nudging right only if needed so Mochi never clips off the left edge
    const desiredOriginX = (width - boardW) / 2;
    const minOriginX = isPortrait ? sideSafe : Math.max(sideSafe, mochiSideRoom + 12);
    const originX = Math.max(minOriginX, desiredOriginX);
    const originY = topSafe + (availH - boardH) / 2;

    // Seat Mochi's home spot cozily beside the left edge of the board on landscape, or bottom-left on portrait
    if (isPortrait) {
      this.mochiHomeX = Math.max(54, width * 0.14);
      this.mochiHomeY = height - 20;
    } else {
      this.mochiHomeX = Math.max(76, originX - Math.min(104, mochiSideRoom * 0.56));
      this.mochiHomeY = originY + boardH * 0.68;
    }

    const bounds: BoardBounds = { x: originX, y: originY, width: boardW, height: boardH };
    this.mochi.setLayout(width, height, this.mochiHomeX, this.mochiHomeY, this.mochiBaseScale, bounds, false);

    // Draw warm translucent parchment mat behind the grid
    const pad = 14;
    this.boardMat.clear();
    this.boardMat.fillStyle(0xfdf6e7, 0.54);
    this.boardMat.lineStyle(2.5, 0xc9b08a, 0.82);
    this.boardMat.fillRoundedRect(originX - pad, originY - pad, boardW + pad * 2, boardH + pad * 2, 22);
    this.boardMat.strokeRoundedRect(originX - pad, originY - pad, boardW + pad * 2, boardH + pad * 2, 22);

    for (const tv of this.tiles) {
      const tx = originX + tv.spec.col * (tileSize + gap) + tileSize / 2;
      const ty = originY + tv.spec.row * (tileSize + gap) + tileSize / 2;
      tv.baseX = tx;
      tv.baseY = ty;
      tv.size = tileSize;

      tv.backArt.setScale((tileSize * 0.56) / 128);
      tv.icon.setScale((tileSize * 0.72) / 256);
      // Bone biscuit artwork sits slightly below vertical center in its 256x256 texture
      tv.icon.setY(tv.spec.itemKey === 'item_bone' ? -tileSize * 0.12 : 0);

      // Update hit area cleanly
      const hitRect = tv.container.input?.hitArea as Phaser.Geom.Rectangle | undefined;
      if (hitRect) {
        hitRect.setTo(-tileSize / 2, -tileSize / 2, tileSize, tileSize);
      }

      this.redrawTileCard(tv);

      if (animate) {
        this.tweens.add({
          targets: tv.container,
          x: tx,
          y: ty,
          duration: 420,
          ease: 'Cubic.easeInOut',
        });
      } else {
        tv.container.setPosition(tx, ty);
      }

      // Sync active trap if attached to this tile
      if (this.activeTrap && this.activeTrap.tileId === tv.spec.id) {
        this.activeTrap.sprite.setPosition(tx, ty - tileSize * 0.08).setScale((tileSize * 0.72) / 256);
        this.activeTrap.ring.clear();
        this.activeTrap.ring.lineStyle(4, 0xc86446, 0.9);
        this.activeTrap.ring.strokeRoundedRect(tx - tileSize / 2, ty - tileSize / 2, tileSize, tileSize, 14);
      }
    }
  }

  // ---------- FRAME UPDATE ----------

  public update(_time: number, delta: number): void {
    const dt = Math.min(delta, 100);
    this.tickLogic(dt);
    this.pollHardwareGamepad();
  }

  private tickLogic(dt: number): void {
    // 1. Ambient floating petals
    const w = this.scale.width;
    const h = this.scale.height;
    for (const p of this.petals) {
      p.wobble += dt * 0.0022;
      p.gfx.x += (p.vx + Math.sin(p.wobble) * 10) * (dt / 1000);
      p.gfx.y += p.vy * (dt / 1000);
      p.gfx.rotation += dt * 0.0008;
      if (p.gfx.x > w + 20) p.gfx.x = -20;
      if (p.gfx.y > h + 20) {
        p.gfx.y = -20;
        p.gfx.x = Math.random() * w;
      }
    }

    // 2. Decorative butterfly on title screen
    if (this.titleButterfly && this.titleButterfly.visible) {
      this.butterflyTime += dt * 0.002;
      this.titleButterfly.x = w * 0.8 + Math.sin(this.butterflyTime * 0.7) * 55;
      this.titleButterfly.y = h * 0.26 + Math.cos(this.butterflyTime * 1.1) * 28;
      this.titleButterfly.rotation = Math.sin(this.butterflyTime * 1.4) * 0.16;
    }

    // 3. Lively Shih Tzu companion update (idle, patrol, sniffing, emotions, zoomies!)
    if (this.mochi) {
      this.mochi.update(dt);
    }

    // 4. Active trap gentle hover bob
    if (this.activeTrap) {
      this.activeTrap.bobPhase += dt * 0.006;
      this.activeTrap.sprite.angle = Math.sin(this.activeTrap.bobPhase) * 6;
    }

    // Pause gameplay timers while an overlay modal (How-To-Play / Leaderboard) is open
    if (this.screen !== 'playing' || this.ui.isModalOpen()) return;

    // 5. Peek countdown
    if (this.phase === 'peek') {
      this.peekRemainingMs -= dt;
      if (this.peekRemainingMs <= 0) {
        this.finishPeekPhase();
      }
      return;
    }

    // 6. Mismatch resolve delay
    if (this.phase === 'resolving') {
      this.resolveDelayMs -= dt;
      if (this.resolveDelayMs <= 0 && this.resolveAction) {
        const fn = this.resolveAction;
        this.resolveAction = null;
        fn();
      }
      return;
    }

    // 7. Swooping bird / butterfly trap countdown
    if (this.phase === 'active' && this.currentConfig?.twists.includes('traps') && !this.activeTrap) {
      this.trapCountdownMs -= dt;
      if (this.trapCountdownMs <= 0) {
        this.trapCountdownMs = this.currentConfig.trapIntervalMs;
        this.spawnTrap();
      }
    }
  }

  private pollHardwareGamepad(): void {
    const pads = navigator.getGamepads?.();
    if (!pads) return;
    for (const pad of pads) {
      if (!pad) continue;
      const barkPressed = Boolean(pad.buttons[0]?.pressed || pad.buttons[2]?.pressed);
      if (barkPressed && !this.gamepadBarkWasDown) {
        if (this.screen === 'title' && !this.ui.isModalOpen()) {
          this.startNewRun();
        } else if (this.screen === 'playing') {
          this.triggerBark();
        }
      }
      this.gamepadBarkWasDown = barkPressed;
      break;
    }
  }
}
