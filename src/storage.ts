import { loadState, saveState, registerAutoSave } from '@pillowfort/web-kit/platform';
import { formatTodayLeaderboardSubtitle, getLang, t } from './i18n';
import type { LeaderboardEntry, PlayerRecord } from './types';

const RECORD_KEY = 'shihtzu_garden_record_v1';

export const DEFAULT_RECORD: PlayerRecord = {
  schemaVersion: 1,
  nickname: '',
  bestStreak: 0,
  bestScore: 0,
  totalRoundsCleared: 0,
  totalRemainingSteps: 0,
  hasSeenTutorial: false,
};

const RIVAL_ROSTER_EN = [
  'Margaret H.',
  'Arthur B.',
  'Evelyn K.',
  'Harold W.',
  'Beatrice M.',
  'Walter C.',
  'Dorothy P.',
  'George R.',
  'Clara S.',
  'Stanley T.',
];

const RIVAL_ROSTER_ZH = [
  '林阿姨',
  '陈叔叔',
  '周奶奶',
  '苏小满',
  '顾爷爷',
  '沈清禾',
  '陆漫漫',
  '白茶君',
  '唐小橘',
  '许知秋',
];

export function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14);
  return cleaned;
}

export function getDisplayNickname(record: PlayerRecord): string {
  const clean = sanitizeNickname(record.nickname);
  return clean.length > 0 ? clean : t('defaultNickname');
}

export async function loadPlayerRecord(): Promise<PlayerRecord> {
  const raw = await loadState<Partial<PlayerRecord> | null>(RECORD_KEY, null);
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_RECORD };
  }
  const cleanedNick = sanitizeNickname(raw.nickname);
  return {
    schemaVersion: 1,
    // Keep legacy default 'GardenFriend' adaptable to current language unless customized
    nickname: cleanedNick === 'GardenFriend' ? '' : cleanedNick,
    bestStreak: Number.isFinite(raw.bestStreak) && (raw.bestStreak as number) >= 0 ? Math.floor(raw.bestStreak as number) : 0,
    bestScore: Number.isFinite(raw.bestScore) && (raw.bestScore as number) >= 0 ? Math.floor(raw.bestScore as number) : 0,
    totalRoundsCleared: Number.isFinite(raw.totalRoundsCleared) && (raw.totalRoundsCleared as number) >= 0 ? Math.floor(raw.totalRoundsCleared as number) : 0,
    totalRemainingSteps: Number.isFinite(raw.totalRemainingSteps) && (raw.totalRemainingSteps as number) >= 0 ? Math.floor(raw.totalRemainingSteps as number) : 0,
    hasSeenTutorial: Boolean(raw.hasSeenTutorial),
  };
}

export async function savePlayerRecord(record: PlayerRecord): Promise<void> {
  await saveState(RECORD_KEY, {
    ...record,
    nickname: sanitizeNickname(record.nickname),
  });
}

export function bindRecordAutoSave(getRecord: () => PlayerRecord): () => void {
  return registerAutoSave(
    () => ({ [RECORD_KEY]: getRecord() }),
    { intervalMs: 12000 },
  );
}

export function getAverageSteps(record: PlayerRecord): number {
  if (record.totalRoundsCleared <= 0) return 0;
  return Math.round((record.totalRemainingSteps / record.totalRoundsCleared) * 10) / 10;
}

/** Deterministic daily PRNG so today's rival board is stable all day */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayLabel(): string {
  return formatTodayLeaderboardSubtitle();
}

export function buildDailyLeaderboard(
  record: PlayerRecord,
  liveStreak: number,
  liveScore: number,
  liveAvgSteps: number,
): LeaderboardEntry[] {
  const now = new Date();
  const daySeed = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  const rand = mulberry32(daySeed);
  const roster = getLang() === 'zh' ? RIVAL_ROSTER_ZH : RIVAL_ROSTER_EN;

  const entries: LeaderboardEntry[] = roster.map((name, idx) => {
    // Spread streaks realistically from 2 to 11 so players quickly climb the chart!
    const baseStreak = Math.max(1, 10 - idx + Math.floor((rand() - 0.35) * 3));
    const avgSteps = Math.round((2.4 + rand() * 5.2) * 10) / 10;
    const score = Math.round(baseStreak * (280 + avgSteps * 38 + rand() * 90));
    return { name, streak: baseStreak, avgSteps, score };
  });

  const playerBestStreak = Math.max(record.bestStreak, liveStreak);
  const playerBestScore = Math.max(record.bestScore, liveScore);
  const playerAvg = liveAvgSteps > 0 ? liveAvgSteps : getAverageSteps(record);

  entries.push({
    name: `${getDisplayNickname(record)}${t('youTag')}`,
    streak: playerBestStreak,
    avgSteps: playerAvg,
    score: playerBestScore,
    isPlayer: true,
  });

  entries.sort((a, b) => {
    if (b.streak !== a.streak) return b.streak - a.streak;
    if (b.avgSteps !== a.avgSteps) return b.avgSteps - a.avgSteps;
    return b.score - a.score;
  });

  return entries;
}
