import { useEffect, useState } from 'react';
import { Check, Copy, Download, RefreshCw, X } from 'lucide-react';
import { getSoapById, pickQuoteForSoap } from '../data/soaps';
import { renderHealingPosterDataUrl } from '../engine/posterExporter';
import type { ReliefRecord } from '../types/soap';

interface HealingCardModalProps {
  record: ReliefRecord | null;
  todayCount: number;
  onClose: () => void;
  onUpdateQuote: (recordId: string, nextQuote: string) => void;
  onStartNextBar: () => void;
  showNextButton?: boolean;
}

export function HealingCardModal({
  record,
  todayCount,
  onClose,
  onUpdateQuote,
  onStartNextBar,
  showNextButton = true,
}: HealingCardModalProps) {
  const [posterUrl, setPosterUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!record) return;
    const url = renderHealingPosterDataUrl(record, todayCount);
    setPosterUrl(url);
  }, [record, todayCount]);

  if (!record) return null;

  const soap = getSoapById(record.soapId);

  const handleShuffleQuote = () => {
    const next = pickQuoteForSoap(soap, record.quote);
    onUpdateQuote(record.id, next);
  };

  const handleDownload = () => {
    if (!posterUrl) return;
    const link = document.createElement('a');
    const dateStr = record.createdAt.slice(0, 10);
    link.download = `切皂手账-${soap.name}-${dateStr}.png`;
    link.href = posterUrl;
    link.click();
  };

  const handleCopyQuote = async () => {
    try {
      await navigator.clipboard.writeText(`「${record.quote}」—— 切皂手账 · ${soap.name}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2A241E]/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="今日治愈手账卡片"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#FFFDF9] border border-[#E4DACE] rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile bottom-sheet grab handle */}
        <div className="w-10 h-1 bg-[#D8CFC2] rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#3A332C]">今日治愈手账卡</h2>
            <p className="text-xs text-[#7A7065] mt-0.5">
              {soap.name} · 共削切 {record.slicesCount} 刀 · 可保存分享给好友
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭卡片"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#7A7065] hover:bg-[#F3ECE1] hover:text-[#3A332C] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* High-DPI generated stationery card preview */}
        <div className="rounded-xl overflow-hidden border border-[#E6DDD0] bg-[#F7F3EC] flex justify-center">
          {posterUrl ? (
            <img
              src={posterUrl}
              alt={`${soap.name}手账治愈卡片：${record.quote}`}
              className="w-full max-w-[300px] sm:max-w-[320px] h-auto block"
            />
          ) : (
            <div className="w-full aspect-[750/1120] max-w-[300px] flex items-center justify-center text-xs text-[#7A7065]">
              正在印制手账卡…
            </div>
          )}
        </div>

        {/* Secondary stationery actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleShuffleQuote}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#DFD5C6] bg-[#FBF8F2] text-xs font-medium text-[#4D443B] hover:bg-[#F3ECE1] transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>换一句签文</span>
          </button>
          <button
            type="button"
            onClick={handleCopyQuote}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#DFD5C6] bg-[#FBF8F2] text-xs font-medium text-[#4D443B] hover:bg-[#F3ECE1] transition-colors whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#5B7B6B] shrink-0" />
                <span className="text-[#5B7B6B]">已复制签文</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>复制签文</span>
              </>
            )}
          </button>
        </div>

        {/* Primary save & next actions */}
        <div className={`grid gap-2.5 ${showNextButton ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <button
            type="button"
            onClick={handleDownload}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#5B7B6B] text-white text-sm font-medium hover:bg-[#4B685A] active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>保存卡片图</span>
          </button>

          {showNextButton && (
            <button
              type="button"
              onClick={onStartNextBar}
              className="min-h-[48px] inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-[#3A332C] text-[#3A332C] text-sm font-medium hover:bg-[#F4EEE4] active:scale-[0.98] transition-all whitespace-nowrap"
            >
              再切一块
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
