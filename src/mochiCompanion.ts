import Phaser from 'phaser';

export interface BoardBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

type MochiState =
  | 'idle'
  | 'patrol'
  | 'trot_to_tile'
  | 'sniffing'
  | 'happy'
  | 'confused'
  | 'barking'
  | 'zoomies'
  | 'nap';

/**
 * Lively, expressive Shih Tzu companion ("Mochi") controller.
 * Drives breathing, tail-wagging, head-tilts, perimeter patrolling,
 * eager tile-sniffing runs, emotional particle bursts, bark lunges,
 * victory zoomies, and interactive petting.
 *
 * All timing runs through `update(dtMs)` so deterministic `sim(seconds)` works cleanly.
 */
export class MochiCompanion {
  private scene: Phaser.Scene;
  private sprite: Phaser.GameObjects.Sprite;
  private shadow: Phaser.GameObjects.Ellipse;
  private onPetCallback?: () => void;

  // Position & sizing
  private x = 140;
  private groundY = 420;
  private homeX = 140;
  private homeY = 420;
  private baseScale = 0.34;
  private hopOffsetY = 0;

  // Board / viewport bounds for smart patrolling & zoomies
  private viewportW = 1280;
  private viewportH = 720;
  private boardBounds: BoardBounds | null = null;
  private isTitleMode = true;

  // State machine
  private state: MochiState = 'idle';
  private stateTimeMs = 0;
  private stateDurationMs = 0;
  private totalTimeMs = 0;

  // Movement target
  private startX = 140;
  private startY = 420;
  private targetX = 140;
  private targetY = 420;
  private moveDurationMs = 700;
  private moveElapsedMs = 0;
  private facingRight = true;
  private afterMoveState: MochiState = 'idle';
  private sniffFocusX = 0;

  // Idle timers
  private patrolCooldownMs = 900;
  private wagTimerMs = 600;
  private dustCooldownMs = 0;
  private sleepyCooldownMs = 0;

  // Zoomies waypoints
  private zoomieWaypoints: Array<{ x: number; y: number }> = [];
  private zoomieIndex = 0;

  // Emotion flags
  private isDecoyReaction = false;
  private isBigHappy = false;

  constructor(scene: Phaser.Scene, onPet?: () => void) {
    this.scene = scene;
    this.onPetCallback = onPet;

    this.shadow = scene.add.ellipse(0, 0, 90, 26, 0x3c2a1e, 0.22).setDepth(39);
    this.sprite = scene.add.sprite(0, 0, 'shih_tzu', 0).setOrigin(0.5, 0.86).setDepth(42);

    // Let players pet Mochi directly for joyful emotional feedback!
    this.sprite.setInteractive({ useHandCursor: true });
    this.sprite.on('pointerdown', (_ptr: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.reactPetted();
      this.onPetCallback?.();
    });
  }

  public getPosition(): { x: number; y: number } {
    return { x: Math.round(this.x), y: Math.round(this.groundY - this.hopOffsetY) };
  }

  public setLayout(
    viewportW: number,
    viewportH: number,
    homeX: number,
    homeY: number,
    baseScale: number,
    boardBounds: BoardBounds | null,
    isTitleMode: boolean,
  ): void {
    const firstPlace = this.totalTimeMs === 0;
    this.viewportW = viewportW;
    this.viewportH = viewportH;
    this.homeX = homeX;
    this.homeY = homeY;
    this.baseScale = baseScale;
    this.boardBounds = boardBounds;
    this.isTitleMode = isTitleMode;

    if (firstPlace || this.state === 'nap') {
      this.x = homeX;
      this.groundY = homeY;
      this.targetX = homeX;
      this.targetY = homeY;
    } else {
      // Keep Mochi smoothly within the new viewport bounds
      const marginX = Math.max(46, 130 * baseScale);
      const marginTop = 100;
      const marginBot = 28;
      this.x = Phaser.Math.Clamp(this.x, marginX, Math.max(marginX, viewportW - marginX));
      this.groundY = Phaser.Math.Clamp(this.groundY, marginTop, Math.max(marginTop, viewportH - marginBot));
    }

    this.applyVisuals(1, 1, 0);
  }

  public resetForRound(): void {
    this.state = 'idle';
    this.stateTimeMs = 0;
    this.hopOffsetY = 0;
    this.patrolCooldownMs = 1500;
    this.facingRight = this.boardBounds ? this.x < this.boardBounds.x + this.boardBounds.width / 2 : true;
    // Gently trot to home if far away from board
    const dist = Phaser.Math.Distance.Between(this.x, this.groundY, this.homeX, this.homeY);
    if (dist > 60) {
      this.beginMove(this.homeX, this.homeY, 'idle', 420);
    }
  }

  /**
   * When the player taps a tile, Mochi eagerly trots/hops right up beside it and sniffs!
   */
  public onTileTapped(tileX: number, tileY: number, tileSize: number): void {
    const spot = this.pickStandOffSpot(tileX, tileY, tileSize);
    this.sniffFocusX = tileX;
    this.beginMove(spot.x, spot.y, 'sniffing', 360);
    this.state = 'trot_to_tile';
    this.spawnPawDust(this.x, this.groundY);
  }

  /**
   * Match, trail step, golden treat, or petting!
   */
  public reactHappy(isBig = false): void {
    this.state = 'happy';
    this.stateTimeMs = 0;
    this.stateDurationMs = isBig ? 1150 : 820;
    this.isBigHappy = isBig;
    this.patrolCooldownMs = 3400;
    this.spawnEmotionBurst('happy', isBig ? 6 : 4);
  }

  /**
   * Direct click/tap on Mochi!
   */
  public reactPetted(): void {
    if (this.state === 'zoomies') return;
    this.state = 'happy';
    this.stateTimeMs = 0;
    this.stateDurationMs = 900;
    this.isBigHappy = true;
    this.patrolCooldownMs = 3000;
    this.spawnEmotionBurst('pet', 5);
  }

  /**
   * Mismatch or Decoy Sock sneeze!
   */
  public reactConfused(isDecoy: boolean): void {
    this.state = 'confused';
    this.stateTimeMs = 0;
    this.stateDurationMs = isDecoy ? 950 : 780;
    this.isDecoyReaction = isDecoy;
    this.patrolCooldownMs = 3200;

    if (isDecoy) {
      // Little comedic recoil hop backwards on sneeze!
      const recoilDir = this.facingRight ? -1 : 1;
      const marginX = Math.max(46, 120 * this.baseScale);
      this.x = Phaser.Math.Clamp(this.x + recoilDir * 18, marginX, this.viewportW - marginX);
      this.spawnEmotionBurst('decoy', 4);
    } else {
      this.spawnEmotionBurst('miss', 2);
    }
  }

  /**
   * Brave bark with puff-up bounce & watercolor sound-wave rings!
   */
  public reactBark(trapX?: number, trapY?: number): void {
    if (trapX !== undefined && trapY !== undefined) {
      this.facingRight = trapX >= this.x;
      // Lunge bravely a short hop toward the swooping visitor
      const dx = trapX - this.x;
      const dy = trapY - this.groundY;
      const dist = Math.hypot(dx, dy) || 1;
      const lunge = Math.min(54, dist * 0.3);
      const marginX = Math.max(46, 120 * this.baseScale);
      this.x = Phaser.Math.Clamp(this.x + (dx / dist) * lunge, marginX, this.viewportW - marginX);
      this.groundY = Phaser.Math.Clamp(this.groundY + (dy / dist) * lunge * 0.6, 110, this.viewportH - 36);
    }

    this.state = 'barking';
    this.stateTimeMs = 0;
    this.stateDurationMs = 700;
    this.patrolCooldownMs = 3200;

    // Expanding watercolor bark sound-wave rings from Mochi's snout
    const snoutX = this.x + (this.facingRight ? 26 : -26) * (this.baseScale / 0.34);
    const snoutY = this.groundY - 46 * (this.baseScale / 0.34);
    for (let i = 0; i < 2; i++) {
      const ring = this.scene.add.circle(snoutX, snoutY, 20, 0xd89b2d, 0).setDepth(45);
      ring.setStrokeStyle(4, 0xc86446, 0.85);
      this.scene.tweens.add({
        targets: ring,
        radius: 165 + i * 52,
        alpha: 0,
        delay: i * 90,
        duration: 450,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });
    }

    // Brave exclamation mark above head
    this.spawnEmotionIcon('!', '#c86446', -10);
  }

  /**
   * Joyful victory zoomies around the perimeter of the board!
   */
  public reactVictoryZoomies(): void {
    this.zoomieWaypoints = this.buildPerimeterWaypoints(true);
    if (this.zoomieWaypoints.length < 2) {
      this.reactHappy(true);
      return;
    }
    this.zoomieIndex = 0;
    this.state = 'zoomies';
    this.stateTimeMs = 0;
    this.stateDurationMs = 4200;
    const first = this.zoomieWaypoints[0];
    this.startX = this.x;
    this.startY = this.groundY;
    this.targetX = first.x;
    this.targetY = first.y;
    this.moveElapsedMs = 0;
    this.moveDurationMs = 380;
    this.facingRight = this.targetX >= this.x;
    this.spawnEmotionBurst('happy', 6);
  }

  /**
   * Cozy sleepy nap on game over.
   */
  public reactSleepy(): void {
    this.state = 'nap';
    this.stateTimeMs = 0;
    this.hopOffsetY = 0;
    this.sleepyCooldownMs = 400;
  }

  public update(dtMs: number): void {
    this.totalTimeMs += dtMs;
    this.stateTimeMs += dtMs;

    if (this.dustCooldownMs > 0) this.dustCooldownMs -= dtMs;

    let scaleXMult = 1;
    let scaleYMult = 1;
    let angleDeg = 0;

    switch (this.state) {
      case 'idle': {
        this.hopOffsetY = 0;
        // Gentle breathing + cozy bob
        const breath = Math.sin(this.totalTimeMs * 0.0036);
        scaleYMult = 1 + breath * 0.032;
        scaleXMult = 1 - breath * 0.018;

        // Periodic playful head-tilt & tail-wag wiggle
        const tiltCycle = Math.sin(this.totalTimeMs * 0.0017);
        if (Math.abs(tiltCycle) > 0.72) {
          angleDeg = Math.sign(tiltCycle) * (Math.abs(tiltCycle) - 0.72) * 24;
        }
        // Subtle happy tail-wag sway
        this.wagTimerMs += dtMs;
        if (this.wagTimerMs > 1800) {
          const wagPhase = (this.wagTimerMs - 1800) * 0.028;
          if (wagPhase < Math.PI * 4) {
            angleDeg += Math.sin(wagPhase) * 4.5;
            scaleXMult += Math.sin(wagPhase * 2) * 0.025;
          } else {
            this.wagTimerMs = 0;
          }
        }

        // Frame 0 (cute front sit) with occasional curious sniff glance
        this.sprite.setFrame(0);

        // Autonomous patrol around the edges of the garden / board!
        this.patrolCooldownMs -= dtMs;
        if (this.patrolCooldownMs <= 0) {
          this.startRandomPatrol();
        }
        break;
      }

      case 'patrol':
      case 'trot_to_tile': {
        this.moveElapsedMs += dtMs;
        const t = Math.min(1, this.moveElapsedMs / Math.max(1, this.moveDurationMs));
        const eased = Phaser.Math.Easing.Sine.InOut(t);

        this.x = Phaser.Math.Linear(this.startX, this.targetX, eased);
        this.groundY = Phaser.Math.Linear(this.startY, this.targetY, eased);

        // Bouncy trotting gait!
        const steps = this.state === 'trot_to_tile' ? 3 : Math.max(2, Math.round(this.moveDurationMs / 240));
        const gaitPhase = t * steps * Math.PI;
        this.hopOffsetY = Math.abs(Math.sin(gaitPhase)) * (this.state === 'trot_to_tile' ? 16 : 12);
        const frameToggle = Math.floor(t * steps * 2) % 2 === 0;
        this.sprite.setFrame(frameToggle ? 2 : 3);

        // Squash & stretch with each trot bounce
        const bounceStretch = Math.abs(Math.sin(gaitPhase));
        scaleYMult = 0.95 + bounceStretch * 0.1;
        scaleXMult = 1.05 - bounceStretch * 0.07;
        angleDeg = (this.facingRight ? 1 : -1) * Math.sin(gaitPhase) * 4;

        // Cute paw dust puffs while trotting
        if (this.dustCooldownMs <= 0 && t < 0.9) {
          this.spawnPawDust(this.x, this.groundY);
          this.dustCooldownMs = this.state === 'trot_to_tile' ? 110 : 170;
        }

        if (t >= 1) {
          this.hopOffsetY = 0;
          if (this.afterMoveState === 'sniffing') {
            this.state = 'sniffing';
            this.stateTimeMs = 0;
            this.stateDurationMs = 680;
            this.facingRight = this.sniffFocusX >= this.x;
            this.spawnScentPuffs();
          } else {
            this.state = 'idle';
            this.stateTimeMs = 0;
            this.patrolCooldownMs = this.isTitleMode
              ? 2200 + Math.random() * 1800
              : 3200 + Math.random() * 2200;
            // Face inward toward the board or center after patrolling
            const centerX = this.boardBounds
              ? this.boardBounds.x + this.boardBounds.width / 2
              : this.viewportW / 2;
            this.facingRight = centerX >= this.x;
          }
        }
        break;
      }

      case 'sniffing': {
        this.sprite.setFrame(1);
        // Excited double-sniff nose wiggle!
        const sniffOsc = Math.sin(this.stateTimeMs * 0.032);
        this.hopOffsetY = Math.max(0, sniffOsc * 4);
        scaleXMult = 1 + sniffOsc * 0.05;
        scaleYMult = 1 - sniffOsc * 0.04;
        angleDeg = (this.facingRight ? 1 : -1) * (3 + sniffOsc * 4);

        if (this.stateTimeMs >= this.stateDurationMs) {
          this.state = 'idle';
          this.stateTimeMs = 0;
          this.hopOffsetY = 0;
          this.patrolCooldownMs = 3400 + Math.random() * 1800;
        }
        break;
      }

      case 'happy': {
        const p = Math.min(1, this.stateTimeMs / Math.max(1, this.stateDurationMs));
        const hops = this.isBigHappy ? 3 : 2;
        const arc = Math.abs(Math.sin(p * hops * Math.PI));
        this.hopOffsetY = arc * (this.isBigHappy ? 30 : 22);
        this.sprite.setFrame(arc > 0.35 ? 3 : 2);

        // Joyful spin-flip on big celebration or gentle wag wobble
        if (this.isBigHappy && p > 0.25 && p < 0.72) {
          scaleXMult = Math.cos((p - 0.25) / 0.47 * Math.PI * 2);
          if (Math.abs(scaleXMult) < 0.18) scaleXMult = Math.sign(scaleXMult || 1) * 0.18;
        } else {
          scaleXMult = 1 - arc * 0.06;
        }
        scaleYMult = 0.94 + arc * 0.14;
        angleDeg = Math.sin(p * hops * Math.PI * 2) * 8;

        if (p >= 1) {
          this.state = 'idle';
          this.stateTimeMs = 0;
          this.hopOffsetY = 0;
        }
        break;
      }

      case 'confused': {
        const p = Math.min(1, this.stateTimeMs / Math.max(1, this.stateDurationMs));
        this.sprite.setFrame(this.isDecoyReaction && p < 0.35 ? 1 : 0);

        if (this.isDecoyReaction) {
          // Sneeze shiver!
          const shiver = Math.sin(p * Math.PI * 10) * (1 - p);
          angleDeg = shiver * 14;
          this.hopOffsetY = p < 0.25 ? Math.sin((p / 0.25) * Math.PI) * 14 : 0;
          scaleXMult = 1 + Math.abs(shiver) * 0.08;
          scaleYMult = 1 - Math.abs(shiver) * 0.06;
        } else {
          // Cute curious head tilt + gentle shake
          const tilt = Math.sin(p * Math.PI);
          angleDeg = (this.facingRight ? 1 : -1) * tilt * 14 + Math.sin(p * Math.PI * 6) * 3 * (1 - p);
          this.hopOffsetY = 0;
          scaleYMult = 1 - tilt * 0.03;
        }

        if (p >= 1) {
          this.state = 'idle';
          this.stateTimeMs = 0;
          this.hopOffsetY = 0;
        }
        break;
      }

      case 'barking': {
        const p = Math.min(1, this.stateTimeMs / Math.max(1, this.stateDurationMs));
        this.sprite.setFrame(2);

        // Puff-up brave bounce!
        const pop = Math.sin(Math.min(1, p * 2.2) * Math.PI);
        this.hopOffsetY = pop * 20;
        scaleXMult = 1 + pop * 0.16;
        scaleYMult = 1 + pop * 0.16;
        angleDeg = (this.facingRight ? -1 : 1) * pop * 7;

        if (p >= 1) {
          this.state = 'idle';
          this.stateTimeMs = 0;
          this.hopOffsetY = 0;
        }
        break;
      }

      case 'zoomies': {
        this.moveElapsedMs += dtMs;
        const segT = Math.min(1, this.moveElapsedMs / Math.max(1, this.moveDurationMs));
        const eased = Phaser.Math.Easing.Sine.InOut(segT);

        this.x = Phaser.Math.Linear(this.startX, this.targetX, eased);
        this.groundY = Phaser.Math.Linear(this.startY, this.targetY, eased);

        const bounce = Math.abs(Math.sin(segT * Math.PI * 2));
        this.hopOffsetY = bounce * 22;
        this.sprite.setFrame(bounce > 0.45 ? 3 : 2);
        scaleYMult = 0.94 + bounce * 0.14;
        scaleXMult = 1.06 - bounce * 0.08;
        angleDeg = (this.facingRight ? 1 : -1) * Math.sin(segT * Math.PI * 2) * 9;

        if (this.dustCooldownMs <= 0) {
          this.spawnZoomieSparkle(this.x, this.groundY - 12);
          this.dustCooldownMs = 130;
        }

        if (segT >= 1) {
          this.zoomieIndex = (this.zoomieIndex + 1) % this.zoomieWaypoints.length;
          const nextPt = this.zoomieWaypoints[this.zoomieIndex];
          this.startX = this.x;
          this.startY = this.groundY;
          this.targetX = nextPt.x;
          this.targetY = nextPt.y;
          this.moveElapsedMs = 0;
          const segDist = Phaser.Math.Distance.Between(this.startX, this.startY, this.targetX, this.targetY);
          this.moveDurationMs = Phaser.Math.Clamp(segDist * 1.15, 280, 560);
          this.facingRight = this.targetX >= this.x;
        }

        if (this.stateTimeMs >= this.stateDurationMs) {
          this.state = 'idle';
          this.stateTimeMs = 0;
          this.hopOffsetY = 0;
        }
        break;
      }

      case 'nap': {
        this.sprite.setFrame(0);
        this.hopOffsetY = 0;
        const slowBreath = Math.sin(this.totalTimeMs * 0.0022);
        scaleYMult = 0.96 + slowBreath * 0.03;
        scaleXMult = 1.04 - slowBreath * 0.02;
        angleDeg = slowBreath * 2.5;

        this.sleepyCooldownMs -= dtMs;
        if (this.sleepyCooldownMs <= 0) {
          this.sleepyCooldownMs = 1150;
          this.spawnEmotionIcon(Math.random() > 0.5 ? 'z' : 'Z', '#6b5240', 8);
        }
        break;
      }
    }

    this.applyVisuals(scaleXMult, scaleYMult, angleDeg);
  }

  private applyVisuals(scaleXMult: number, scaleYMult: number, angleDeg: number): void {
    // Frames 1, 2, 3 natively face LEFT, so flipX = true faces RIGHT.
    // Frame 0 is front-facing, keep flipX = false so the red bow stays balanced.
    const frameIndex = Number(this.sprite.frame.name);
    this.sprite.setFlipX(frameIndex !== 0 && this.facingRight);

    this.sprite.setPosition(this.x, this.groundY - this.hopOffsetY);
    this.sprite.setScale(this.baseScale * scaleXMult, this.baseScale * scaleYMult);
    this.sprite.setAngle(angleDeg);

    // Shadow stays on the ground and softly shrinks when Mochi leaps upward
    const airRatio = Phaser.Math.Clamp(1 - this.hopOffsetY / 75, 0.55, 1);
    this.shadow
      .setPosition(this.x, this.groundY - 5)
      .setDisplaySize(220 * this.baseScale * airRatio, 54 * this.baseScale * airRatio)
      .setAlpha(0.22 * airRatio);
  }

  private beginMove(tx: number, ty: number, nextState: MochiState, speedFactor = 600): void {
    this.startX = this.x;
    this.startY = this.groundY;
    this.targetX = tx;
    this.targetY = ty;
    this.moveElapsedMs = 0;
    const dist = Phaser.Math.Distance.Between(this.x, this.groundY, tx, ty);
    this.moveDurationMs = Phaser.Math.Clamp((dist / speedFactor) * 1000, 260, 1200);
    this.facingRight = tx >= this.x;
    this.afterMoveState = nextState;
    this.state = 'patrol';
    this.stateTimeMs = 0;
  }

  private startRandomPatrol(): void {
    const waypoints = this.buildPerimeterWaypoints(false);
    if (waypoints.length === 0) {
      this.patrolCooldownMs = 3000;
      return;
    }

    // Prefer a waypoint at least 60px away from current position
    const farOnes = waypoints.filter(
      (pt) => Phaser.Math.Distance.Between(this.x, this.groundY, pt.x, pt.y) > 65,
    );
    const pool = farOnes.length > 0 ? farOnes : waypoints;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this.beginMove(chosen.x, chosen.y, 'idle', this.isTitleMode ? 220 : 250);
  }

  private buildPerimeterWaypoints(forZoomies: boolean): Array<{ x: number; y: number }> {
    const w = this.viewportW;
    const h = this.viewportH;
    const marginX = Math.max(52, 130 * this.baseScale);
    const marginBot = Math.max(24, h < 460 ? 22 : 30);

    if (this.isTitleMode || !this.boardBounds) {
      // Stroll warmly along the lower garden meadow on the title screen
      const yLow = h - marginBot;
      const yMid = Math.max(h * 0.72, yLow - 68);
      return [
        { x: Math.max(marginX, w * 0.14), y: yLow },
        { x: w * 0.32, y: yMid },
        { x: w * 0.68, y: yMid },
        { x: Math.min(w - marginX, w * 0.86), y: yLow },
      ];
    }

    const b = this.boardBounds;
    const offset = Math.max(44, 135 * this.baseScale);
    const leftX = Math.max(marginX, b.x - offset);
    const rightX = Math.min(w - marginX, b.x + b.width + offset);
    const topY = Math.max(122, b.y + 18);
    const midY = b.y + b.height * 0.55;
    const botY = Math.min(h - marginBot, b.y + b.height + Math.min(54, offset * 0.7));

    const isPortrait = h > w;
    if (isPortrait) {
      return [
        { x: Math.max(marginX, w * 0.16), y: h - marginBot },
        { x: w * 0.34, y: Math.min(h - marginBot, b.y + b.height + 52) },
        { x: w * 0.66, y: Math.min(h - marginBot, b.y + b.height + 52) },
        { x: Math.min(w - marginX, w * 0.84), y: h - marginBot },
      ];
    }

    if (forZoomies) {
      return [
        { x: leftX, y: botY },
        { x: leftX, y: topY },
        { x: b.x + b.width * 0.5, y: Math.max(115, b.y - 12) },
        { x: rightX, y: topY },
        { x: rightX, y: botY },
        { x: b.x + b.width * 0.5, y: botY + 8 },
      ];
    }

    return [
      { x: leftX, y: topY + 20 },
      { x: leftX, y: midY },
      { x: leftX, y: botY },
      { x: rightX, y: midY },
      { x: rightX, y: botY },
      { x: rightX, y: topY + 20 },
    ];
  }

  /**
   * Picks a cozy spot right near the tapped tile so Mochi visibly trots over to inspect it
   * without covering the tile's revealed illustration.
   */
  private pickStandOffSpot(tileX: number, tileY: number, tileSize: number): { x: number; y: number } {
    const w = this.viewportW;
    const h = this.viewportH;
    const marginX = Math.max(48, 120 * this.baseScale);
    const marginTop = 115;
    const marginBot = 26;

    // On portrait, trot along the bottom near the tapped column
    if (h > w) {
      const tx = Phaser.Math.Clamp(tileX, marginX, w - marginX);
      const ty = Phaser.Math.Clamp(
        this.boardBounds ? this.boardBounds.y + this.boardBounds.height + 46 : h - 34,
        marginTop,
        h - marginBot,
      );
      return { x: tx, y: ty };
    }

    // On landscape, run toward the nearest side edge of the board aligned with the tile's row,
    // or right beside the tile's outer edge so Mochi feels actively engaged with the board!
    const standDist = tileSize * 0.72 + 28 * (this.baseScale / 0.34);
    const boardCenter = this.boardBounds ? this.boardBounds.x + this.boardBounds.width / 2 : w / 2;
    const goLeft = tileX <= boardCenter;

    let targetX = goLeft ? tileX - standDist : tileX + standDist;
    // Keep Mochi outside the board mat if possible so cards stay crisp and unobstructed
    if (this.boardBounds) {
      const outerPad = Math.max(36, 95 * this.baseScale);
      if (goLeft) {
        targetX = Math.min(targetX, this.boardBounds.x - outerPad * 0.55);
      } else {
        targetX = Math.max(targetX, this.boardBounds.x + this.boardBounds.width + outerPad * 0.55);
      }
    }

    return {
      x: Phaser.Math.Clamp(targetX, marginX, w - marginX),
      y: Phaser.Math.Clamp(tileY + tileSize * 0.22, marginTop, h - marginBot),
    };
  }

  // ---------- PARTICLE & EMOTION VISUALS ----------

  private spawnPawDust(x: number, y: number): void {
    const puff = this.scene.add.circle(
      x + (Math.random() - 0.5) * 14,
      y - 6,
      5 + Math.random() * 4,
      0xf5e5c4,
      0.75,
    ).setDepth(38);
    this.scene.tweens.add({
      targets: puff,
      y: y - 18,
      scale: 1.7,
      alpha: 0,
      duration: 360,
      ease: 'Quad.easeOut',
      onComplete: () => puff.destroy(),
    });
  }

  private spawnZoomieSparkle(x: number, y: number): void {
    const symbols = ['✦', '♥', '✿'];
    const colors = ['#d89b2d', '#d96b7c', '#6b9467'];
    const idx = Math.floor(Math.random() * symbols.length);
    const txt = this.scene.add.text(x, y, symbols[idx], {
      fontFamily: 'VarelaRound, sans-serif',
      fontSize: '18px',
      color: colors[idx],
      stroke: '#fffaf0',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(46);

    this.scene.tweens.add({
      targets: txt,
      y: y - 28,
      x: x + (Math.random() - 0.5) * 26,
      alpha: 0,
      scale: 1.25,
      duration: 550,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private spawnScentPuffs(): void {
    const dir = this.facingRight ? 1 : -1;
    const noseX = this.x + dir * 32 * (this.baseScale / 0.34);
    const noseY = this.groundY - 24 * (this.baseScale / 0.34);
    for (let i = 0; i < 3; i++) {
      const dot = this.scene.add.circle(
        noseX + dir * i * 6,
        noseY + (Math.random() - 0.5) * 8,
        4 + (i % 2) * 2,
        0xf6d57a,
        0.85,
      ).setDepth(45);
      this.scene.tweens.add({
        targets: dot,
        x: noseX + dir * (22 + i * 10),
        y: noseY - 18 - i * 6,
        scale: 1.4,
        alpha: 0,
        delay: i * 85,
        duration: 420,
        ease: 'Sine.easeOut',
        onComplete: () => dot.destroy(),
      });
    }
  }

  private spawnEmotionBurst(kind: 'happy' | 'pet' | 'miss' | 'decoy', count: number): void {
    const headY = this.groundY - 76 * (this.baseScale / 0.34);
    for (let i = 0; i < count; i++) {
      let glyph = '♥';
      let color = '#d96b7c';
      if (kind === 'happy') {
        glyph = i % 2 === 0 ? '♥' : '✦';
        color = i % 2 === 0 ? '#d96b7c' : '#d89b2d';
      } else if (kind === 'pet') {
        glyph = '♥';
        color = i % 2 === 0 ? '#e06c7f' : '#f298a7';
      } else if (kind === 'miss') {
        glyph = i === 0 ? '?' : '·';
        color = '#8a5a3a';
      } else if (kind === 'decoy') {
        glyph = i % 2 === 0 ? '💦' : '💨';
        color = '#6b7e96';
      }

      const spreadX = (i - (count - 1) / 2) * 24 + (Math.random() - 0.5) * 10;
      const txt = this.scene.add.text(this.x + spreadX * 0.4, headY, glyph, {
        fontFamily: 'VarelaRound, sans-serif',
        fontSize: kind === 'miss' ? '24px' : '20px',
        fontStyle: 'bold',
        color,
        stroke: '#fffaf0',
        strokeThickness: 4,
      }).setOrigin(0.5).setDepth(52);

      this.scene.tweens.add({
        targets: txt,
        x: this.x + spreadX,
        y: headY - 38 - Math.random() * 18,
        alpha: 0,
        scale: { from: 0.7, to: 1.25 },
        delay: i * 65,
        duration: 760,
        ease: 'Cubic.easeOut',
        onComplete: () => txt.destroy(),
      });
    }
  }

  private spawnEmotionIcon(glyph: string, color: string, offsetX = 0): void {
    const headY = this.groundY - 82 * (this.baseScale / 0.34);
    const txt = this.scene.add.text(this.x + offsetX, headY, glyph, {
      fontFamily: 'Spectral, Georgia, serif',
      fontSize: '26px',
      fontStyle: 'bold',
      color,
      stroke: '#fffaf0',
      strokeThickness: 5,
    }).setOrigin(0.5).setDepth(55);

    this.scene.tweens.add({
      targets: txt,
      y: headY - 34,
      alpha: 0,
      scale: { from: 0.7, to: 1.2 },
      duration: 720,
      ease: 'Back.easeOut',
      onComplete: () => txt.destroy(),
    });
  }
}
