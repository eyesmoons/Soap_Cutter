export type SoapId =
  | 'sea-salt-mint'
  | 'white-peach'
  | 'oat-honey'
  | 'lavender-cream'
  | 'matcha-latte'
  | 'osmanthus-amber';

export type CarveMode = 'ribbon' | 'cube';

export type MobileTab = 'carve' | 'rank' | 'journal';

export interface SoapItem {
  id: SoapId;
  name: string;
  scentNote: string;
  stampText: string;
  textureLabel: string;
  baseColor: string;
  topHighlight: string;
  sideColor: string;
  deepSideColor: string;
  swirlColor: string;
  fleckColor: string;
  shavingColor: string;
  crispness: number; // Audio pitch/crispness multiplier (0.85 - 1.25)
  quotes: string[];
}

export interface ReliefRecord {
  id: string;
  soapId: SoapId;
  mode: CarveMode;
  slicesCount: number;
  durationSeconds: number;
  quote: string;
  createdAt: string; // ISO string
}

export interface SoapPreferences {
  soapId: SoapId;
  mode: CarveMode;
  soundEnabled: boolean;
  hapticEnabled: boolean;
  circleCode: string;
  customDisplayName: string;
}
