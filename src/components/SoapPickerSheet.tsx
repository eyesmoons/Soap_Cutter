import { X } from 'lucide-react';
import { SOAP_CATALOG } from '../data/soaps';
import type { SoapId, SoapItem } from '../types/soap';

interface SoapSwatchListProps {
  activeSoapId: SoapId;
  onSelect: (soap: SoapItem) => void;
}

export function SoapSwatchList({ activeSoapId, onSelect }: SoapSwatchListProps) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {SOAP_CATALOG.map((soap) => {
        const active = soap.id === activeSoapId;
        return (
          <button
            key={soap.id}
            type="button"
            onClick={() => onSelect(soap)}
            className={`min-h-[68px] p-3 rounded-xl border text-left transition-all flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B7B6B] ${
              active
                ? 'border-[#5B7B6B] bg-[#F2F6F3]'
                : 'border-[#E6DDD0] bg-[#FFFDF9] hover:border-[#CBBFA9]'
            }`}
          >
            {/* Miniature 2.5D handmade soap bar preview */}
            <div className="relative w-10 h-11 shrink-0" aria-hidden="true">
              <div
                className="absolute inset-x-0 bottom-0 h-9 rounded-md"
                style={{ backgroundColor: soap.sideColor }}
              />
              <div
                className="absolute inset-x-0 top-0 h-9 rounded-md border border-white/50 flex items-center justify-center overflow-hidden"
                style={{ backgroundColor: soap.baseColor }}
              >
                <div
                  className="w-12 h-2.5 -rotate-12 opacity-65"
                  style={{ backgroundColor: soap.swirlColor }}
                />
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-1">
                <span className="font-serif text-sm font-semibold text-[#3A332C] truncate">
                  {soap.name}
                </span>
              </div>
              <p className="text-[11px] text-[#7A7065] truncate mt-0.5">{soap.textureLabel} · {soap.stampText}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}

interface SoapPickerSheetProps {
  open: boolean;
  activeSoapId: SoapId;
  onClose: () => void;
  onSelect: (soap: SoapItem) => void;
}

export function SoapPickerSheet({
  open,
  activeSoapId,
  onClose,
  onSelect,
}: SoapPickerSheetProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A241E]/40 backdrop-blur-xs lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="挑选一块手工皂"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FFFDF9] border-t border-[#E4DACE] rounded-t-3xl p-5 pb-8 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#D8CFC2] rounded-full mx-auto" />
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-serif text-base font-semibold text-[#3A332C]">换一块手工皂</h2>
            <p className="text-xs text-[#7A7065] mt-0.5">不同质地会带来微妙的音色差异</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭选皂抽屉"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#7A7065] hover:bg-[#F3ECE1]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <SoapSwatchList
          activeSoapId={activeSoapId}
          onSelect={(soap) => {
            onSelect(soap);
            onClose();
          }}
        />
      </div>
    </div>
  );
}
