import { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { getSoapById } from '../data/soaps';
import type { ReliefRecord } from '../types/soap';

interface ReliefJournalViewProps {
  records: ReliefRecord[];
  onOpenRecordCard: (record: ReliefRecord) => void;
  onGoToCarve: () => void;
}

function getDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatRecordTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}月${day}日 ${hh}:${mm}`;
}

export function ReliefJournalView({
  records,
  onOpenRecordCard,
  onGoToCarve,
}: ReliefJournalViewProps) {
  const summary = useMemo(() => {
    const todayKey = getDateKey(new Date());
    const todayBars = records.filter((r) => getDateKey(new Date(r.createdAt)) === todayKey).length;
    const totalSlices = records.reduce((sum, r) => sum + r.slicesCount, 0);

    // Distinct active dates for streak calculation
    const activeDates = new Set(records.map((r) => getDateKey(new Date(r.createdAt))));
    let streak = 0;
    const cursor = new Date();
    while (activeDates.has(getDateKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }

    return {
      todayBars,
      totalBars: records.length,
      totalSlices,
      streak,
    };
  }, [records]);

  const last7Days = useMemo(() => {
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    const result: { key: string; weekday: string; dayNum: number; count: number; isToday: boolean }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = getDateKey(d);
      const count = records.filter((r) => getDateKey(new Date(r.createdAt)) === key).length;
      result.push({
        key,
        weekday: i === 0 ? '今' : weekdays[d.getDay()],
        dayNum: d.getDate(),
        count,
        isToday: i === 0,
      });
    }
    return result;
  }, [records]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-xl font-semibold text-[#3A332C]">解压手账</h2>
        <p className="text-xs text-[#7A7065] mt-1">
          记录每一次放空与清脆片刻 · 点击历史条目可重新查看并保存手账卡
        </p>
      </div>

      {/* Unboxed 4-metric stationery summary grid */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-4 space-y-1">
          <p className="text-xs text-[#7A7065]">今日解压</p>
          <p className="font-mono text-2xl font-semibold text-[#3A332C] tabular-nums">
            {summary.todayBars}
            <span className="text-xs font-sans font-normal text-[#8C8175] ml-1">块</span>
          </p>
        </div>
        <div className="bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-4 space-y-1">
          <p className="text-xs text-[#7A7065]">累计切完</p>
          <p className="font-mono text-2xl font-semibold text-[#5B7B6B] tabular-nums">
            {summary.totalBars}
            <span className="text-xs font-sans font-normal text-[#8C8175] ml-1">块</span>
          </p>
        </div>
        <div className="bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-4 space-y-1">
          <p className="text-xs text-[#7A7065]">累计削切</p>
          <p className="font-mono text-2xl font-semibold text-[#3A332C] tabular-nums">
            {summary.totalSlices}
            <span className="text-xs font-sans font-normal text-[#8C8175] ml-1">刀</span>
          </p>
        </div>
        <div className="bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-4 space-y-1">
          <p className="text-xs text-[#7A7065]">连续打卡</p>
          <p className="font-mono text-2xl font-semibold text-[#B47B56] tabular-nums">
            {summary.streak}
            <span className="text-xs font-sans font-normal text-[#8C8175] ml-1">天</span>
          </p>
        </div>
      </section>

      {/* 7-day stationery stamp tracker */}
      <section className="bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-5 space-y-4">
        <div className="flex items-baseline justify-between">
          <h3 className="font-serif text-sm font-semibold text-[#3A332C]">近 7 日解压印记</h3>
          <span className="text-xs text-[#7A7065]">有圆印代表当日放松过</span>
        </div>

        <div className="grid grid-cols-7 gap-2 text-center">
          {last7Days.map((day) => (
            <div key={day.key} className="flex flex-col items-center gap-1.5">
              <span className="text-[11px] text-[#7A7065]">{day.weekday}</span>
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs tabular-nums transition-colors ${
                  day.count > 0
                    ? 'bg-[#5B7B6B] text-white font-semibold'
                    : day.isToday
                    ? 'border border-dashed border-[#B47B56] text-[#3A332C]'
                    : 'bg-[#F5EFE6] text-[#8C8175]'
                }`}
                title={`${day.key}：完成 ${day.count} 块`}
              >
                {day.dayNum}
              </div>
              <span className="text-[10px] font-mono tabular-nums text-[#8C8175]">
                {day.count > 0 ? `${day.count}块` : '—'}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Chronological tactile records list */}
      <section className="bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-5 space-y-3">
        <div className="flex items-baseline justify-between">
          <h3 className="font-serif text-sm font-semibold text-[#3A332C]">手账收藏</h3>
          <span className="text-xs font-mono tabular-nums text-[#7A7065]">
            共 {records.length} 条
          </span>
        </div>

        {records.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm text-[#7A7065]">
              今天还没有切完的手工皂，去切皂台听听清脆声响吧。
            </p>
            <button
              type="button"
              onClick={onGoToCarve}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#5B7B6B] text-white text-xs font-medium hover:bg-[#4B685A] transition-colors"
            >
              回到切皂台
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[#EFE7DB]">
            {records.map((rec) => {
              const soap = getSoapById(rec.soapId);
              return (
                <li key={rec.id}>
                  <button
                    type="button"
                    onClick={() => onOpenRecordCard(rec)}
                    className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF6EE] rounded-lg px-2 -mx-2 transition-colors min-h-[60px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-9 h-9 rounded-lg shrink-0 border border-black/5 flex items-center justify-center font-serif text-[11px] font-semibold"
                        style={{
                          backgroundColor: soap.baseColor,
                          color: soap.deepSideColor,
                        }}
                      >
                        {soap.stampText}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#3A332C] truncate">
                          {soap.name} · {rec.mode === 'ribbon' ? '削薄片' : '切方块'}
                        </div>
                        <div className="text-xs text-[#7A7065] truncate mt-0.5">
                          “{rec.quote}”
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div className="text-xs font-mono tabular-nums text-[#3A332C]">
                          {rec.slicesCount} 刀
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[#8C8175]">
                          {formatRecordTime(rec.createdAt)}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#A99E90]" />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
