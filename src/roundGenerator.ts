import { getModeLabel, getObjectiveText, getSettingLabel } from './i18n';
import type { ItemKey, ItemMeta, PuzzleMode, RoundConfig, SettingKey, TileSpec, TwistTag } from './types';

export const STANDARD_ITEMS: ItemMeta[] = [
  { key: 'item_bone', label: 'Bone Biscuit' },
  { key: 'item_ball', label: 'Tennis Ball' },
  { key: 'item_duck', label: 'Rubber Duck' },
  { key: 'item_yarn', label: 'Yarn Ball' },
  { key: 'item_sunflower', label: 'Sunflower' },
  { key: 'item_rose', label: 'Garden Rose' },
  { key: 'item_teacup', label: 'Floral Teacup' },
];

export const ITEM_LABELS: Record<ItemKey, string> = {
  item_bone: 'Bone Biscuit',
  item_ball: 'Tennis Ball',
  item_duck: 'Rubber Duck',
  item_yarn: 'Yarn Ball',
  item_sunflower: 'Sunflower',
  item_rose: 'Garden Rose',
  item_teacup: 'Floral Teacup',
  item_golden_treat: 'Golden Treat',
  item_decoy: 'Dusty Sock',
};

interface SettingDef {
  key: SettingKey;
  bgKey: string;
}

const SETTINGS: SettingDef[] = [
  { key: 'living_room', bgKey: 'bg_living_room' },
  { key: 'sunny_garden', bgKey: 'bg_sunny_garden' },
  { key: 'flower_market', bgKey: 'bg_flower_market' },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickModeForRound(roundNumber: number): PuzzleMode {
  if (roundNumber === 1) return 'pairs';
  if (roundNumber === 2) return 'pairs';
  if (roundNumber === 3) return 'trail';
  if (roundNumber === 4) return 'shopping';
  const cycle: PuzzleMode[] = ['pairs', 'trail', 'shopping'];
  // Rotate modes with slight variety so consecutive rounds always feel fresh
  return cycle[(roundNumber - 1 + Math.floor(roundNumber / 4)) % cycle.length];
}

function getGridDimensions(roundNumber: number): { rows: number; cols: number } {
  if (roundNumber === 1) return { rows: 3, cols: 3 }; // 9 tiles — warm, welcoming start!
  if (roundNumber <= 4) return { rows: 3, cols: 4 }; // 12 tiles
  if (roundNumber <= 8) return { rows: 4, cols: 4 }; // 16 tiles
  return { rows: 4, cols: 5 }; // 20 tiles max so every tile stays large & readable
}

export function generateRoundConfig(roundNumber: number): RoundConfig {
  const settingDef = SETTINGS[(roundNumber - 1) % SETTINGS.length];
  const difficultyTier = Math.min(10, 1 + Math.floor((roundNumber - 1) / 2));
  const mode = pickModeForRound(roundNumber);
  const { rows, cols } = getGridDimensions(roundNumber);
  const totalTiles = rows * cols;

  // Assemble rotating twists for Infinity Game variety
  const twists: TwistTag[] = [];
  if (roundNumber === 1 || roundNumber % 2 === 1) {
    twists.push('golden');
  }
  if (roundNumber >= 2) {
    twists.push('traps');
  }
  if (roundNumber >= 2 && (roundNumber % 2 === 0 || roundNumber >= 5)) {
    twists.push('decoys');
  }
  if (roundNumber >= 3 && (roundNumber === 4 || roundNumber % 3 === 1)) {
    twists.push('mirror');
  }
  if (roundNumber >= 6 && roundNumber % 3 === 0) {
    twists.push('breeze');
  }

  const hasGolden = twists.includes('golden');
  const decoyCount = twists.includes('decoys')
    ? Math.min(3, 1 + Math.floor((roundNumber - 2) / 3))
    : 0;

  let tiles: TileSpec[] = [];
  let shoppingTargets: ItemKey[] = [];
  let trailLength = 0;
  let patienceSteps = 14;
  let peekDurationMs = 3400;

  const shuffledItems = shuffle(STANDARD_ITEMS.map((i) => i.key));

  if (mode === 'pairs') {

    // Fill slots with pairs + optional golden + decoys
    const specialSlots = (hasGolden ? 1 : 0) + decoyCount;
    const pairCount = Math.max(3, Math.floor((totalTiles - specialSlots) / 2));
    const slotList: Array<{ itemKey: ItemKey; isDecoy: boolean; isGolden: boolean }> = [];

    for (let p = 0; p < pairCount; p++) {
      const item = shuffledItems[p % shuffledItems.length];
      slotList.push({ itemKey: item, isDecoy: false, isGolden: false });
      slotList.push({ itemKey: item, isDecoy: false, isGolden: false });
    }
    if (hasGolden && slotList.length < totalTiles) {
      slotList.push({ itemKey: 'item_golden_treat', isDecoy: false, isGolden: true });
    }
    while (slotList.length < totalTiles) {
      slotList.push({ itemKey: 'item_decoy', isDecoy: true, isGolden: false });
    }

    const placed = shuffle(slotList);
    tiles = placed.map((entry, idx) => ({
      id: idx,
      row: Math.floor(idx / cols),
      col: idx % cols,
      itemKey: entry.itemKey,
      isDecoy: entry.isDecoy,
      isGolden: entry.isGolden,
      trailIndex: 0,
      isShoppingTarget: false,
    }));

    // Generous patience budget: 2 flips per pair + comfortable margin
    patienceSteps = pairCount * 2 + Math.max(5, 8 - Math.floor(difficultyTier / 3));
    peekDurationMs = Math.min(4800, 2900 + pairCount * 260);
  } else if (mode === 'trail') {
    trailLength = Math.min(7, 4 + Math.floor(difficultyTier / 2));

    // Build a connected neighbor path on the grid so it feels like a true scent trail!
    const pathIndices: number[] = [];
    const startIdx = Math.floor(Math.random() * totalTiles);
    pathIndices.push(startIdx);

    for (let step = 1; step < trailLength; step++) {
      const prev = pathIndices[pathIndices.length - 1];
      const pr = Math.floor(prev / cols);
      const pc = prev % cols;
      const neighbors: number[] = [];
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = pr + dr;
        const nc = pc + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
          const nIdx = nr * cols + nc;
          if (!pathIndices.includes(nIdx)) neighbors.push(nIdx);
        }
      }
      if (neighbors.length > 0) {
        pathIndices.push(neighbors[Math.floor(Math.random() * neighbors.length)]);
      } else {
        // Fallback to any unvisited tile if boxed in
        const remaining = Array.from({ length: totalTiles }, (_, i) => i).filter(
          (i) => !pathIndices.includes(i),
        );
        if (remaining.length > 0) {
          pathIndices.push(remaining[Math.floor(Math.random() * remaining.length)]);
        }
      }
    }
    trailLength = pathIndices.length;

    const trailMap = new Map<number, number>();
    pathIndices.forEach((tileIdx, i) => trailMap.set(tileIdx, i + 1));

    const nonTrailIndices = shuffle(
      Array.from({ length: totalTiles }, (_, i) => i).filter((i) => !trailMap.has(i)),
    );
    const decoySet = new Set<number>(nonTrailIndices.slice(0, Math.min(decoyCount, nonTrailIndices.length)));
    const goldenIdx =
      hasGolden && nonTrailIndices.length > decoySet.size ? nonTrailIndices[decoySet.size] : -1;

    tiles = Array.from({ length: totalTiles }, (_, idx) => {
      const tStep = trailMap.get(idx) ?? 0;
      const isDecoy = decoySet.has(idx);
      const isGolden = idx === goldenIdx;
      let itemKey: ItemKey = shuffledItems[idx % shuffledItems.length];
      if (tStep === trailLength) {
        itemKey = 'item_golden_treat';
      } else if (tStep > 0) {
        itemKey = shuffledItems[(tStep - 1) % shuffledItems.length];
      } else if (isDecoy) {
        itemKey = 'item_decoy';
      } else if (isGolden) {
        itemKey = 'item_golden_treat';
      }
      return {
        id: idx,
        row: Math.floor(idx / cols),
        col: idx % cols,
        itemKey,
        isDecoy,
        isGolden,
        trailIndex: tStep,
        isShoppingTarget: false,
      };
    });

    patienceSteps = trailLength + Math.max(5, 7 - Math.floor(difficultyTier / 4));
    peekDurationMs = Math.min(5200, 3200 + trailLength * 320);
  } else {
    // 'shopping' — Cozy Target Hunt
    const targetCount = Math.min(5, 3 + Math.floor(difficultyTier / 3));
    shoppingTargets = shuffledItems.slice(0, targetCount);

    const fillerItems = shuffledItems.slice(targetCount);
    const slotList: Array<{ itemKey: ItemKey; isDecoy: boolean; isGolden: boolean; isTarget: boolean }> = [];

    for (const target of shoppingTargets) {
      slotList.push({ itemKey: target, isDecoy: false, isGolden: false, isTarget: true });
    }
    if (hasGolden && slotList.length < totalTiles) {
      slotList.push({ itemKey: 'item_golden_treat', isDecoy: false, isGolden: true, isTarget: false });
    }
    for (let d = 0; d < decoyCount && slotList.length < totalTiles; d++) {
      slotList.push({ itemKey: 'item_decoy', isDecoy: true, isGolden: false, isTarget: false });
    }
    let fIdx = 0;
    while (slotList.length < totalTiles) {
      const filler = fillerItems.length > 0 ? fillerItems[fIdx % fillerItems.length] : 'item_teacup';
      slotList.push({ itemKey: filler, isDecoy: false, isGolden: false, isTarget: false });
      fIdx++;
    }

    const placed = shuffle(slotList);
    tiles = placed.map((entry, idx) => ({
      id: idx,
      row: Math.floor(idx / cols),
      col: idx % cols,
      itemKey: entry.itemKey,
      isDecoy: entry.isDecoy,
      isGolden: entry.isGolden,
      trailIndex: 0,
      isShoppingTarget: entry.isTarget,
    }));

    patienceSteps = targetCount + Math.max(6, 8 - Math.floor(difficultyTier / 4));
    peekDurationMs = Math.min(5000, 3200 + targetCount * 350);
  }

  const trapIntervalMs = Math.max(6500, 12500 - difficultyTier * 600);

  return {
    roundNumber,
    difficultyTier,
    setting: settingDef.key,
    settingLabel: getSettingLabel(settingDef.key),
    bgKey: settingDef.bgKey,
    mode,
    modeLabel: getModeLabel(mode),
    objectiveText: getObjectiveText(mode, trailLength),
    rows,
    cols,
    patienceSteps,
    peekDurationMs,
    twists,
    tiles,
    shoppingTargets,
    trailLength,
    trapIntervalMs,
  };
}
