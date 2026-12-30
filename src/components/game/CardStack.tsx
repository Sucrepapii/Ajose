"use client";

import { useState, useEffect } from "react";
import {
  motion,
  useMotionValue,
  useTransform,
  useReducedMotion,
  type PanInfo,
} from "framer-motion";
import { Lock, CheckCheck, Paperclip } from "lucide-react";
import type { Card, ChoiceSide, GameMode } from "@/data/ajoGameCards";

interface CardStackProps {
  card: Card;
  mode: GameMode;
  disabled?: boolean;
  onChoose: (side: ChoiceSide) => void;
}

const PAPER_GRAIN_BG =
  "radial-gradient(rgba(11, 48, 34, 0.03) 1px, transparent 0), linear-gradient(180deg, #F3EEE3 0%, #EFE8D8 100%)";

export function CardStack({ card, mode, disabled = false, onChoose }: CardStackProps) {
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-160, 0, 160], [-12, 0, 12]);
  const stampAOpacity = useTransform(x, [-110, -25, 0], [1, 0.35, 0]);
  const stampBOpacity = useTransform(x, [0, 25, 110], [0, 0.35, 1]);
  const [dragDir, setDragDir] = useState<ChoiceSide | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (disabled) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onChoose("A");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onChoose("B");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disabled, onChoose]);

  const handleDrag = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -20) setDragDir("A");
    else if (info.offset.x > 20) setDragDir("B");
    else setDragDir(null);
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setDragDir(null);
    if (disabled) return;
    if (info.offset.x < -82 || info.velocity.x < -420) {
      onChoose("A");
    } else if (info.offset.x > 82 || info.velocity.x > 420) {
      onChoose("B");
    }
  };

  const labelA = mode === "auto" && card.A.autoLabel ? card.A.autoLabel : card.A.label;
  const labelB = mode === "auto" && card.B.autoLabel ? card.B.autoLabel : card.B.label;
  const isALocked = mode === "auto" && Boolean(card.A.auto.locked);

  return (
    <div className="space-y-4">
      {/* Layered Paper Card Stack */}
      <div className="relative pt-1 pb-2">
        {/* Back cards for tactile thickness */}
        <div
          aria-hidden="true"
          className="absolute inset-x-4 top-3 bottom-0 rounded-[24px] bg-[#E8E1CF]/55 border border-[#D4A843]/20"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-2 top-2 bottom-1 rounded-[24px] bg-[#E8E1CF]/80 border border-[#D4A843]/30"
        />

        <motion.div
          key={`${mode}-${card.id}`}
          style={{
            x: reduced ? 0 : x,
            rotate: reduced ? 0 : rotate,
            backgroundImage: PAPER_GRAIN_BG,
            backgroundSize: "14px 14px, 100% 100%",
          }}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.96 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={
            reduced
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  x: dragDir === "A" ? -260 : dragDir === "B" ? 260 : 0,
                  scale: 0.94,
                }
          }
          transition={
            reduced
              ? { duration: 0.2 }
              : { type: "spring", stiffness: 260, damping: 22 }
          }
          drag={disabled || reduced ? false : "x"}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.48}
          onDrag={handleDrag}
          onDragEnd={handleDragEnd}
          className="relative rounded-[24px] p-2.5 shadow-[0_24px_60px_rgba(7,36,26,0.52)] border border-[#D4A843]/45 select-none touch-pan-y cursor-grab active:cursor-grabbing"
        >
          {/* Gold inner border */}
          <div className="rounded-[18px] border border-[#D4A843]/45 p-5 sm:p-6 min-h-[252px] flex flex-col justify-between relative overflow-hidden">
            {/* Drag Stamps */}
            <motion.div
              aria-hidden="true"
              style={{ opacity: stampAOpacity }}
              className="absolute top-4 left-4 w-10 h-10 rounded-full bg-[#D4A843] text-[#07241A] font-mono font-black text-base flex items-center justify-center border-2 border-[#0B3022] pointer-events-none z-10"
            >
              A
            </motion.div>
            <motion.div
              aria-hidden="true"
              style={{ opacity: stampBOpacity }}
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-[#D4A843] text-[#07241A] font-mono font-black text-base flex items-center justify-center border-2 border-[#0B3022] pointer-events-none z-10"
            >
              B
            </motion.div>

            {/* Character Monogram Header */}
            <div className="flex items-center gap-3 mb-5">
              <div className="w-11 h-11 rounded-full bg-[#0B3022] border-2 border-[#D4A843] text-[#D4A843] font-editorial text-2xl flex items-center justify-center shrink-0">
                {card.initial}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-[15px] text-[#0B3022] leading-tight truncate">
                  {card.character}
                </div>
                <div className="text-[12px] text-[#0B3022]/60 leading-tight mt-0.5 truncate">
                  {card.role}
                </div>
              </div>
            </div>

            {/* Evocative Chat Bubble (not copying WhatsApp exact logo/green) */}
            <div className="rounded-[18px] rounded-tl-[6px] bg-[#E5EBE1] border border-[#0B3022]/10 px-4 py-3.5 shadow-[0_2px_8px_rgba(11,48,34,0.06)]">
              {card.attachment && (
                <div className="mb-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0B3022]/[0.07] text-[11px] font-mono text-[#0B3022]/75 max-w-full">
                  <Paperclip className="w-3 h-3 shrink-0" />
                  <span className="truncate">{card.attachment}</span>
                </div>
              )}

              <p className="font-editorial text-[23px] sm:text-[25px] leading-[1.24] text-[#0B3022] break-words">
                &ldquo;{card.setup}&rdquo;
              </p>

              <div className="mt-2.5 flex items-center justify-end gap-1 text-[10px] font-mono text-[#0B3022]/50">
                <span>{card.bubbleTime}</span>
                <CheckCheck className="w-3.5 h-3.5 text-[#0B3022]/45" aria-hidden="true" />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.12em] text-[#0B3022]/45">
              <span>← Swipe A</span>
              <span>Swipe B →</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Thumb-Reachable A / B Choice Buttons (min 56px) */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChoose("A")}
          className={`min-h-[64px] rounded-[18px] px-3.5 py-3 text-left border transition cursor-pointer flex flex-col justify-between gap-1 focus:outline-none focus:ring-2 focus:ring-[#D4A843] ${
            dragDir === "B" ? "opacity-45" : "opacity-100"
          } ${
            isALocked
              ? "bg-[#124A35]/70 border-[#D4A843]/40 text-[#F3EEE3]"
              : "bg-[#124A35] hover:bg-[#185c42] border-[#D4A843]/30 text-[#F3EEE3]"
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-[#D4A843]">
              A
            </span>
            {isALocked && <Lock className="w-3.5 h-3.5 text-[#D4A843]" aria-label="Locked in Auto Mode" />}
          </div>
          <span className="text-[13px] sm:text-[14px] font-semibold leading-snug break-words">
            {labelA}
          </span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onChoose("B")}
          className={`min-h-[64px] rounded-[18px] px-3.5 py-3 text-left border transition cursor-pointer flex flex-col justify-between gap-1 focus:outline-none focus:ring-2 focus:ring-[#F3EEE3] ${
            dragDir === "A" ? "opacity-45" : "opacity-100"
          } bg-[#D4A843] hover:bg-[#e0b654] border-[#D4A843] text-[#07241A]`}
        >
          <span className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-[#07241A]/75">
            B
          </span>
          <span className="text-[13px] sm:text-[14px] font-bold leading-snug break-words">
            {labelB}
          </span>
        </button>
      </div>
    </div>
  );
}
