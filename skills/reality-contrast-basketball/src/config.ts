export type BasketballTheme = 'paper' | 'clean' | 'dark';
export type BasketballVisualLayout = 'trajectory_web' | 'court_drift';
export type BasketballCharacterStyle = 'comic_athlete' | 'panda_ball' | 'hoodie_kid';

export interface BasketballContrastConfig {
  scenePreset: 'basketball';
  theme: BasketballTheme;
  visualLayout: BasketballVisualLayout;
  characterStyle: BasketballCharacterStyle;
  brandName: string;
  mainTitle: string;
  topLabel: string;
  topResultBadge: string;
  topCountText: string;
  bottomLabel: string;
  bottomMissPrefix: string;
  bottomTargetCount: number;
  bottomUnit: string;
  bottomResultBadge: string;
  endingPunchline: string;
  footerDisclaimer: string;
  characterBodyColor: string;
  characterShortsColor: string;
  enableAudio: boolean;
  creatorAvatarAsset?: string;
  audioAsset?: string;
}

export const DEFAULT_BASKETBALL_CONFIG: BasketballContrastConfig = {
  scenePreset: 'basketball',
  theme: 'paper',
  visualLayout: 'trajectory_web',
  characterStyle: 'comic_athlete',
  brandName: '',
  mainTitle: '把一个项目做成',
  topLabel: '想象中',
  topResultBadge: '就进了',
  topCountText: '1 次出手',
  bottomLabel: '现实里',
  bottomMissPrefix: '投丢',
  bottomTargetCount: 1000,
  bottomUnit: '次',
  bottomResultBadge: '进了',
  endingPunchline: '继续投。',
  footerDisclaimer: '动画演绎 · 次数为叙事示意',
  characterBodyColor: '#F97316',
  characterShortsColor: '#18181B',
  enableAudio: true,
};

export function resolveConfig(
  partial?: Partial<BasketballContrastConfig>
): BasketballContrastConfig {
  const merged: BasketballContrastConfig = {
    ...DEFAULT_BASKETBALL_CONFIG,
    ...partial,
  };

  const rawCount =
    typeof partial?.bottomTargetCount === 'number' &&
    Number.isFinite(partial.bottomTargetCount)
      ? partial.bottomTargetCount
      : DEFAULT_BASKETBALL_CONFIG.bottomTargetCount;
  merged.bottomTargetCount = Math.min(1000000, Math.max(10, Math.round(rawCount)));

  if (
    merged.theme !== 'paper' &&
    merged.theme !== 'clean' &&
    merged.theme !== 'dark'
  ) {
    merged.theme = DEFAULT_BASKETBALL_CONFIG.theme;
  }

  if (
    merged.visualLayout !== 'trajectory_web' &&
    merged.visualLayout !== 'court_drift'
  ) {
    merged.visualLayout = DEFAULT_BASKETBALL_CONFIG.visualLayout;
  }

  if (
    merged.characterStyle !== 'comic_athlete' &&
    merged.characterStyle !== 'panda_ball' &&
    merged.characterStyle !== 'hoodie_kid'
  ) {
    merged.characterStyle = DEFAULT_BASKETBALL_CONFIG.characterStyle;
  }

  merged.brandName = typeof merged.brandName === 'string' ? merged.brandName : '';
  merged.mainTitle =
    typeof merged.mainTitle === 'string' && merged.mainTitle.trim()
      ? merged.mainTitle.trim()
      : DEFAULT_BASKETBALL_CONFIG.mainTitle;

  return merged;
}
