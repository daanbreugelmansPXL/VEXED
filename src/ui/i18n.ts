import type { LanguageCode } from '../profile/storage';

export interface UiStrings {
  tagline: string;
  play: string;
  armory: string;
  settings: string;
  back: string;
  souls: string;
  launch: string;
  campaign: string;
  campaignSub: string;
  endless: string;
  duel: string;
  comingSoon: string;
  dailySeed: string;
  random: string;
  customSeed: string;
  activeDeck: string;
  editDeck: string;
  deckSlots: string;
  unlockWave5: string;
  unlockWave10: string;
  equipped: string;
  equip: string;
  remove: string;
  unlock: string;
  needSouls: string;
  deckFull: string;
  dmg: string;
  rate: string;
  range: string;
  livePreview: string;
  musicVolume: string;
  sfxVolume: string;
  muteAll: string;
  language: string;
  screenShake: string;
  on: string;
  off: string;
  devTools: string;
  unlockAll: string;
  resetProfile: string;
  wave: string;
  prep: string;
  nextWave: string;
  ecoCycle: string;
  vexPower: string;
  soulTithe: string;
  sanctumHeld: string;
  sanctumBreached: string;
  newRecord: string;
  newSlotUnlocked: string;
  retry: string;
  home: string;
  kills: string;
  vexKills: string;
  chemProcs: string;
  peakEco: string;
  runtime: string;
  totalDmg: string;
  evolutions: string;
  evolve: string;
  evolved: string;
  sell: string;
  targeting: string;
  locked: string;
  maxed: string;
  bestWave: string;
  victories: string;
}

const EN_STRINGS: UiStrings = {
  tagline: 'BUILD · CURSE · BREAK',
  play: 'PLAY',
  armory: 'ARMORY',
  settings: 'SETTINGS',
  back: 'BACK',
  souls: 'SOULS',
  launch: 'LAUNCH',
  campaign: 'CAMPAIGN',
  campaignSub: '15 WAVES · SANCTUM',
  endless: 'ENDLESS',
  duel: '1v1 DUEL',
  comingSoon: 'COMING SOON',
  dailySeed: 'DAILY',
  random: 'RANDOM',
  customSeed: 'SEED',
  activeDeck: 'ACTIVE DECK',
  editDeck: 'EDIT',
  deckSlots: 'DECK SLOTS',
  unlockWave5: 'WAVE 5',
  unlockWave10: 'WAVE 10',
  equipped: 'EQUIPPED',
  equip: 'EQUIP',
  remove: 'REMOVE',
  unlock: 'UNLOCK',
  needSouls: 'NEED SOULS',
  deckFull: 'DECK FULL',
  dmg: 'DMG',
  rate: 'RATE',
  range: 'RNG',
  livePreview: 'LIVE FIRE',
  musicVolume: 'MUSIC VOLUME',
  sfxVolume: 'SFX VOLUME',
  muteAll: 'MUTE AUDIO',
  language: 'LANGUAGE',
  screenShake: 'SCREEN SHAKE',
  on: 'ON',
  off: 'OFF',
  devTools: 'DEVELOPER',
  unlockAll: 'DEV: UNLOCK ALL',
  resetProfile: 'RESET PROFILE',
  wave: 'WAVE',
  prep: 'PREP',
  nextWave: 'NEXT WAVE',
  ecoCycle: 'ECO PULSE',
  vexPower: 'VEX',
  soulTithe: 'TITHE',
  sanctumHeld: 'SANCTUM HELD',
  sanctumBreached: 'SANCTUM BREACHED',
  newRecord: 'NEW RECORD',
  newSlotUnlocked: 'NEW DECK SLOT UNLOCKED!',
  retry: 'RETRY',
  home: 'HOME',
  kills: 'KILLS',
  vexKills: 'VEX KILLS',
  chemProcs: 'CHEMISTRY',
  peakEco: 'PEAK ECO',
  runtime: 'TIME',
  totalDmg: 'TOTAL DMG',
  evolutions: 'EVOLUTIONS',
  evolve: 'EVOLVE',
  evolved: 'EVOLVED',
  sell: 'SELL',
  targeting: 'TARGET',
  locked: 'LOCKED',
  maxed: 'MAX',
  bestWave: 'BEST WAVE',
  victories: 'WINS',
};

const NL_STRINGS: UiStrings = {
  tagline: 'BOUW · VERVLOEK · BREEK',
  play: 'SPELEN',
  armory: 'ARSENAAL',
  settings: 'INSTELLINGEN',
  back: 'TERUG',
  souls: 'ZIELEN',
  launch: 'START RUN',
  campaign: 'CAMPAGNE',
  campaignSub: '15 GOLVEN · SANCTUM',
  endless: 'EINDELOOS',
  duel: '1v1 DUEL',
  comingSoon: 'BINNENKORT',
  dailySeed: 'DAGELIJKS',
  random: 'WILLEKEURIG',
  customSeed: 'SEED',
  activeDeck: 'ACTIEF DECK',
  editDeck: 'BEWERK',
  deckSlots: 'DECK SLOTS',
  unlockWave5: 'GOLF 5',
  unlockWave10: 'GOLF 10',
  equipped: 'ACTIEF',
  equip: 'SELECTEER',
  remove: 'VERWIJDER',
  unlock: 'ONTGRENDEL',
  needSouls: 'TE WEINIG',
  deckFull: 'DECK VOL',
  dmg: 'SCHADE',
  rate: 'SNELH.',
  range: 'BEREIK',
  livePreview: 'LIVE VUUR',
  musicVolume: 'MUZIEK VOLUME',
  sfxVolume: 'SFX VOLUME',
  muteAll: 'GELUID DEMPEN',
  language: 'TAAL',
  screenShake: 'SCHERMSCHOK',
  on: 'AAN',
  off: 'UIT',
  devTools: 'ONTWIKKELAAR',
  unlockAll: 'DEV: ALLES VRIJ',
  resetProfile: 'RESET PROFIEL',
  wave: 'GOLF',
  prep: 'VOORBER.',
  nextWave: 'VOLGENDE',
  ecoCycle: 'ECO PULS',
  vexPower: 'VEX',
  soulTithe: 'TIENDE',
  sanctumHeld: 'SANCTUM BEHOUDEN',
  sanctumBreached: 'SANCTUM GEVALLEN',
  newRecord: 'NIEUW RECORD',
  newSlotUnlocked: 'NIEUW DECK SLOT VRIJ!',
  retry: 'OPNIEUW',
  home: 'MENU',
  kills: 'KILLS',
  vexKills: 'VEX KILLS',
  chemProcs: 'CHEMIE',
  peakEco: 'PIEK ECO',
  runtime: 'TIJD',
  totalDmg: 'TOT. SCHADE',
  evolutions: 'EVOLUTIES',
  evolve: 'EVOLUEER',
  evolved: 'GEËVOLUEERD',
  sell: 'VERKOOP',
  targeting: 'DOELWIT',
  locked: 'SLOT',
  maxed: 'MAX',
  bestWave: 'BESTE GOLF',
  victories: 'ZEGES',
};

export function getStrings(lang: LanguageCode): UiStrings {
  return lang === 'NL' ? NL_STRINGS : EN_STRINGS;
}
