import type { ItemKey, PuzzleMode, SettingKey, TwistTag } from './types';

export type Lang = 'zh' | 'en';

const LANG_STORAGE_KEY = 'shihtzu_garden_lang_v1';

/**
 * Default to Simplified Chinese ('zh').
 * Automatically switch to English ('en') if the system/browser language is English.
 * Respects a saved manual user override when present.
 */
export function detectInitialLang(): Lang {
  try {
    const saved = window.localStorage?.getItem(LANG_STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }

  const candidates: string[] = [];
  if (typeof navigator !== 'undefined') {
    if (Array.isArray(navigator.languages)) {
      candidates.push(...navigator.languages);
    }
    if (navigator.language) {
      candidates.push(navigator.language);
    }
  }

  const primary = (candidates[0] || '').toLowerCase();
  return primary.startsWith('en') ? 'en' : 'zh';
}

let currentLang: Lang = detectInitialLang();
const listeners = new Set<(lang: Lang) => void>();

export function getLang(): Lang {
  return currentLang;
}

export function setLang(lang: Lang, persist = true): void {
  if (lang !== 'zh' && lang !== 'en') return;
  if (persist) {
    try {
      window.localStorage?.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage access errors
    }
  }
  if (currentLang === lang) return;
  currentLang = lang;
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t('gameTitle');
  for (const cb of listeners) {
    cb(lang);
  }
}

export function toggleLang(): Lang {
  const next: Lang = currentLang === 'zh' ? 'en' : 'zh';
  setLang(next, true);
  return next;
}

export function onLangChange(cb: (lang: Lang) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export interface TranslationTable {
  gameTitle: string;
  titleSubtitle: string;
  bestStreak: string;
  avgStepsLeft: string;
  bestScore: string;
  playEndless: string;
  leaderboard: string;
  howToPlay: string;
  hudRound: string;
  hudStepsLeft: string;
  hudScore: string;
  hudStreak: string;
  btnRanks: string;
  btnGuide: string;
  btnSound: string;
  btnMuted: string;
  btnLangToggle: string;
  btnLangAria: string;
  btnReady: string;
  btnBark: string;
  btnBarkUrgent: string;
  shortcutSpace: string;
  howToTitle: string;
  howToSubtitle: string;
  howToStep1Title: string;
  howToStep1Body: string;
  howToStep2Title: string;
  howToStep2Body: string;
  howToStep3Title: string;
  howToStep3Body: string;
  howToStep4Title: string;
  howToStep4Body: string;
  btnCloseHowTo: string;
  rcPointsLabel: string;
  rcStepsLabel: string;
  rcStreakLabel: string;
  rcTotalLabel: string;
  btnNextRound: string;
  goTitle: string;
  goScoreLabel: string;
  goStreakLabel: string;
  goAvgStepsLabel: string;
  goBestStreakLabel: string;
  btnPlayAgain: string;
  btnDailyLeaderboard: string;
  lbTitle: string;
  lbDefaultSubtitle: string;
  lbYourNickname: string;
  lbSave: string;
  lbColPlayer: string;
  lbColStreak: string;
  lbColAvgSteps: string;
  lbColScore: string;
  btnBackToGarden: string;
  defaultNickname: string;
  youTag: string;
  toastNicknameSaved: string;
  toastFirstRound: string;
  toastMirrorPeek: string;
  toastMirrorFlipped: string;
  toastShoppingPeek: string;
  toastPairsPeek: string;
  toastGoodBark: string;
  toastDecoySock: string;
  toastBreezeSwap: string;
  toastBirdTrap: string;
  toastButterflyTrap: string;
  toastPetMochi: string;
  floatWoof: string;
  floatWoofBonus: string;
  floatPressBark: string;
  floatDecoy: string;
  floatGolden: string;
  floatNotOnList: string;
  praises: string[];
  settings: Record<SettingKey, string>;
  modes: Record<PuzzleMode, string>;
  twists: Record<TwistTag, string>;
  items: Record<ItemKey, string>;
}

const ZH: TranslationTable = {
  gameTitle: '西施犬解谜花园',
  titleSubtitle: '和小西施犬「麻薯」一起漫步阳光客厅、花园与花市，开启温馨的无尽记忆嗅探之旅。',
  bestStreak: '最高连胜',
  avgStepsLeft: '平均余步',
  bestScore: '最高分数',
  playEndless: '开始无尽模式',
  leaderboard: '🏆 排行榜',
  howToPlay: '? 玩法说明',
  hudRound: '关卡',
  hudStepsLeft: '剩余步数',
  hudScore: '分数',
  hudStreak: '连胜',
  btnRanks: '🏆 排行',
  btnGuide: '? 玩法',
  btnSound: '🔊 音效',
  btnMuted: '🔇 静音',
  btnLangToggle: '中/EN',
  btnLangAria: '切换中英文',
  btnReady: '记好了！开始嗅探',
  btnBark: '🐾 汪汪！',
  btnBarkUrgent: '🐾 汪汪赶走它！',
  shortcutSpace: ' (空格)',
  howToTitle: '玩法说明',
  howToSubtitle: '轻松护脑的每日记忆与观察力小练习',
  howToStep1Title: '1. 先看再记：',
  howToStep1Body: '每关开始都会短暂展示隐藏的玩具、零食、花朵或数字气味足迹，随后翻面隐藏。',
  howToStep2Title: '2. 点击嗅探：',
  howToStep2Body: '点击任意卡片让麻薯小跑过去翻开它，在<strong>剩余步数</strong>耗尽前完成目标！',
  howToStep3Title: '3. 汪汪赶访客：',
  howToStep3Body: '调皮的小鸟或蝴蝶有时会飞来霸占卡片，点击<strong>汪汪！</strong>（或按<strong>空格键</strong>）让麻薯吓跑它们！',
  howToStep4Title: '4. 无尽小惊喜：',
  howToStep4Body: '留意<strong>黄金零食</strong>（+2步并加分）、<strong>灰尘臭袜子</strong>（多扣1步）以及<strong>镜像反转</strong>变化！',
  btnCloseHowTo: '知道了，开始玩吧！',
  rcPointsLabel: '本关得分',
  rcStepsLabel: '剩余步数',
  rcStreakLabel: '当前连胜',
  rcTotalLabel: '累计总分',
  btnNextRound: '下一关 →',
  goTitle: '该惬意小憩一下啦！',
  goScoreLabel: '最终得分',
  goStreakLabel: '本次连胜',
  goAvgStepsLabel: '平均余步',
  goBestStreakLabel: '历史最高连胜',
  btnPlayAgain: '再来一局',
  btnDailyLeaderboard: '🏆 每日排行榜',
  lbTitle: '每日连胜排行榜',
  lbDefaultSubtitle: '按连续通关记录与平均剩余步数排名',
  lbYourNickname: '你的昵称：',
  lbSave: '保存',
  lbColPlayer: '玩家',
  lbColStreak: '连胜',
  lbColAvgSteps: '平均余步',
  lbColScore: '分数',
  btnBackToGarden: '返回花园',
  defaultNickname: '花园好友',
  youTag: '（你）',
  toastNicknameSaved: '昵称已保存！',
  toastFirstRound: '先记住卡片位置，点击让麻薯去嗅探配对，小鸟飞来时按「汪汪！」赶走它！',
  toastMirrorPeek: '镜像反转！仔细看好——翻面后棋盘会左右镜像！',
  toastMirrorFlipped: '棋盘已左右镜像反转！开始嗅探吧！',
  toastShoppingPeek: '快记住麻薯心愿单里的宝贝藏在哪里！',
  toastPairsPeek: '快记住隐藏的玩具、零食与花朵位置！',
  toastGoodBark: '汪得漂亮！小访客把卡片放下飞走啦！',
  toastDecoySock: '踩到灰尘臭袜子啦！麻薯打了个喷嚏（多扣1步）。',
  toastBreezeSwap: '一阵微风拂过！两张卡片悄悄互换了位置！',
  toastBirdTrap: '一只小鸟落在卡片上啦！快点「汪汪！」赶走它！',
  toastButterflyTrap: '一只蝴蝶停在卡片上啦！快点「汪汪！」赶走它！',
  toastPetMochi: '麻薯开心地摇起了小尾巴！♥',
  floatWoof: '汪汪！',
  floatWoofBonus: '汪汪！+50',
  floatPressBark: '快按「汪汪！」赶走它！',
  floatDecoy: '阿嚏！-1 额外步数',
  floatGolden: '黄金零食！+150 & +2步',
  floatNotOnList: '不在心愿单里！',
  praises: ['嗅觉超赞！', '聪明小狗！', '超强记忆！', '花园冠军！', '温馨大胜！'],
  settings: {
    living_room: '温馨客厅',
    sunny_garden: '阳光花园',
    flower_market: '春日花市',
  },
  modes: {
    pairs: '气味配对',
    trail: '气味足迹',
    shopping: '花园心愿单',
  },
  twists: {
    mirror: '镜像反转',
    decoys: '干扰袜子',
    traps: '捣蛋访客',
    golden: '黄金零食',
    breeze: '微风换位',
  },
  items: {
    item_bone: '骨头饼干',
    item_ball: '网球',
    item_duck: '小黄鸭',
    item_yarn: '毛线球',
    item_sunflower: '向日葵',
    item_rose: '花园玫瑰',
    item_teacup: '碎花茶杯',
    item_golden_treat: '黄金零食',
    item_decoy: '灰尘臭袜子',
  },
};

const EN: TranslationTable = {
  gameTitle: 'Shih Tzu Puzzle Garden',
  titleSubtitle: 'Explore sunlit rooms, gardens, and flower markets with Mochi in an endless brain-training memory adventure.',
  bestStreak: 'Best Streak',
  avgStepsLeft: 'Avg Steps Left',
  bestScore: 'Best Score',
  playEndless: 'Play Endless Mode',
  leaderboard: '🏆 Leaderboard',
  howToPlay: '? How to Play',
  hudRound: 'Round',
  hudStepsLeft: 'Steps Left',
  hudScore: 'Score',
  hudStreak: 'Streak',
  btnRanks: '🏆 Ranks',
  btnGuide: '? Guide',
  btnSound: '🔊 Sound',
  btnMuted: '🔇 Muted',
  btnLangToggle: '中文/EN',
  btnLangAria: 'Switch Language',
  btnReady: 'Ready! Start Sniffing',
  btnBark: '🐾 Bark!',
  btnBarkUrgent: '🐾 Bark to Shoo!',
  shortcutSpace: ' (Space)',
  howToTitle: 'How to Play',
  howToSubtitle: 'A gentle daily workout for memory & observation',
  howToStep1Title: '1. Peek & Remember:',
  howToStep1Body: 'Each round briefly reveals the hidden toys, treats, flowers, or a numbered scent trail before flipping over.',
  howToStep2Title: '2. Tap to Sniff:',
  howToStep2Body: 'Tap any tile to send Mochi over to flip it. Finish the puzzle before your <strong>Steps Left</strong> run out!',
  howToStep3Title: '3. Bark at Visitors:',
  howToStep3Body: 'Playful birds and butterflies sometimes swoop in to guard a tile. Press <strong>Bark!</strong> (or <strong>Space</strong>) so Mochi scares them off and drops the tile!',
  howToStep4Title: '4. Endless Twists:',
  howToStep4Body: 'Watch for <strong>Golden Treats</strong> (+2 steps &amp; bonus points), <strong>Decoy Socks</strong> (-1 extra step), and <strong>Mirror Twists</strong>!',
  btnCloseHowTo: "Got It, Let's Play!",
  rcPointsLabel: 'Round Points',
  rcStepsLabel: 'Steps Remaining',
  rcStreakLabel: 'Win Streak',
  rcTotalLabel: 'Total Score',
  btnNextRound: 'Next Round →',
  goTitle: 'Time for a Cozy Nap!',
  goScoreLabel: 'Final Score',
  goStreakLabel: 'Run Streak',
  goAvgStepsLabel: 'Avg Steps Left',
  goBestStreakLabel: 'Best Streak',
  btnPlayAgain: 'Play Again',
  btnDailyLeaderboard: '🏆 Daily Leaderboard',
  lbTitle: 'Daily Streak Leaderboard',
  lbDefaultSubtitle: 'Ranked by consecutive win streak & avg. remaining steps',
  lbYourNickname: 'Your Nickname:',
  lbSave: 'Save',
  lbColPlayer: 'Player',
  lbColStreak: 'Streak',
  lbColAvgSteps: 'Avg Steps',
  lbColScore: 'Score',
  btnBackToGarden: 'Back to Garden',
  defaultNickname: 'GardenFriend',
  youTag: ' (You)',
  toastNicknameSaved: 'Nickname saved!',
  toastFirstRound: 'Peek at the tiles, tap to sniff pairs, and press Bark! if a bird swoops in!',
  toastMirrorPeek: 'Mirror Twist! Watch closely — the board will mirror!',
  toastMirrorFlipped: 'Board mirrored left-to-right! Now start sniffing!',
  toastShoppingPeek: "Memorize where Mochi's wish-list items are hiding!",
  toastPairsPeek: 'Peek and remember the hidden toys & treats!',
  toastGoodBark: 'Good bark! Visitor dropped the tile!',
  toastDecoySock: 'Dusty decoy sock! Mochi sneezed (-1 extra step).',
  toastBreezeSwap: 'Gentle Breeze! Two tiles gracefully swapped places!',
  toastBirdTrap: 'A cheerful songbird landed on a tile! Press Bark! to shoo it!',
  toastButterflyTrap: 'A butterfly landed on a tile! Press Bark! to shoo it!',
  toastPetMochi: 'Mochi wags happily! ♥',
  floatWoof: 'Woof!',
  floatWoofBonus: 'Woof! +50',
  floatPressBark: 'Press Bark! to shoo!',
  floatDecoy: 'Achoo! -1 Extra Step',
  floatGolden: 'Golden Treat! +150 & +2 Steps',
  floatNotOnList: 'Not on list!',
  praises: ['Wonderful Nose!', 'Clever Pup!', 'Brilliant Memory!', 'Garden Champion!', 'Cozy Victory!'],
  settings: {
    living_room: 'Living Room',
    sunny_garden: 'Sunny Garden',
    flower_market: 'Flower Market',
  },
  modes: {
    pairs: 'Scent Pairs',
    trail: 'Scent Trail',
    shopping: 'Garden Wish List',
  },
  twists: {
    mirror: 'Mirror Twist',
    decoys: 'Decoy Socks',
    traps: 'Swooping Visitors',
    golden: 'Golden Treat',
    breeze: 'Breeze Swap',
  },
  items: {
    item_bone: 'Bone Biscuit',
    item_ball: 'Tennis Ball',
    item_duck: 'Rubber Duck',
    item_yarn: 'Yarn Ball',
    item_sunflower: 'Sunflower',
    item_rose: 'Garden Rose',
    item_teacup: 'Floral Teacup',
    item_golden_treat: 'Golden Treat',
    item_decoy: 'Dusty Sock',
  },
};

export function getTable(lang: Lang = currentLang): TranslationTable {
  return lang === 'zh' ? ZH : EN;
}

export function t<K extends keyof TranslationTable>(key: K): TranslationTable[K] {
  return getTable()[key];
}

export function getSettingLabel(setting: SettingKey, lang: Lang = currentLang): string {
  return getTable(lang).settings[setting];
}

export function getModeLabel(mode: PuzzleMode, lang: Lang = currentLang): string {
  return getTable(lang).modes[mode];
}

export function getItemLabel(item: ItemKey, lang: Lang = currentLang): string {
  return getTable(lang).items[item];
}

export function getTwistLabel(twist: TwistTag, lang: Lang = currentLang): string {
  return getTable(lang).twists[twist];
}

export function getObjectiveText(mode: PuzzleMode, trailLength: number, lang: Lang = currentLang): string {
  if (lang === 'zh') {
    if (mode === 'pairs') return '找出所有隐藏的玩具、零食与花朵配对';
    if (mode === 'trail') return `按顺序追踪麻薯的数字气味足迹 (1 到 ${trailLength})`;
    return '根据上方心愿单嗅出麻薯想要的宝贝';
  }
  if (mode === 'pairs') return 'Match all hidden pairs of toys, treats & flowers';
  if (mode === 'trail') return `Trace Mochi's numbered scent trail (1 to ${trailLength})`;
  return "Sniff out Mochi's wish-list items above";
}

export function formatTrailPeekToast(trailLength: number, lang: Lang = currentLang): string {
  return lang === 'zh'
    ? `记住数字气味足迹的顺序 (1 到 ${trailLength})！`
    : `Memorize the numbered scent trail (1 to ${trailLength})!`;
}

export function formatMatchFloat(pts: number, lang: Lang = currentLang): string {
  return lang === 'zh' ? `配对成功！+${pts}` : `Match! +${pts}`;
}

export function formatTrailHitFloat(idx: number, pts: number, lang: Lang = currentLang): string {
  return lang === 'zh' ? `足迹 #${idx}！+${pts}` : `Trail #${idx}! +${pts}`;
}

export function formatTrailNeedFloat(idx: number, lang: Lang = currentLang): string {
  return lang === 'zh' ? `需要足迹 #${idx}` : `Need Trail #${idx}`;
}

export function formatFoundItemFloat(itemKey: ItemKey, pts: number, lang: Lang = currentLang): string {
  const label = getItemLabel(itemKey, lang);
  return lang === 'zh' ? `找到${label}！+${pts}` : `Found ${label}! +${pts}`;
}

export function formatRoundClearSubtitle(roundNumber: number, setting: SettingKey, lang: Lang = currentLang): string {
  const settingLabel = getSettingLabel(setting, lang);
  return lang === 'zh'
    ? `第 ${roundNumber} 关（${settingLabel}）通关！`
    : `Round ${roundNumber} (${settingLabel}) Complete`;
}

export function formatStreakValue(streak: number, lang: Lang = currentLang): string {
  return lang === 'zh' ? `连胜 ${streak} 关` : `${streak} in a row`;
}

export function formatGameOverSubtitle(roundNumber: number, lang: Lang = currentLang): string {
  return lang === 'zh'
    ? `麻薯在第 ${roundNumber} 关耗尽了耐心步数，先休息一下吧。`
    : `Mochi ran out of patience steps on Round ${roundNumber}.`;
}

export function formatTodayLeaderboardSubtitle(lang: Lang = currentLang): string {
  const now = new Date();
  if (lang === 'zh') {
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const d = now.getDate();
    return `每日俱乐部 • ${y}年${m}月${d}日 • 按连胜与平均余步排名`;
  }
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `Daily Club • ${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()} • Ranked by Streak & Avg Steps Left`;
}
