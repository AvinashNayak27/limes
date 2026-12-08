"use client";

import React from "react";
import { Side } from "@/lib/limesMath";

interface CorridorChartProps {
  history: number[];
  currentProb: number;
  pDown: number;
  pUp: number;
  side: Side;
  leverage: number;
}

export function CorridorChart({
  history,
  currentProb,
  pDown,
  pUp,
  side,
  leverage,
}: CorridorChartProps) {
  const width = 760;
  const height = 280;
  const padL = 44;
  const padR = 66;
  const padT = 18;
  const padB = 24;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const yOf = (p: number) => padT + (1 - Math.min(1, Math.max(0, p))) * innerH;
  const xOf = (i: number) =>
    padL + (history.length <= 1 ? innerW : (i / (history.length - 1)) * innerW);

  const linePath = history
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(p).toFixed(1)}`)
    .join(" ");

  const yUp = yOf(pUp);
  const yDown = yOf(pDown);
  const yCur = yOf(currentProb);

  const winIsUp = side === "long";
  const topColor = winIsUp ? "#34d0b4" : "#f05252";
  const botColor = winIsUp ? "#f05252" : "#34d0b4";
  const topLabel = winIsUp ? "CAP WIN" : "KNOCK-OUT";
  const botLabel = winIsUp ? "KNOCK-OUT" : "CAP WIN";

  const gridTicks = [0, 0.25, 0.5, 0.75, 1.0];

  return (
    <div className="w-full overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3 md:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="eyebrow text-[var(--muted-fg)]">
            Corridor ({leverage.toFixed(1)}x)
          </span>
          <span className="font-mono-label rounded-[6px] border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] text-[var(--fg)]">
            Width {((pUp - pDown) * 100).toFixed(1)}¢ (1/L)
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono-label text-[11px]">
          <span style={{ color: topColor }}>
            {topLabel} {(pUp * 100).toFixed(1)}¢
          </span>
          <span style={{ color: botColor }}>
            {botLabel} {(pDown * 100).toFixed(1)}¢
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full select-none">
        {gridTicks.map((t) => {
          const y = yOf(t);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.08}
                strokeDasharray="2 4"
                strokeWidth={1}
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fill="var(--muted-fg)"
                className="font-mono-label text-[10px]"
              >
                {Math.round(t * 100)}¢
              </text>
            </g>
          );
        })}

        {/* Shaded Corridor Band [pDown, pUp] */}
        <rect
          x={padL}
          y={yUp}
          width={innerW}
          height={Math.max(2, yDown - yUp)}
          fill={winIsUp ? "rgba(52, 208, 180, 0.09)" : "rgba(244, 121, 32, 0.09)"}
        />

        {/* Upper Barrier */}
        <line
          x1={padL}
          y1={yUp}
          x2={width - padR}
          y2={yUp}
          stroke={topColor}
          strokeWidth={1.3}
          strokeDasharray="5 3"
        />
        <text
          x={width - padR + 6}
          y={yUp + 3.5}
          fill={topColor}
          className="font-mono-label text-[10px] font-medium"
        >
          {(pUp * 100).toFixed(1)}¢
        </text>

        {/* Lower Barrier */}
        <line
          x1={padL}
          y1={yDown}
          x2={width - padR}
          y2={yDown}
          stroke={botColor}
          strokeWidth={1.3}
          strokeDasharray="5 3"
        />
        <text
          x={width - padR + 6}
          y={yDown + 3.5}
          fill={botColor}
          className="font-mono-label text-[10px] font-medium"
        >
          {(pDown * 100).toFixed(1)}¢
        </text>

        {/* Probability Path */}
        <path
          d={linePath}
          fill="none"
          stroke="#0090ff"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Current Oracle Mark */}
        <circle
          cx={xOf(history.length - 1)}
          cy={yCur}
          r={4}
          fill="#0090ff"
          stroke="var(--surface)"
          strokeWidth={2}
        />
        <rect
          x={width - padR + 4}
          y={yCur - 9}
          width={56}
          height={18}
          rx={6}
          fill="#0090ff"
        />
        <text
          x={width - padR + 32}
          y={yCur + 3.5}
          textAnchor="middle"
          fill="#ffffff"
          className="font-mono-label text-[10px] font-semibold"
        >
          {(currentProb * 100).toFixed(1)}¢
        </text>
      </svg>
    </div>
  );
}
