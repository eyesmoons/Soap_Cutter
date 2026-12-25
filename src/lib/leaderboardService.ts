import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { SOAP_CATALOG } from '../data/soaps';
import type { ReliefRecord, SoapId } from '../types/soap';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  avatarInitial: string;
  avatarUrl: string;
  wechatLinked: boolean;
  totalBars: number;
  totalSlices: number;
  todayBars: number;
  todayKey: string;
  favoriteSoapId: SoapId;
  circleCode: string;
  visibility: 'public';
}

export interface FriendCircle {
  code: string;
  name: string;
  ownerId: string;
  ownerName: string;
}

const VALID_SOAP_IDS = new Set<string>(SOAP_CATALOG.map((s) => s.id));

export function sanitizeDisplayName(name: string): string {
  const cleaned = name.trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : '手账切皂友';
}

export function sanitizeAvatarInitial(name: string): string {
  const first = Array.from(sanitizeDisplayName(name))[0] || '皂';
  return first.slice(0, 2);
}

export function sanitizeHttpsUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim().replace(/^http:\/\//i, 'https://');
  return trimmed.startsWith('https://') ? trimmed.slice(0, 500) : '';
}

export function sanitizeCircleCode(code?: string | null): string {
  if (!code) return '';
  return code
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

export function sanitizeSoapId(soapId: string): SoapId {
  return VALID_SOAP_IDS.has(soapId) ? (soapId as SoapId) : 'sea-salt-mint';
}

export function getTodayDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function generateCircleCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function computeLocalLeaderboardStats(records: ReliefRecord[], fallbackSoapId: SoapId) {
  const todayKey = getTodayDateKey();
  const totalBars = Math.min(100000, records.length);
  const totalSlices = Math.min(
    10000000,
    records.reduce((sum, r) => sum + Math.max(0, Math.round(r.slicesCount)), 0)
  );
  const todayBars = Math.min(
    1000,
    records.filter((r) => r.createdAt.slice(0, 10) === todayKey).length
  );

  // Pick most frequently carved soap
  const counts: Record<string, number> = {};
  for (const r of records) {
    counts[r.soapId] = (counts[r.soapId] ?? 0) + 1;
  }
  let fav: SoapId = fallbackSoapId;
  let maxC = 0;
  for (const [sid, count] of Object.entries(counts)) {
    if (count > maxC && VALID_SOAP_IDS.has(sid)) {
      maxC = count;
      fav = sid as SoapId;
    }
  }

  return {
    totalBars,
    totalSlices,
    todayBars,
    todayKey,
    favoriteSoapId: sanitizeSoapId(fav),
  };
}

export async function upsertLeaderboardProfile(input: {
  uid: string;
  displayName: string;
  avatarUrl?: string | null;
  wechatLinked: boolean;
  totalBars: number;
  totalSlices: number;
  todayBars: number;
  todayKey: string;
  favoriteSoapId: SoapId;
  circleCode: string;
}): Promise<void> {
  const path = `leaderboard/${input.uid}`;
  const ref = doc(db, 'leaderboard', input.uid);

  const safeName = sanitizeDisplayName(input.displayName);
  const safeInitial = sanitizeAvatarInitial(safeName);
  const safeAvatar = sanitizeHttpsUrl(input.avatarUrl);
  const safeCircle = sanitizeCircleCode(input.circleCode);
  const safeSoap = sanitizeSoapId(input.favoriteSoapId);
  const safeBars = Math.max(0, Math.min(100000, Math.round(input.totalBars)));
  const safeSlices = Math.max(0, Math.min(10000000, Math.round(input.totalSlices)));
  const safeTodayBars = Math.max(0, Math.min(1000, Math.round(input.todayBars)));
  const safeTodayKey = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.todayKey)
    ? input.todayKey
    : getTodayDateKey();

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: input.uid,
        displayName: safeName,
        avatarInitial: safeInitial,
        avatarUrl: safeAvatar,
        wechatLinked: Boolean(input.wechatLinked),
        totalBars: safeBars,
        totalSlices: safeSlices,
        todayBars: safeTodayBars,
        todayKey: safeTodayKey,
        favoriteSoapId: safeSoap,
        circleCode: safeCircle,
        visibility: 'public',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      // Preserve higher cloud totals if user switched devices
      const mergedBars = Math.max(
        safeBars,
        typeof existing['totalBars'] === 'number' ? existing['totalBars'] : 0
      );
      const mergedSlices = Math.max(
        safeSlices,
        typeof existing['totalSlices'] === 'number' ? existing['totalSlices'] : 0
      );
      const mergedTodayBars =
        existing['todayKey'] === safeTodayKey && typeof existing['todayBars'] === 'number'
          ? Math.max(safeTodayBars, existing['todayBars'])
          : safeTodayBars;

      await updateDoc(ref, {
        displayName: safeName,
        avatarInitial: safeInitial,
        avatarUrl: safeAvatar,
        wechatLinked: Boolean(input.wechatLinked),
        totalBars: mergedBars,
        totalSlices: mergedSlices,
        todayBars: mergedTodayBars,
        todayKey: safeTodayKey,
        favoriteSoapId: safeSoap,
        circleCode: safeCircle,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUserReliefRecordToCloud(
  uid: string,
  record: ReliefRecord
): Promise<void> {
  const safeId = record.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `rec-${Date.now()}`;
  const path = `users/${uid}/reliefRecords/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'reliefRecords', safeId), {
      ownerId: uid,
      soapId: sanitizeSoapId(record.soapId),
      mode: record.mode === 'cube' ? 'cube' : 'ribbon',
      slicesCount: Math.max(1, Math.min(500, Math.round(record.slicesCount))),
      durationSeconds: Math.max(1, Math.min(7200, Math.round(record.durationSeconds))),
      quote: record.quote.trim().slice(0, 120) || '指尖清脆片刻，替大脑温柔重启。',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserCloudRecords(uid: string): Promise<ReliefRecord[]> {
  const path = `users/${uid}/reliefRecords`;
  try {
    const q = query(
      collection(db, 'users', uid, 'reliefRecords'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const items: ReliefRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const createdAtTs = d['createdAt'] as { toDate?: () => Date } | undefined;
      items.push({
        id: docSnap.id,
        soapId: sanitizeSoapId(String(d['soapId'] || 'sea-salt-mint')),
        mode: d['mode'] === 'cube' ? 'cube' : 'ribbon',
        slicesCount: typeof d['slicesCount'] === 'number' ? d['slicesCount'] : 18,
        durationSeconds: typeof d['durationSeconds'] === 'number' ? d['durationSeconds'] : 30,
        quote: typeof d['quote'] === 'string' ? d['quote'] : '',
        createdAt: createdAtTs?.toDate ? createdAtTs.toDate().toISOString() : new Date().toISOString(),
      });
    });
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFriendCircle(
  uid: string,
  ownerName: string,
  circleName: string
): Promise<FriendCircle> {
  const code = generateCircleCode();
  const safeName = circleName.trim().slice(0, 24) || '好友切皂圈';
  const safeOwnerName = sanitizeDisplayName(ownerName);
  const path = `circles/${code}`;

  try {
    await setDoc(doc(db, 'circles', code), {
      code,
      name: safeName,
      ownerId: uid,
      ownerName: safeOwnerName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      code,
      name: safeName,
      ownerId: uid,
      ownerName: safeOwnerName,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function lookupFriendCircle(rawCode: string): Promise<FriendCircle | null> {
  const code = sanitizeCircleCode(rawCode);
  if (code.length < 4) return null;
  const path = `circles/${code}`;
  try {
    const snap = await getDoc(doc(db, 'circles', code));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      code: String(d['code'] || code),
      name: String(d['name'] || '好友切皂圈'),
      ownerId: String(d['ownerId'] || ''),
      ownerName: String(d['ownerName'] || '好友'),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribePublicLeaderboard(
  onData: (entries: LeaderboardEntry[]) => void
): Unsubscribe {
  const path = 'leaderboard';
  const q = query(
    collection(db, 'leaderboard'),
    where('visibility', '==', 'public'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const entries: LeaderboardEntry[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        entries.push({
          uid: String(d['uid'] || docSnap.id),
          displayName: String(d['displayName'] || '切皂友'),
          avatarInitial: String(d['avatarInitial'] || '皂'),
          avatarUrl: typeof d['avatarUrl'] === 'string' ? d['avatarUrl'] : '',
          wechatLinked: Boolean(d['wechatLinked']),
          totalBars: typeof d['totalBars'] === 'number' ? d['totalBars'] : 0,
          totalSlices: typeof d['totalSlices'] === 'number' ? d['totalSlices'] : 0,
          todayBars: typeof d['todayBars'] === 'number' ? d['todayBars'] : 0,
          todayKey: typeof d['todayKey'] === 'string' ? d['todayKey'] : '',
          favoriteSoapId: sanitizeSoapId(String(d['favoriteSoapId'] || 'sea-salt-mint')),
          circleCode: typeof d['circleCode'] === 'string' ? d['circleCode'] : '',
          visibility: 'public',
        });
      });
      onData(entries);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
