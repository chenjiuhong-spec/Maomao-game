export type SettingKey = 'living_room' | 'sunny_garden' | 'flower_market';

export type PuzzleMode = 'pairs' | 'trail' | 'shopping';

export type TwistTag = 'decoys' | 'mirror' | 'traps' | 'golden' | 'breeze';

export type ItemKey =
  | 'item_bone'
  | 'item_ball'
  | 'item_duck'
  | 'item_yarn'
  | 'item_sunflower'
  | 'item_rose'
  | 'item_teacup'
  | 'item_golden_treat'
  | 'item_decoy';

export interface ItemMeta {
  key: ItemKey;
  label: string;
}

export interface TileSpec {
  id: number;
  row: number;
  col: number;
  itemKey: ItemKey;
  isDecoy: boolean;
  isGolden: boolean;
  /** 1-based step index in 'trail' mode, or 0 if not part of trail */
  trailIndex: number;
  /** True if this tile is one of the required targets in 'shopping' mode */
  isShoppingTarget: boolean;
}

export interface RoundConfig {
  roundNumber: number;
  difficultyTier: number;
  setting: SettingKey;
  settingLabel: string;
  bgKey: string;
  mode: PuzzleMode;
  modeLabel: string;
  objectiveText: string;
  rows: number;
  cols: number;
  patienceSteps: number;
  peekDurationMs: number;
  twists: TwistTag[];
  tiles: TileSpec[];
  shoppingTargets: ItemKey[];
  trailLength: number;
  trapIntervalMs: number;
}

export interface PlayerRecord {
  schemaVersion: number;
  nickname: string;
  bestStreak: number;
  bestScore: number;
  totalRoundsCleared: number;
  totalRemainingSteps: number;
  hasSeenTutorial: boolean;
}

export interface LeaderboardEntry {
  name: string;
  streak: number;
  avgSteps: number;
  score: number;
  isPlayer?: boolean;
}

export interface RoundSummaryData {
  roundNumber: number;
  roundPoints: number;
  remainingSteps: number;
  streak: number;
  totalScore: number;
  setting: SettingKey;
  settingLabel: string;
}

export interface GameOverData {
  roundNumber: number;
  finalScore: number;
  runStreak: number;
  avgRemainingSteps: number;
  bestStreak: number;
}

export interface PublicGameState {
  screen: 'title' | 'playing' | 'round_clear' | 'gameover';
  phase: 'idle' | 'peek' | 'active' | 'resolving';
  round: number;
  score: number;
  lives: number;
  stepsLeft: number;
  streak: number;
  mode: PuzzleMode;
  setting: SettingKey;
  lang: 'zh' | 'en';
  activeTrapTileId: number | null;
  player: { x: number; y: number };
}

export interface GameHandle {
  state: PublicGameState;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startGame(): void;
  bark(): void;
  setLang(lang: 'zh' | 'en'): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
