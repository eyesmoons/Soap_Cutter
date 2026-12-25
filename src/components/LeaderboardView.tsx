import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Copy,
  LogIn,
  LogOut,
  MessageCircle,
  Share2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { getSoapById } from '../data/soaps';
import {
  getTodayDateKey,
  sanitizeCircleCode,
  type FriendCircle,
  type LeaderboardEntry,
} from '../lib/leaderboardService';

export interface WeChatAuthStatus {
  configured: boolean;
  connected: boolean;
  profile: {
    nickname: string;
    avatarUrl: string;
    openidHash: string;
  } | null;
  callbackUrl: string;
}

interface LeaderboardViewProps {
  authReady: boolean;
  firebaseUser: User | null;
  wechatStatus: WeChatAuthStatus | null;
  entries: LeaderboardEntry[];
  activeCircle: FriendCircle | null;
  activeCircleCode: string;
  customDisplayName: string;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onRefreshWeChatStatus: () => Promise<void>;
  onLogoutWeChat: () => Promise<void>;
  onUpdateNickname: (nextName: string) => Promise<void>;
  onCreateCircle: (circleName: string) => Promise<void>;
  onJoinCircle: (code: string) => Promise<string | null>;
  onLeaveCircle: () => Promise<void>;
}

type BoardScope = 'friends' | 'all';
type SortMetric = 'today' | 'bars' | 'slices';

export function LeaderboardView({
  authReady,
  firebaseUser,
  wechatStatus,
  entries,
  activeCircle,
  activeCircleCode,
  customDisplayName,
  onSignInGoogle,
  onSignOutGoogle,
  onRefreshWeChatStatus,
  onLogoutWeChat,
  onUpdateNickname,
  onCreateCircle,
  onJoinCircle,
  onLeaveCircle,
}: LeaderboardViewProps) {
  const [scope, setScope] = useState<BoardScope>(activeCircleCode ? 'friends' : 'all');
  const [sortBy, setSortBy] = useState<SortMetric>('bars');

  const [wechatConnecting, setWechatConnecting] = useState(false);
  const [wechatNotice, setWechatNotice] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [nicknameDraft, setNicknameDraft] = useState(customDisplayName);
  const [nicknameSaved, setNicknameSaved] = useState(false);

  const [circleMode, setCircleMode] = useState<'none' | 'create' | 'join'>('none');
  const [circleNameInput, setCircleNameInput] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [circleFeedback, setCircleFeedback] = useState<string | null>(null);
  const [circleBusy, setCircleBusy] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setNicknameDraft(customDisplayName);
  }, [customDisplayName]);

  useEffect(() => {
    if (activeCircleCode) {
      setScope('friends');
    }
  }, [activeCircleCode]);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  // Strict same-origin postMessage listener for WeChat OAuth popup
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setWechatConnecting(false);
        setWechatNotice('微信登录成功，已同步昵称与头像。');
        onRefreshWeChatStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setWechatConnecting(false);
        setWechatNotice(event.data.error || '微信登录未完成，请重试。');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onRefreshWeChatStatus]);

  const handleWeChatConnect = async () => {
    setWechatNotice(null);
    setWechatConnecting(true);
    try {
      const resp = await fetch('/api/auth/wechat/url', { credentials: 'include' });
      const data = (await resp.json()) as {
        url?: string;
        error?: string;
        missingSecrets?: boolean;
        callbackUrl?: string;
      };
      if (!resp.ok || !data.url) {
        setWechatConnecting(false);
        setWechatNotice(
          data.missingSecrets
            ? `尚未配置微信开放平台密钥（WECHAT_APP_ID / WECHAT_APP_SECRET）。配置好后，回调地址填写：${data.callbackUrl || `${window.location.origin}/auth/callback`}`
            : data.error || '获取微信授权链接失败'
        );
        return;
      }

      const popup = window.open(data.url, 'wechat_oauth_popup', 'width=560,height=680');
      if (!popup) {
        setWechatConnecting(false);
        setWechatNotice('浏览器拦截了弹窗，请允许弹窗后重试微信扫码登录。');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setWechatConnecting(false);
        await onRefreshWeChatStatus();
      }, 500);
    } catch {
      setWechatConnecting(false);
      setWechatNotice('连接微信登录服务失败，请稍后重试。');
    }
  };

  const handleGoogleLoginClick = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await onSignInGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '云端登录取消或失败，请重试');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleNicknameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nicknameDraft.trim()) return;
    await onUpdateNickname(nicknameDraft.trim());
    setNicknameSaved(true);
    window.setTimeout(() => setNicknameSaved(false), 1800);
  };

  const handleCreateCircleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!circleNameInput.trim()) return;
    setCircleBusy(true);
    setCircleFeedback(null);
    try {
      await onCreateCircle(circleNameInput.trim());
      setCircleNameInput('');
      setCircleMode('none');
      setScope('friends');
      setCircleFeedback('好友切皂圈已建好，复制邀请链接发给微信好友即可同榜！');
    } catch {
      setCircleFeedback('创建好友圈失败，请确认已完成云端登录后重试。');
    } finally {
      setCircleBusy(false);
    }
  };

  const handleJoinCircleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeCircleCode(joinCodeInput);
    if (cleaned.length < 4) {
      setCircleFeedback('请输入 4–12 位好友圈暗号（字母或数字）');
      return;
    }
    setCircleBusy(true);
    setCircleFeedback(null);
    try {
      const errMsg = await onJoinCircle(cleaned);
      if (errMsg) {
        setCircleFeedback(errMsg);
      } else {
        setJoinCodeInput('');
        setCircleMode('none');
        setScope('friends');
        setCircleFeedback('已成功加入好友切皂圈！');
      }
    } finally {
      setCircleBusy(false);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!activeCircleCode) return;
    const inviteUrl = `${window.location.origin}/?circle=${activeCircleCode}`;
    const circleTitle = activeCircle?.name || '切皂好友圈';
    const shareText = `来「切皂手账」和我一起削手工皂解压吧！点击加入「${circleTitle}」（暗号：${activeCircleCode}）：${inviteUrl}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2200);
    } catch {
      setCircleFeedback(`邀请链接：${inviteUrl}`);
    }
  };

  const todayKey = getTodayDateKey();

  const sortedEntries = useMemo(() => {
    const filtered =
      scope === 'friends' && activeCircleCode
        ? entries.filter((e) => e.circleCode === activeCircleCode)
        : entries;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'today') {
        const aToday = a.todayKey === todayKey ? a.todayBars : 0;
        const bToday = b.todayKey === todayKey ? b.todayBars : 0;
        if (bToday !== aToday) return bToday - aToday;
      } else if (sortBy === 'slices') {
        if (b.totalSlices !== a.totalSlices) return b.totalSlices - a.totalSlices;
      }
      if (b.totalBars !== a.totalBars) return b.totalBars - a.totalBars;
      return b.totalSlices - a.totalSlices;
    });
  }, [entries, scope, activeCircleCode, sortBy, todayKey]);

  const myRank = useMemo(() => {
    if (!firebaseUser) return null;
    const idx = sortedEntries.findIndex((e) => e.uid === firebaseUser.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [sortedEntries, firebaseUser]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-xl font-semibold text-[#3A332C]">切皂排行榜 · 微信好友圈</h2>
        <p className="text-xs text-[#7A7065] mt-1">
          登录后自动同步你的切皂战绩，可绑定微信账号并邀请微信好友同榜比拼解压次数
        </p>
      </div>

      {/* Section 1: Account & WeChat Login Card */}
      <section className="bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-base font-semibold text-[#3A332C]">
              账号登录与微信打通
            </h3>
            <p className="text-xs text-[#7A7065] mt-0.5">
              {firebaseUser
                ? `已开启云端榜单同步${wechatStatus?.connected ? ` · 微信已绑定（${wechatStatus.profile?.nickname}）` : ' · 可选绑定微信头像与昵称'}`
                : '登录云端账号即可上榜，并可接入微信开放平台 OAuth 同步微信资料'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Real WeChat OAuth 2.0 Connect / Disconnect */}
            {wechatStatus?.connected ? (
              <button
                type="button"
                onClick={onLogoutWeChat}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFD5C6] bg-[#FAF6EE] inline-flex items-center gap-1.5 text-xs font-medium text-[#5E5449] hover:bg-[#F1E8DB] transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#3F8C58] shrink-0" />
                <span>解绑微信</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleWeChatConnect}
                disabled={wechatConnecting}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#3F8C58] text-white inline-flex items-center gap-1.5 text-xs font-medium hover:bg-[#34784A] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{wechatConnecting ? '等待微信扫码…' : '微信扫码登录'}</span>
              </button>
            )}

            {/* Firebase Cloud Sync Auth */}
            {!authReady ? (
              <span className="text-xs text-[#8C8175] px-2">连接云端中…</span>
            ) : firebaseUser ? (
              <button
                type="button"
                onClick={onSignOutGoogle}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFD5C6] bg-[#FFFDF9] inline-flex items-center gap-1.5 text-xs font-medium text-[#7A7065] hover:text-[#3A332C] hover:bg-[#F3ECE1] transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>退出榜单账号</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleLoginClick}
                disabled={authBusy}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#5B7B6B] text-white inline-flex items-center gap-1.5 text-xs font-medium hover:bg-[#4B685A] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>{authBusy ? '登录中…' : '立即登录参与排行'}</span>
              </button>
            )}
          </div>
        </div>

        {wechatNotice && (
          <p className="text-xs text-[#7A593B] bg-[#FAF4EA] border border-[#EADBC5] rounded-xl px-3.5 py-2.5 leading-relaxed">
            {wechatNotice}
          </p>
        )}

        {authError && (
          <p className="text-xs text-[#9E4738] bg-[#FCF2F0] border border-[#EED3CE] rounded-xl px-3.5 py-2.5">
            {authError}
          </p>
        )}

        {/* Editable Leaderboard Nickname when signed in */}
        {firebaseUser && (
          <form
            onSubmit={handleNicknameSubmit}
            className="pt-3 border-t border-[#EFE7DB] flex flex-col sm:flex-row sm:items-center gap-2.5"
          >
            <label htmlFor="leaderboard-nickname" className="text-xs text-[#7A7065] shrink-0">
              榜单昵称
            </label>
            <input
              id="leaderboard-nickname"
              type="text"
              maxLength={32}
              value={nicknameDraft}
              onChange={(e) => setNicknameDraft(e.target.value)}
              placeholder="输入你想在榜单显示的昵称"
              className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FBF8F2] border border-[#DFD5C6] text-xs text-[#3A332C] focus:outline-none focus:border-[#5B7B6B]"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#DFD5C6] bg-[#FAF6EE] text-xs font-medium text-[#3A332C] hover:bg-[#F1E8DB] transition-colors whitespace-nowrap shrink-0"
            >
              {nicknameSaved ? '已更新昵称' : '保存昵称'}
            </button>
          </form>
        )}
      </section>

      {/* Section 2: WeChat Friend Circle Room */}
      <section className="bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-base font-semibold text-[#3A332C]">
              {activeCircleCode
                ? `当前好友圈：${activeCircle?.name || '切皂好友圈'}`
                : '和微信好友组一个切皂圈'}
            </h3>
            <p className="text-xs text-[#7A7065] mt-0.5">
              {activeCircleCode
                ? `好友圈暗号：${activeCircleCode} · 把邀请链接发到微信群即可同榜比拼`
                : '建一个专属好友圈或输入好友发来的暗号，只看熟人圈的每日解压排行'}
            </p>
          </div>

          {firebaseUser && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeCircleCode ? (
                <>
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#5B7B6B] text-white inline-flex items-center gap-1.5 text-xs font-medium hover:bg-[#4B685A] transition-colors whitespace-nowrap"
                  >
                    {inviteCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>已复制微信邀请文案</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5 shrink-0" />
                        <span>复制邀请发给微信好友</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onLeaveCircle}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-[#DFD5C6] bg-[#FAF6EE] text-xs font-medium text-[#7A7065] hover:text-[#3A332C] transition-colors whitespace-nowrap"
                  >
                    切换/退出
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setCircleMode(circleMode === 'create' ? 'none' : 'create')}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#5B7B6B] text-white inline-flex items-center gap-1.5 text-xs font-medium hover:bg-[#4B685A] transition-colors whitespace-nowrap"
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>创建好友圈</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCircleMode(circleMode === 'join' ? 'none' : 'join')}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFD5C6] bg-[#FAF6EE] inline-flex items-center gap-1.5 text-xs font-medium text-[#3A332C] hover:bg-[#F1E8DB] transition-colors whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>输入暗号加入</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {!firebaseUser && (
          <p className="text-xs text-[#8C8175]">
            完成上方云端登录后，即可创建或加入微信好友切皂圈。
          </p>
        )}

        {firebaseUser && circleMode === 'create' && (
          <form
            onSubmit={handleCreateCircleSubmit}
            className="pt-3 border-t border-[#EFE7DB] flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              maxLength={24}
              value={circleNameInput}
              onChange={(e) => setCircleNameInput(e.target.value)}
              placeholder="给好友圈起个名字，例如：午休摸鱼切皂群"
              className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FBF8F2] border border-[#DFD5C6] text-xs text-[#3A332C] focus:outline-none focus:border-[#5B7B6B]"
            />
            <button
              type="submit"
              disabled={circleBusy}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#5B7B6B] text-white text-xs font-medium hover:bg-[#4B685A] disabled:opacity-60 whitespace-nowrap"
            >
              {circleBusy ? '创建中…' : '确认创建'}
            </button>
          </form>
        )}

        {firebaseUser && circleMode === 'join' && (
          <form
            onSubmit={handleJoinCircleSubmit}
            className="pt-3 border-t border-[#EFE7DB] flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              maxLength={12}
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              placeholder="输入 6 位好友圈暗号，例如：MINT88"
              className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FBF8F2] border border-[#DFD5C6] font-mono text-xs text-[#3A332C] uppercase focus:outline-none focus:border-[#5B7B6B]"
            />
            <button
              type="submit"
              disabled={circleBusy}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#5B7B6B] text-white text-xs font-medium hover:bg-[#4B685A] disabled:opacity-60 whitespace-nowrap"
            >
              {circleBusy ? '查找中…' : '加入好友圈'}
            </button>
          </form>
        )}

        {circleFeedback && (
          <p className="text-xs text-[#4D6B5C] bg-[#F2F6F3] border border-[#D4E2D9] rounded-xl px-3.5 py-2">
            {circleFeedback}
          </p>
        )}
      </section>

      {/* Section 3: Live Cloud Leaderboard */}
      <section className="bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F2ECE2] rounded-xl self-start">
            <button
              type="button"
              onClick={() => setScope('friends')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                scope === 'friends'
                  ? 'bg-[#FFFDF9] text-[#3A332C] shadow-xs'
                  : 'text-[#7A7065] hover:text-[#3A332C]'
              }`}
            >
              好友圈榜
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                scope === 'all'
                  ? 'bg-[#FFFDF9] text-[#3A332C] shadow-xs'
                  : 'text-[#7A7065] hover:text-[#3A332C]'
              }`}
            >
              全部榜单
            </button>
          </div>

          <div className="flex items-center gap-4 text-xs text-[#7A7065]">
            {(
              [
                { id: 'today', label: '今日块数' },
                { id: 'bars', label: '累计块数' },
                { id: 'slices', label: '总削切刀数' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap ${
                  sortBy === opt.id
                    ? 'text-[#3A332C] font-medium border-[#B47B56]'
                    : 'border-transparent hover:text-[#3A332C]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Unboxed summary row */}
        {firebaseUser && myRank !== null && (
          <div className="flex items-center justify-between text-xs text-[#5E5449] py-2 border-y border-[#EFE7DB]">
            <span>
              当前排位：第 <strong className="font-mono tabular-nums text-[#3A332C]">{myRank}</strong> 名
            </span>
            <span className="font-mono tabular-nums text-[#7A7065]">
              共 {sortedEntries.length} 位切皂友
            </span>
          </div>
        )}

        {!firebaseUser ? (
          <div className="py-10 text-center space-y-3">
            <Trophy className="w-7 h-7 text-[#B47B56] mx-auto" />
            <p className="text-sm text-[#5E5449]">登录后即可查看实时云端排行榜并与好友同榜</p>
            <button
              type="button"
              onClick={handleGoogleLoginClick}
              disabled={authBusy}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#5B7B6B] text-white text-xs font-medium hover:bg-[#4B685A] transition-colors"
            >
              立即登录查看榜单
            </button>
          </div>
        ) : scope === 'friends' && !activeCircleCode ? (
          <div className="py-10 text-center space-y-2.5">
            <p className="text-sm text-[#5E5449]">还没有加入好友切皂圈</p>
            <p className="text-xs text-[#7A7065]">
              点击上方「创建好友圈」生成专属暗号发给微信好友，或先切换看「全部榜单」。
            </p>
          </div>
        ) : sortedEntries.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm text-[#5E5449]">榜单正在等待第一位解压达人</p>
            <p className="text-xs text-[#7A7065]">回到切皂台完成一块手工皂，你的战绩就会立刻同步上榜。</p>
          </div>
        ) : (
          <ol className="divide-y divide-[#EFE7DB]">
            {sortedEntries.map((entry, idx) => {
              const isMe = entry.uid === firebaseUser.uid;
              const soap = getSoapById(entry.favoriteSoapId);
              const todayVal = entry.todayKey === todayKey ? entry.todayBars : 0;
              const primaryMetric =
                sortBy === 'today'
                  ? `${todayVal} 块`
                  : sortBy === 'slices'
                  ? `${entry.totalSlices} 刀`
                  : `${entry.totalBars} 块`;

              return (
                <li
                  key={entry.uid}
                  className={`py-3.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 ${
                    isMe ? 'bg-[#F3F7F4]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 text-center font-mono text-sm font-semibold tabular-nums shrink-0 ${
                        idx === 0
                          ? 'text-[#B47B56]'
                          : idx === 1
                          ? 'text-[#5B7B6B]'
                          : idx === 2
                          ? 'text-[#7A7065]'
                          : 'text-[#A2978A]'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    {entry.avatarUrl ? (
                      <img
                        src={entry.avatarUrl}
                        alt={entry.displayName}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-[#E4DACE] shrink-0"
                      />
                    ) : (
                      <span
                        className="w-9 h-9 rounded-full flex items-center justify-center font-serif text-sm font-semibold shrink-0 border border-black/5"
                        style={{
                          backgroundColor: soap.baseColor,
                          color: soap.deepSideColor,
                        }}
                      >
                        {entry.avatarInitial}
                      </span>
                    )}

                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#3A332C] truncate">
                        {entry.displayName}
                        {isMe && (
                          <span className="ml-1.5 text-xs font-normal text-[#5B7B6B]">· 我</span>
                        )}
                        {entry.wechatLinked && (
                          <span className="ml-1.5 text-xs font-normal text-[#3F8C58]">· 微信</span>
                        )}
                      </div>
                      <div className="text-xs text-[#7A7065] truncate mt-0.5">
                        常切 {soap.name} · 今日 {todayVal} 块 · 共 {entry.totalSlices} 刀
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-semibold tabular-nums text-[#3A332C]">
                      {primaryMetric}
                    </div>
                    <div className="text-[11px] text-[#8C8175]">
                      {sortBy === 'today' ? '今日解压' : sortBy === 'slices' ? '累计削切' : '累计完成'}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {activeCircleCode && firebaseUser && (
          <div className="pt-2 border-t border-[#EFE7DB] flex items-center justify-between text-xs text-[#7A7065]">
            <span>好友圈暗号：{activeCircleCode}</span>
            <button
              type="button"
              onClick={handleCopyInviteLink}
              className="inline-flex items-center gap-1 text-[#5B7B6B] font-medium hover:underline"
            >
              <Copy className="w-3 h-3" />
              <span>{inviteCopied ? '已复制邀请' : '复制暗号与链接'}</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
