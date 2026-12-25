import type { ReliefRecord, SoapPreferences } from '../types/soap';

const RECORDS_KEY = 'soap_slice_records_v1';
const PREFS_KEY = 'soap_slice_prefs_v1';

export const DEFAULT_PREFS: SoapPreferences = {
  soapId: 'sea-salt-mint',
  mode: 'ribbon',
  soundEnabled: true,
  hapticEnabled: true,
  circleCode: '',
  customDisplayName: '',
};

export function loadReliefRecords(): ReliefRecord[] {
  try {
    const raw = localStorage.getItem(RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReliefRecords(records: ReliefRecord[]) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSoapPreferences(): SoapPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveSoapPreferences(prefs: SoapPreferences) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
