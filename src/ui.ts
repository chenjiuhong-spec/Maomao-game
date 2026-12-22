import {
  formatGameOverSubtitle,
  formatRoundClearSubtitle,
  formatStreakValue,
  getItemLabel,
  getModeLabel,
  getObjectiveText,
  getSettingLabel,
  getTwistLabel,
  onLangChange,
  t,
  toggleLang,
} from './i18n';
import { getAverageSteps, getTodayLabel, sanitizeNickname } from './storage';
import type {
  GameOverData,
  ItemKey,
  LeaderboardEntry,
  PlayerRecord,
  RoundConfig,
  RoundSummaryData,
} from './types';

export interface UICallbacks {
  onStartGame: () => void;
  onBark: () => void;
  onReadySkipPeek: () => void;
  onNextRound: () => void;
  onPlayAgain: () => void;
  onToggleMute: () => boolean;
  onSaveNickname: (nickname: string) => void;
  onRequestLeaderboard: () => LeaderboardEntry[];
  onCloseTutorial: () => void;
  onLanguageChanged?: () => void;
}

export class GardenUI {
  private cb: UICallbacks;
  private isCoarsePointer: boolean;
  private toastTimer: number | null = null;
  private lastMuted = false;
  private lastTrapActive = false;
  private lastConfig: RoundConfig | null = null;
  private lastFoundShopping = new Set<ItemKey>();
  private lastRoundClearData: RoundSummaryData | null = null;
  private lastGameOverData: GameOverData | null = null;

  // Elements
  private titleOverlay = document.getElementById('title-overlay')!;
  private hudTop = document.getElementById('hud-top')!;
  private hudBottom = document.getElementById('hud-bottom')!;
  private modalHowto = document.getElementById('modal-howto')!;
  private modalRoundClear = document.getElementById('modal-round-clear')!;
  private modalGameOver = document.getElementById('modal-gameover')!;
  private modalLeaderboard = document.getElementById('modal-leaderboard')!;

  private valRound = document.getElementById('val-round')!;
  private valSteps = document.getElementById('val-steps')!;
  private pillSteps = document.getElementById('pill-steps')!;
  private valScore = document.getElementById('val-score')!;
  private valStreak = document.getElementById('val-streak')!;
  private valSetting = document.getElementById('val-setting')!;
  private valObjective = document.getElementById('val-objective')!;
  private valTargets = document.getElementById('val-targets')!;

  private btnStart = document.getElementById('btn-start') as HTMLButtonElement;
  private btnBark = document.getElementById('btn-bark') as HTMLButtonElement;
  private btnReady = document.getElementById('btn-ready') as HTMLButtonElement;
  private btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private btnLangHud = document.getElementById('btn-lang-hud') as HTMLButtonElement | null;
  private btnLangTitle = document.getElementById('btn-lang-title') as HTMLButtonElement | null;
  private statusToast = document.getElementById('status-toast')!;

  private titleBestStreak = document.getElementById('title-best-streak')!;
  private titleAvgSteps = document.getElementById('title-avg-steps')!;
  private titleBestScore = document.getElementById('title-best-score')!;

  private rcTitle = document.getElementById('rc-title')!;
  private rcSubtitle = document.getElementById('rc-subtitle')!;
  private rcPoints = document.getElementById('rc-points')!;
  private rcSteps = document.getElementById('rc-steps')!;
  private rcStreak = document.getElementById('rc-streak')!;
  private rcTotal = document.getElementById('rc-total')!;

  private goSubtitle = document.getElementById('go-subtitle')!;
  private goScore = document.getElementById('go-score')!;
  private goStreak = document.getElementById('go-streak')!;
  private goAvgSteps = document.getElementById('go-avg-steps')!;
  private goBestStreak = document.getElementById('go-best-streak')!;

  private lbDateLabel = document.getElementById('lb-date-label')!;
  private lbTbody = document.getElementById('lb-tbody')!;
  private inputNickname = document.getElementById('input-nickname') as HTMLInputElement;

  private inGameplay = false;

  constructor(callbacks: UICallbacks) {
    this.cb = callbacks;
    this.isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.bindEvents();
    this.applyStaticTranslations();
    this.updateBarkLabel(false);

    onLangChange(() => {
      this.applyStaticTranslations();
      this.setMutedVisual(this.lastMuted);
      this.updateBarkLabel(this.lastTrapActive);
      if (this.lastConfig) {
        this.updateRoundBanner(this.lastConfig, this.lastFoundShopping);
      }
      if (this.lastRoundClearData && !this.modalRoundClear.classList.contains('hidden')) {
        this.showRoundClear(this.lastRoundClearData);
      }
      if (this.lastGameOverData && !this.modalGameOver.classList.contains('hidden')) {
        this.showGameOver(this.lastGameOverData);
      }
      if (!this.modalLeaderboard.classList.contains('hidden')) {
        this.lbDateLabel.textContent = getTodayLabel();
        this.renderLeaderboardRows(this.cb.onRequestLeaderboard());
      }
      this.cb.onLanguageChanged?.();
    });
  }

  private setText(id: string, text: string): void {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  private setHtml(id: string, html: string): void {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  public applyStaticTranslations(): void {
    document.title = t('gameTitle');
    document.documentElement.lang = document.documentElement.lang || 'zh-CN';

    // Title screen
    this.setText('title-heading', t('gameTitle'));
    this.setText('title-subtitle', t('titleSubtitle'));
    this.setText('label-title-best-streak', t('bestStreak'));
    this.setText('label-title-avg-steps', t('avgStepsLeft'));
    this.setText('label-title-best-score', t('bestScore'));
    this.btnStart.textContent = t('playEndless');
    this.setText('btn-title-ranks', t('leaderboard'));
    this.setText('btn-title-howto', t('howToPlay'));

    // Top HUD
    this.setText('label-hud-round', t('hudRound'));
    this.setText('label-hud-steps', t('hudStepsLeft'));
    this.setText('label-hud-score', t('hudScore'));
    this.setText('label-hud-streak', t('hudStreak'));
    this.setText('btn-leaderboard', t('btnRanks'));
    this.setText('btn-howto', t('btnGuide'));
    this.btnReady.textContent = t('btnReady');

    // Language toggle buttons
    const langLabel = `🌐 ${t('btnLangToggle')}`;
    if (this.btnLangHud) {
      this.btnLangHud.textContent = langLabel;
      this.btnLangHud.title = t('btnLangAria');
      this.btnLangHud.setAttribute('aria-label', t('btnLangAria'));
    }
    if (this.btnLangTitle) {
      this.btnLangTitle.textContent = langLabel;
      this.btnLangTitle.title = t('btnLangAria');
      this.btnLangTitle.setAttribute('aria-label', t('btnLangAria'));
    }

    // How-to-play modal
    this.setText('howto-title', t('howToTitle'));
    this.setText('howto-subtitle', t('howToSubtitle'));
    this.setHtml('howto-step-1', `<strong>${t('howToStep1Title')}</strong> ${t('howToStep1Body')}`);
    this.setHtml('howto-step-2', `<strong>${t('howToStep2Title')}</strong> ${t('howToStep2Body')}`);
    this.setHtml('howto-step-3', `<strong>${t('howToStep3Title')}</strong> ${t('howToStep3Body')}`);
    this.setHtml('howto-step-4', `<strong>${t('howToStep4Title')}</strong> ${t('howToStep4Body')}`);
    this.setText('btn-close-howto', t('btnCloseHowTo'));

    // Round clear modal
    this.setText('label-rc-points', t('rcPointsLabel'));
    this.setText('label-rc-steps', t('rcStepsLabel'));
    this.setText('label-rc-streak', t('rcStreakLabel'));
    this.setText('label-rc-total', t('rcTotalLabel'));
    this.setText('btn-next-round', t('btnNextRound'));
    this.setText('btn-rc-ranks', t('btnRanks'));

    // Game over modal
    this.setText('go-title', t('goTitle'));
    this.setText('label-go-score', t('goScoreLabel'));
    this.setText('label-go-streak', t('goStreakLabel'));
    this.setText('label-go-avg-steps', t('goAvgStepsLabel'));
    this.setText('label-go-best-streak', t('goBestStreakLabel'));
    this.setText('btn-play-again', t('btnPlayAgain'));
    this.setText('btn-go-ranks', t('btnDailyLeaderboard'));

    // Leaderboard modal
    this.setText('lb-title', t('lbTitle'));
    this.setText('label-nickname', t('lbYourNickname'));
    this.inputNickname.placeholder = t('defaultNickname');
    this.setText('btn-save-nick', t('lbSave'));
    this.setText('lb-col-player', t('lbColPlayer'));
    this.setText('lb-col-streak', t('lbColStreak'));
    this.setText('lb-col-avg-steps', t('lbColAvgSteps'));
    this.setText('lb-col-score', t('lbColScore'));
    this.setText('btn-close-lb', t('btnBackToGarden'));
  }

  private bindEvents(): void {
    this.btnStart.addEventListener('click', () => this.cb.onStartGame());

    const handleLangToggle = () => {
      toggleLang();
    };
    this.btnLangHud?.addEventListener('click', handleLangToggle);
    this.btnLangTitle?.addEventListener('click', handleLangToggle);

    document.getElementById('btn-title-ranks')?.addEventListener('click', () => this.openLeaderboard());
    document.getElementById('btn-title-howto')?.addEventListener('click', () => this.openHowTo());

    document.getElementById('btn-leaderboard')?.addEventListener('click', () => this.openLeaderboard());
    document.getElementById('btn-howto')?.addEventListener('click', () => this.openHowTo());
    this.btnMute.addEventListener('click', () => {
      const muted = this.cb.onToggleMute();
      this.setMutedVisual(muted);
    });

    this.btnBark.addEventListener('click', () => this.cb.onBark());
    this.btnReady.addEventListener('click', () => this.cb.onReadySkipPeek());

    document.getElementById('btn-close-howto')?.addEventListener('click', () => {
      this.modalHowto.classList.add('hidden');
      this.syncHudVisibility();
      this.cb.onCloseTutorial();
    });

    document.getElementById('btn-next-round')?.addEventListener('click', () => {
      this.modalRoundClear.classList.add('hidden');
      this.syncHudVisibility();
      this.cb.onNextRound();
    });
    document.getElementById('btn-rc-ranks')?.addEventListener('click', () => this.openLeaderboard());

    document.getElementById('btn-play-again')?.addEventListener('click', () => {
      this.modalGameOver.classList.add('hidden');
      this.syncHudVisibility();
      this.cb.onPlayAgain();
    });
    document.getElementById('btn-go-ranks')?.addEventListener('click', () => this.openLeaderboard());

    document.getElementById('btn-close-lb')?.addEventListener('click', () => {
      this.modalLeaderboard.classList.add('hidden');
      this.syncHudVisibility();
    });

    const saveNick = () => {
      const val = this.inputNickname.value.trim();
      this.cb.onSaveNickname(val);
      this.renderLeaderboardRows(this.cb.onRequestLeaderboard());
      this.showToast(t('toastNicknameSaved'), 1600);
    };

    document.getElementById('btn-save-nick')?.addEventListener('click', saveNick);

    this.inputNickname.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        saveNick();
      }
    });
  }

  public setMutedVisual(muted: boolean): void {
    this.lastMuted = muted;
    this.btnMute.textContent = muted ? t('btnMuted') : t('btnSound');
  }

  public syncTitleStats(record: PlayerRecord): void {
    this.titleBestStreak.textContent = String(record.bestStreak);
    this.titleAvgSteps.textContent = getAverageSteps(record).toFixed(1);
    this.titleBestScore.textContent = record.bestScore.toLocaleString();
    this.inputNickname.value = sanitizeNickname(record.nickname);
  }

  private syncHudVisibility(): void {
    const showHud = this.inGameplay && !this.isModalOpen();
    this.hudTop.classList.toggle('hidden', !showHud);
    this.hudBottom.classList.toggle('hidden', !showHud);
  }

  public showTitle(record: PlayerRecord): void {
    this.inGameplay = false;
    this.syncTitleStats(record);
    this.titleOverlay.classList.remove('hidden');
    this.modalRoundClear.classList.add('hidden');
    this.modalGameOver.classList.add('hidden');
    this.syncHudVisibility();
  }

  public showGameplay(): void {
    this.inGameplay = true;
    this.titleOverlay.classList.add('hidden');
    this.modalRoundClear.classList.add('hidden');
    this.modalGameOver.classList.add('hidden');
    this.syncHudVisibility();
  }

  public openHowTo(): void {
    this.modalHowto.classList.remove('hidden');
    this.syncHudVisibility();
  }

  public isModalOpen(): boolean {
    return (
      !this.modalHowto.classList.contains('hidden') ||
      !this.modalLeaderboard.classList.contains('hidden') ||
      !this.modalRoundClear.classList.contains('hidden') ||
      !this.modalGameOver.classList.contains('hidden')
    );
  }

  public updateHudStats(round: number, stepsLeft: number, score: number, streak: number): void {
    this.valRound.textContent = String(round);
    this.valSteps.textContent = String(Math.max(0, stepsLeft));
    this.valScore.textContent = score.toLocaleString();
    this.valStreak.textContent = String(streak);
    if (stepsLeft <= 3) {
      this.pillSteps.classList.add('steps-low');
    } else {
      this.pillSteps.classList.remove('steps-low');
    }
  }

  public updateRoundBanner(config: RoundConfig, foundShoppingItems: Set<ItemKey>): void {
    this.lastConfig = config;
    this.lastFoundShopping = new Set(foundShoppingItems);

    const settingLabel = getSettingLabel(config.setting);
    const modeLabel = getModeLabel(config.mode);
    const objectiveText = getObjectiveText(config.mode, config.trailLength);

    this.valSetting.textContent = `${settingLabel} • ${modeLabel}`;

    const chips: string[] = [];
    if (config.twists.includes('mirror')) {
      chips.push(`<span class="twist-chip alert">${getTwistLabel('mirror')}</span>`);
    }
    if (config.twists.includes('decoys')) {
      chips.push(`<span class="twist-chip">${getTwistLabel('decoys')}</span>`);
    }
    if (config.twists.includes('traps')) {
      chips.push(`<span class="twist-chip">${getTwistLabel('traps')}</span>`);
    }
    if (config.twists.includes('breeze')) {
      chips.push(`<span class="twist-chip">${getTwistLabel('breeze')}</span>`);
    }

    this.valObjective.innerHTML = `${objectiveText}${chips.length ? ' ' + chips.join(' ') : ''}`;

    if (config.mode === 'shopping' && config.shoppingTargets.length > 0) {
      this.valTargets.classList.remove('hidden');
      this.valTargets.innerHTML = config.shoppingTargets
        .map((key) => {
          const found = foundShoppingItems.has(key);
          return `<span class="target-badge${found ? ' found' : ''}"><img src="assets/sprites/${key}.png" alt="" />${getItemLabel(key)}</span>`;
        })
        .join('');
    } else {
      this.valTargets.classList.add('hidden');
      this.valTargets.innerHTML = '';
    }
  }

  public setPeekState(isPeeking: boolean): void {
    if (isPeeking) {
      this.btnReady.classList.remove('hidden');
      this.btnBark.classList.add('hidden');
    } else {
      this.btnReady.classList.add('hidden');
      this.btnBark.classList.remove('hidden');
    }
  }

  public updateBarkLabel(trapActive: boolean): void {
    this.lastTrapActive = trapActive;
    const shortcut = this.isCoarsePointer ? '' : t('shortcutSpace');
    if (trapActive) {
      this.btnBark.textContent = `${t('btnBarkUrgent')}${shortcut}`;
      this.btnBark.classList.add('bark-urgent');
    } else {
      this.btnBark.textContent = `${t('btnBark')}${shortcut}`;
      this.btnBark.classList.remove('bark-urgent');
    }
  }

  public showToast(message: string, durationMs = 2200): void {
    this.statusToast.textContent = message;
    this.statusToast.classList.remove('hidden');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.statusToast.classList.add('hidden');
      this.toastTimer = null;
    }, durationMs);
  }

  public showRoundClear(data: RoundSummaryData): void {
    this.lastRoundClearData = data;
    const praises = t('praises');
    this.rcTitle.textContent = praises[(data.roundNumber - 1) % praises.length];
    this.rcSubtitle.textContent = formatRoundClearSubtitle(data.roundNumber, data.setting);
    this.rcPoints.textContent = `+${data.roundPoints.toLocaleString()}`;
    this.rcSteps.textContent = String(data.remainingSteps);
    this.rcStreak.textContent = formatStreakValue(data.streak);
    this.rcTotal.textContent = data.totalScore.toLocaleString();
    this.modalRoundClear.classList.remove('hidden');
    this.syncHudVisibility();
  }

  public showGameOver(data: GameOverData): void {
    this.lastGameOverData = data;
    this.goSubtitle.textContent = formatGameOverSubtitle(data.roundNumber);
    this.goScore.textContent = data.finalScore.toLocaleString();
    this.goStreak.textContent = String(data.runStreak);
    this.goAvgSteps.textContent = data.avgRemainingSteps.toFixed(1);
    this.goBestStreak.textContent = String(data.bestStreak);
    this.modalGameOver.classList.remove('hidden');
    this.syncHudVisibility();
  }

  public openLeaderboard(): void {
    this.lbDateLabel.textContent = getTodayLabel();
    const entries = this.cb.onRequestLeaderboard();
    this.renderLeaderboardRows(entries);
    this.modalLeaderboard.classList.remove('hidden');
    this.syncHudVisibility();
  }

  private renderLeaderboardRows(entries: LeaderboardEntry[]): void {
    this.lbTbody.innerHTML = entries
      .map(
        (entry, i) => `
      <tr class="${entry.isPlayer ? 'is-player' : ''}">
        <td>${i + 1}</td>
        <td>${entry.name}</td>
        <td class="num">${entry.streak}</td>
        <td class="num">${entry.avgSteps.toFixed(1)}</td>
        <td class="num">${entry.score.toLocaleString()}</td>
      </tr>`,
      )
      .join('');
  }
}
