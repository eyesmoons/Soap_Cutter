import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  BookOpen,
  Grid2x2,
  Layers,
  RotateCcw,
  Scissors,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HealingCardModal } from './components/HealingCardModal';
import { LeaderboardView, type WeChatAuthStatus } from './components/LeaderboardView';
import { ReliefJournalView } from './components/ReliefJournalView';
import { SoapCarvingCanvas } from './components/SoapCarvingCanvas';
import { SoapPickerSheet, SoapSwatchList } from './components/SoapPickerSheet';
import { getSoapById, pickQuoteForSoap } from './data/soaps';
import { asmrAudio, triggerHaptic } from './engine/asmrAudio';
import { auth, googleProvider } from './lib/firebase';
import {
  computeLocalLeaderboardStats,
  createFriendCircle,
  fetchUserCloudRecords,
  lookupFriendCircle,
  sanitizeCircleCode,
  saveUserReliefRecordToCloud,
  subscribePublicLeaderboard,
  upsertLeaderboardProfile,
  type FriendCircle,
  type LeaderboardEntry,
} from './lib/leaderboardService';
import type { CarveMode, MobileTab, ReliefRecord, SoapItem, SoapPreferences } from './types/soap';
import {
  loadReliefRecords,
  loadSoapPreferences,
  saveReliefRecords,
  saveSoapPreferences,
} from './utils/storage';

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MobileTab>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('circle')) return 'rank';
    }
    return 'carve';
  });

  const [prefs, setPrefs] = useState<SoapPreferences>(() => {
    const loaded = loadSoapPreferences();
    if (typeof window !== 'undefined') {
      const inviteParam = sanitizeCircleCode(
        new URLSearchParams(window.location.search).get('circle')
      );
      if (inviteParam.length >= 4) {
        return { ...loaded, circleCode: inviteParam };
      }
    }
    return loaded;
  });

  const [records, setRecords] = useState<ReliefRecord[]>(() => loadReliefRecords());

  // Auth & cloud leaderboard state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [wechatStatus, setWechatStatus] = useState<WeChatAuthStatus | null>(null);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [activeCircle, setActiveCircle] = useState<FriendCircle | null>(null);

  // Live carving session telemetry
  const [carvePercent, setCarvePercent] = useState(0);
  const [slicesCount, setSlicesCount] = useState(0);
  const [resetToken, setResetToken] = useState(0);

  // Overlays
  const [pickerOpen, setPickerOpen] = useState(false);
  const [modalRecordId, setModalRecordId] = useState<string | null>(null);
  const [modalFromCompletion, setModalFromCompletion] = useState(false);

  const activeSoap = useMemo(() => getSoapById(prefs.soapId), [prefs.soapId]);

  const effectiveDisplayName = useMemo(() => {
    if (prefs.customDisplayName.trim()) return prefs.customDisplayName.trim();
    if (wechatStatus?.connected && wechatStatus.profile?.nickname) {
      return wechatStatus.profile.nickname;
    }
    if (firebaseUser?.displayName) return firebaseUser.displayName;
    return '手账切皂友';
  }, [prefs.customDisplayName, wechatStatus, firebaseUser]);

  const effectiveAvatarUrl = useMemo(() => {
    if (wechatStatus?.connected && wechatStatus.profile?.avatarUrl) {
      return wechatStatus.profile.avatarUrl;
    }
    return firebaseUser?.photoURL || '';
  }, [wechatStatus, firebaseUser]);

  const todayCount = useMemo(() => {
    const today = getTodayKey();
    return records.filter((r) => r.createdAt.slice(0, 10) === today).length;
  }, [records]);

  const todaySlices = useMemo(() => {
    const today = getTodayKey();
    return records
      .filter((r) => r.createdAt.slice(0, 10) === today)
      .reduce((acc, r) => acc + r.slicesCount, 0);
  }, [records]);

  const modalRecord = useMemo(
    () => records.find((r) => r.id === modalRecordId) ?? null,
    [records, modalRecordId]
  );

  // Persist local preferences & records
  useEffect(() => {
    saveSoapPreferences(prefs);
  }, [prefs]);

  useEffect(() => {
    saveReliefRecords(records);
  }, [records]);

  // Fetch WeChat OAuth session status from Express backend
  const refreshWeChatStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/auth/wechat/status', { credentials: 'include' });
      if (!resp.ok) return;
      const data = (await resp.json()) as WeChatAuthStatus;
      setWechatStatus(data);
    } catch {
      // ignore transient network check errors
    }
  }, []);

  useEffect(() => {
    refreshWeChatStatus();
  }, [refreshWeChatStatus]);

  // Subscribe to Firebase Auth state readiness
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Sync leaderboard profile helper (called strictly on explicit actions / auth / bar completion)
  const syncMyLeaderboard = useCallback(
    async (
      user: User,
      nextRecords: ReliefRecord[],
      overrides?: {
        displayName?: string;
        avatarUrl?: string;
        wechatLinked?: boolean;
        circleCode?: string;
      }
    ) => {
      const stats = computeLocalLeaderboardStats(nextRecords, prefs.soapId);
      await upsertLeaderboardProfile({
        uid: user.uid,
        displayName: overrides?.displayName ?? effectiveDisplayName,
        avatarUrl: overrides?.avatarUrl ?? effectiveAvatarUrl,
        wechatLinked: overrides?.wechatLinked ?? Boolean(wechatStatus?.connected),
        totalBars: stats.totalBars,
        totalSlices: stats.totalSlices,
        todayBars: stats.todayBars,
        todayKey: stats.todayKey,
        favoriteSoapId: stats.favoriteSoapId,
        circleCode: overrides?.circleCode ?? prefs.circleCode,
      });
    },
    [prefs.soapId, prefs.circleCode, effectiveDisplayName, effectiveAvatarUrl, wechatStatus]
  );

  // Hydrate cloud records & attach live leaderboard listener once authenticated
  const uid = firebaseUser?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || !firebaseUser) {
      setLeaderboardEntries([]);
      return;
    }

    let cancelled = false;

    // 1. One-time merge of user's private cloud records
    fetchUserCloudRecords(uid)
      .then((cloudRecords) => {
        if (cancelled) return;
        setRecords((localRecords) => {
          const map = new Map<string, ReliefRecord>();
          for (const rec of cloudRecords) map.set(rec.id, rec);
          for (const rec of localRecords) map.set(rec.id, rec);
          const merged = Array.from(map.values()).sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
          // Sync merged stats to leaderboard once on login
          syncMyLeaderboard(firebaseUser, merged).catch(() => {});
          return merged;
        });
      })
      .catch(() => {
        // Handled by handleFirestoreError inside service
      });

    // 2. Live leaderboard subscription (strictly bounded with limit(80))
    const unsubscribe = subscribePublicLeaderboard((entries) => {
      if (!cancelled) {
        setLeaderboardEntries(entries);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, uid]);

  // Look up active friend circle metadata by exact invite code
  useEffect(() => {
    if (!authReady || !uid || !prefs.circleCode) {
      setActiveCircle(null);
      return;
    }
    let cancelled = false;
    lookupFriendCircle(prefs.circleCode)
      .then((circle) => {
        if (!cancelled) setActiveCircle(circle);
      })
      .catch(() => {
        if (!cancelled) setActiveCircle(null);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, prefs.circleCode]);

  const handleProgressChange = useCallback((percent: number, slices: number) => {
    setCarvePercent(percent);
    setSlicesCount(slices);
  }, []);

  const handleBarComplete = useCallback(
    (finalSlices: number, durationSeconds: number) => {
      const soap = getSoapById(prefs.soapId);
      const record: ReliefRecord = {
        id: `soap-${Date.now()}`,
        soapId: soap.id,
        mode: prefs.mode,
        slicesCount: finalSlices,
        durationSeconds,
        quote: pickQuoteForSoap(soap),
        createdAt: new Date().toISOString(),
      };
      const nextRecords = [record, ...records];
      setRecords(nextRecords);
      setModalRecordId(record.id);
      setModalFromCompletion(true);

      // Sync completed soap bar to Firestore if authenticated
      if (firebaseUser) {
        saveUserReliefRecordToCloud(firebaseUser.uid, record).catch(() => {});
        syncMyLeaderboard(firebaseUser, nextRecords).catch(() => {});
      }
    },
    [prefs.soapId, prefs.mode, records, firebaseUser, syncMyLeaderboard]
  );

  const handleSelectSoap = (soap: SoapItem) => {
    if (prefs.soundEnabled) asmrAudio.playSwitchSoft();
    triggerHaptic('light', prefs.hapticEnabled);
    setPrefs((p) => ({ ...p, soapId: soap.id }));
    setCarvePercent(0);
    setSlicesCount(0);
  };

  const handleSelectMode = (mode: CarveMode) => {
    if (mode === prefs.mode) return;
    if (prefs.soundEnabled) asmrAudio.playSwitchSoft();
    triggerHaptic('light', prefs.hapticEnabled);
    setPrefs((p) => ({ ...p, mode }));
  };

  const handleResetBar = () => {
    if (prefs.soundEnabled) asmrAudio.playSwitchSoft();
    setResetToken((n) => n + 1);
    setCarvePercent(0);
    setSlicesCount(0);
  };

  const handleToggleSound = () => {
    setPrefs((p) => {
      const next = !p.soundEnabled;
      if (next) asmrAudio.playSwitchSoft();
      return { ...p, soundEnabled: next };
    });
  };

  const handleToggleHaptic = () => {
    setPrefs((p) => {
      const next = !p.hapticEnabled;
      if (next) triggerHaptic('light', true);
      return { ...p, hapticEnabled: next };
    });
  };

  const handleUpdateQuote = (recordId: string, nextQuote: string) => {
    if (prefs.soundEnabled) asmrAudio.playSwitchSoft();
    setRecords((prev) =>
      prev.map((r) => (r.id === recordId ? { ...r, quote: nextQuote } : r))
    );
  };

  const handleStartNextBar = () => {
    setModalRecordId(null);
    setModalFromCompletion(false);
    handleResetBar();
  };

  const handleOpenHistoryCard = (record: ReliefRecord) => {
    setModalRecordId(record.id);
    setModalFromCompletion(false);
  };

  const handleSignInGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleSignOutGoogle = async () => {
    await signOut(auth);
  };

  const handleRefreshWeChatAndSync = useCallback(async () => {
    try {
      const resp = await fetch('/api/auth/wechat/status', { credentials: 'include' });
      if (!resp.ok) return;
      const data = (await resp.json()) as WeChatAuthStatus;
      setWechatStatus(data);
      if (data.connected && data.profile && firebaseUser) {
        await syncMyLeaderboard(firebaseUser, records, {
          displayName: prefs.customDisplayName.trim() || data.profile.nickname,
          avatarUrl: data.profile.avatarUrl || firebaseUser.photoURL || '',
          wechatLinked: true,
        });
      }
    } catch {
      // ignore
    }
  }, [firebaseUser, records, prefs.customDisplayName, syncMyLeaderboard]);

  const handleLogoutWeChat = async () => {
    try {
      await fetch('/api/auth/wechat/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      await refreshWeChatStatus();
      if (firebaseUser) {
        await syncMyLeaderboard(firebaseUser, records, {
          wechatLinked: false,
          avatarUrl: firebaseUser.photoURL || '',
        });
      }
    }
  };

  const handleUpdateNickname = async (nextName: string) => {
    const cleaned = nextName.trim().slice(0, 32);
    setPrefs((p) => ({ ...p, customDisplayName: cleaned }));
    if (firebaseUser) {
      await syncMyLeaderboard(firebaseUser, records, { displayName: cleaned });
    }
  };

  const handleCreateCircle = async (circleName: string) => {
    if (!firebaseUser) return;
    const created = await createFriendCircle(firebaseUser.uid, effectiveDisplayName, circleName);
    setActiveCircle(created);
    setPrefs((p) => ({ ...p, circleCode: created.code }));
    await syncMyLeaderboard(firebaseUser, records, { circleCode: created.code });
  };

  const handleJoinCircle = async (code: string): Promise<string | null> => {
    if (!firebaseUser) return '请先登录云端账号';
    const found = await lookupFriendCircle(code);
    if (!found) {
      return `没有找到暗号为「${code}」的好友圈，请核对后再试。`;
    }
    setActiveCircle(found);
    setPrefs((p) => ({ ...p, circleCode: found.code }));
    await syncMyLeaderboard(firebaseUser, records, { circleCode: found.code });
    return null;
  };

  const handleLeaveCircle = async () => {
    setActiveCircle(null);
    setPrefs((p) => ({ ...p, circleCode: '' }));
    if (firebaseUser) {
      await syncMyLeaderboard(firebaseUser, records, { circleCode: '' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col paper-surface text-[#3A332C]">
      {/* Strict 3-Zone Top Bar (Compact 52px on mobile to stay well within 15% sticky cap) */}
      <header className="sticky top-0 z-30 bg-[#F7F3EC]/92 backdrop-blur-md border-b border-[#E6DDD0]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-[52px] lg:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('carve')}
            className="font-serif text-base sm:text-lg font-bold tracking-tight text-[#3A332C] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5B7B6B]"
          >
            切皂手账
          </button>

          {/* Zone 2: Clean single-line text nav links (desktop; mobile uses 3-tab thumb bar) */}
          <nav className="hidden lg:flex items-center gap-8 text-sm font-medium">
            {(
              [
                { id: 'carve', label: '切皂台' },
                { id: 'rank', label: '排行榜' },
                { id: 'journal', label: '解压手账' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'text-[#3A332C] border-[#5B7B6B]'
                    : 'text-[#7A7065] border-transparent hover:text-[#3A332C]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single contextual sound action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleToggleSound}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFD5C6] bg-[#FFFDF9] inline-flex items-center gap-1.5 text-xs font-medium text-[#3A332C] hover:bg-[#F3ECE1] transition-colors whitespace-nowrap shrink-0"
            >
              {prefs.soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[#5B7B6B] shrink-0" />
                  <span>脆响已开</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-[#8C8175] shrink-0" />
                  <span>静音模式</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area (padded for mobile bottom thumb bar) */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-24 lg:py-8">
        {activeTab === 'carve' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left / Mobile Primary Column: Portrait WeChat Mini Program Carving Stage */}
            <section className="lg:col-span-6 flex justify-center">
              <div className="w-full max-w-[430px] bg-[#FFFDF9] border border-[#E6DDD0] rounded-3xl p-4 sm:p-5 space-y-4">
                {/* Soap Info & Progress Hairline */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <h1 className="font-serif text-lg font-semibold text-[#3A332C] truncate">
                        {activeSoap.name}手工皂
                      </h1>
                      <p className="text-xs text-[#7A7065] truncate">{activeSoap.scentNote}</p>
                    </div>
                    <div className="text-right shrink-0 font-mono text-xs tabular-nums text-[#5B7B6B]">
                      <span>已削 {carvePercent}%</span>
                      <span className="text-[#C5B9A8] mx-1.5" aria-hidden="true">·</span>
                      <span className="text-[#7A7065]">{slicesCount} 刀</span>
                    </div>
                  </div>

                  {/* Minimal hairline carving progress bar */}
                  <div
                    className="h-1.5 w-full rounded-full bg-[#EFE8DC] overflow-hidden"
                    role="progressbar"
                    aria-valuenow={carvePercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="手工皂削切进度"
                  >
                    <div
                      className="h-full rounded-full bg-[#5B7B6B] transition-all duration-150"
                      style={{ width: `${carvePercent}%` }}
                    />
                  </div>
                </div>

                {/* Tactile 2.5D Soap Carving Canvas */}
                <SoapCarvingCanvas
                  soap={activeSoap}
                  mode={prefs.mode}
                  soundEnabled={prefs.soundEnabled}
                  hapticEnabled={prefs.hapticEnabled}
                  resetToken={resetToken}
                  onProgressChange={handleProgressChange}
                  onBarComplete={handleBarComplete}
                />

                {/* Ergonomic Bottom Thumb-Zone Controls */}
                <div className="space-y-2.5 pt-1">
                  {/* Carve Mode Segmented Switch (Ribbon vs Cube) */}
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F2ECE2] rounded-xl">
                    <button
                      type="button"
                      onClick={() => handleSelectMode('ribbon')}
                      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                        prefs.mode === 'ribbon'
                          ? 'bg-[#FFFDF9] text-[#3A332C] shadow-xs'
                          : 'text-[#7A7065] hover:text-[#3A332C]'
                      }`}
                    >
                      <Layers className="w-4 h-4 shrink-0" />
                      <span>削卷曲薄片</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectMode('cube')}
                      className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                        prefs.mode === 'cube'
                          ? 'bg-[#FFFDF9] text-[#3A332C] shadow-xs'
                          : 'text-[#7A7065] hover:text-[#3A332C]'
                      }`}
                    >
                      <Grid2x2 className="w-4 h-4 shrink-0" />
                      <span>切脆响方块</span>
                    </button>
                  </div>

                  {/* Secondary Single-Hand Quick Actions */}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      className="lg:hidden min-h-[44px] px-2.5 rounded-xl border border-[#DFD5C6] bg-[#FAF6EE] text-xs font-medium text-[#3A332C] hover:bg-[#F1E8DB] transition-colors whitespace-nowrap"
                    >
                      换一块皂
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleHaptic}
                      className={`min-h-[44px] px-2.5 rounded-xl border inline-flex items-center justify-center gap-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        prefs.hapticEnabled
                          ? 'border-[#5B7B6B]/45 bg-[#F2F6F3] text-[#3D574A]'
                          : 'border-[#DFD5C6] bg-[#FAF6EE] text-[#7A7065]'
                      } lg:col-span-2`}
                    >
                      <Smartphone className="w-3.5 h-3.5 shrink-0" />
                      <span>{prefs.hapticEnabled ? '短震动已开' : '短震动已关'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetBar}
                      className="min-h-[44px] px-2.5 rounded-xl border border-[#DFD5C6] bg-[#FAF6EE] inline-flex items-center justify-center gap-1 text-xs font-medium text-[#5E5449] hover:bg-[#F1E8DB] transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>重来一块</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Desktop Right Column: Artisan Soap Shelf + Today's Relief Summary */}
            <aside className="hidden lg:flex lg:col-span-6 flex-col gap-6">
              <div className="bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-6 space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-serif text-base font-semibold text-[#3A332C]">
                      手工皂选物架
                    </h2>
                    <p className="text-xs text-[#7A7065] mt-0.5">
                      点选任意一款换上新皂，不同质地带有细腻的脆度音色差异
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#8C8175]">6 款</span>
                </div>

                <SoapSwatchList
                  activeSoapId={prefs.soapId}
                  onSelect={handleSelectSoap}
                />
              </div>

              {/* Today's quiet relief summary + quick jump to leaderboard */}
              <div className="bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-6 space-y-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-serif text-base font-semibold text-[#3A332C]">
                    今日放空小记
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('rank')}
                    className="text-xs font-medium text-[#5B7B6B] hover:underline"
                  >
                    看好友排行榜 →
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-4 py-3 border-y border-[#EFE7DB]">
                  <div>
                    <p className="text-xs text-[#7A7065]">今日完成</p>
                    <p className="font-mono text-2xl font-semibold text-[#3A332C] tabular-nums mt-0.5">
                      {todayCount}
                      <span className="text-xs font-sans font-normal text-[#8C8175] ml-1">块</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#7A7065]">今日削切</p>
                    <p className="font-mono text-2xl font-semibold text-[#5B7B6B] tabular-nums mt-0.5">
                      {todaySlices + slicesCount}
                      <span className="text-xs font-sans font-normal text-[#8C8175] ml-1">刀</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#7A7065]">好友圈状态</p>
                    <p className="text-sm font-medium text-[#B47B56] mt-2 truncate">
                      {firebaseUser
                        ? activeCircle?.name || (prefs.circleCode ? `暗号 ${prefs.circleCode}` : '云端已同步')
                        : '未登录同步'}
                    </p>
                  </div>
                </div>

                {records[0] ? (
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-[#7A7065]">最近一张手账签文</p>
                      <p className="font-serif text-sm text-[#3A332C] truncate mt-1">
                        “{records[0].quote}”
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenHistoryCard(records[0])}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#DFD5C6] bg-[#FAF6EE] text-xs font-medium text-[#3A332C] hover:bg-[#F1E8DB] transition-colors whitespace-nowrap shrink-0"
                    >
                      查看卡片
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-[#7A7065] leading-relaxed">
                    在左侧画布轻轻滑动，切完手工皂后会自动同步到云端排行榜，并生成可发给微信好友的治愈手账卡。
                  </p>
                )}
              </div>
            </aside>
          </div>
        )}

        {activeTab === 'rank' && (
          <LeaderboardView
            authReady={authReady}
            firebaseUser={firebaseUser}
            wechatStatus={wechatStatus}
            entries={leaderboardEntries}
            activeCircle={activeCircle}
            activeCircleCode={prefs.circleCode}
            customDisplayName={effectiveDisplayName}
            onSignInGoogle={handleSignInGoogle}
            onSignOutGoogle={handleSignOutGoogle}
            onRefreshWeChatStatus={handleRefreshWeChatAndSync}
            onLogoutWeChat={handleLogoutWeChat}
            onUpdateNickname={handleUpdateNickname}
            onCreateCircle={handleCreateCircle}
            onJoinCircle={handleJoinCircle}
            onLeaveCircle={handleLeaveCircle}
          />
        )}

        {activeTab === 'journal' && (
          <ReliefJournalView
            records={records}
            onOpenRecordCard={handleOpenHistoryCard}
            onGoToCarve={() => setActiveTab('carve')}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb Navigation Bar (3 tabs: 切皂台 / 排行榜 / 手账) */}
      <nav
        aria-label="小程序底部导航"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FFFDF9]/95 backdrop-blur-md border-t border-[#E6DDD0]"
      >
        <div className="max-w-md mx-auto grid grid-cols-3 h-14">
          <button
            type="button"
            onClick={() => setActiveTab('carve')}
            className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'carve' ? 'text-[#5B7B6B]' : 'text-[#8C8175]'
            }`}
          >
            <Scissors className="w-5 h-5" />
            <span className="text-[11px] font-medium">切皂台</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rank')}
            className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'rank' ? 'text-[#5B7B6B]' : 'text-[#8C8175]'
            }`}
          >
            <Trophy className="w-5 h-5" />
            <span className="text-[11px] font-medium">排行榜</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('journal')}
            className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'journal' ? 'text-[#5B7B6B]' : 'text-[#8C8175]'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span className="text-[11px] font-medium">
              手账{records.length > 0 ? ` · ${records.length}` : ''}
            </span>
          </button>
        </div>
      </nav>

      {/* Mobile Bottom Sheet for Switching Soap Bars */}
      <SoapPickerSheet
        open={pickerOpen}
        activeSoapId={prefs.soapId}
        onClose={() => setPickerOpen(false)}
        onSelect={handleSelectSoap}
      />

      {/* Shareable Stationery Healing Poster Modal */}
      <HealingCardModal
        record={modalRecord}
        todayCount={todayCount}
        onClose={() => setModalRecordId(null)}
        onUpdateQuote={handleUpdateQuote}
        onStartNextBar={handleStartNextBar}
        showNextButton={modalFromCompletion}
      />
    </div>
  );
}
