// app/components/ScoreGraph.tsx
'use client';

import { useEffect, useRef, useState } from 'react';

export type GraphSeries = {
  id: string;
  name: string;
  color: string;
  strokeWidth: number;
  strokeDasharray?: string;
  /** Running total after each round, starting with the value before round 1. */
  points: number[];
  finalScore: number;
};

type Props = {
  series: GraphSeries[];
  /** Number of rounds along the x axis (at least 1). */
  roundCount: number;
};

const PAD_TOP = 12;
const PAD_BOTTOM = 26;
const PAD_LEFT = 6;
const LABEL_GUTTER = 92;
const LABEL_SPACING = 18;
const MIN_ROUND_LABEL_GAP = 28;

/**
 * Cumulative-score line graph that fills whatever space its parent gives it.
 * The parent must have a definite height (e.g. a flex child with `flex-1 min-h-0`).
 */
export default function ScoreGraph({ series, roundCount }: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;

    const update = () => {
      const rect = box.getBoundingClientRect();
      setSize({ width: Math.max(Math.floor(rect.width), 0), height: Math.max(Math.floor(rect.height), 0) });
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const rounds = Math.max(roundCount, 1);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex shrink-0 flex-wrap justify-center gap-3 rounded-none border border-black/20 bg-panel p-3">
        {series.map((d) => (
          <div key={d.id} className="flex items-center gap-2 rounded-none border border-black/20 bg-white px-2 py-1 text-sm font-bold">
            <svg width="28" height="12" viewBox="0 0 28 12" aria-hidden="true">
              <line
                x1="1"
                y1="6"
                x2="27"
                y2="6"
                style={{ stroke: d.color }}
                strokeWidth={d.strokeWidth}
                strokeDasharray={d.strokeDasharray || undefined}
                strokeLinecap="butt"
              />
            </svg>
            <span>{d.name}</span>
          </div>
        ))}
      </div>

      <div className="min-h-[220px] flex-1 rounded-none border border-black/20 bg-white p-3">
        <div ref={boxRef} className="h-full w-full">
          {size && size.width > LABEL_GUTTER + 40 && size.height > PAD_TOP + PAD_BOTTOM + 40 && (() => {
            const { width, height } = size;
            const plotW = width - PAD_LEFT - LABEL_GUTTER;
            const plotH = height - PAD_TOP - PAD_BOTTOM;
            const bottomY = PAD_TOP + plotH;

            const allScores = series.flatMap((d) => d.points);
            const max = Math.max(...allScores, 10);
            const min = Math.min(...allScores, 0);
            const range = max - min || 1;

            const x = (roundIndex: number) => PAD_LEFT + (roundIndex / rounds) * plotW;
            const y = (score: number) => PAD_TOP + plotH - ((score - min) / range) * plotH;

            // Spread end-of-line labels so they don't overlap, then keep them inside the box.
            const labels = series
              .map((d) => ({ ...d, labelY: y(d.finalScore) }))
              .sort((a, b) => a.labelY - b.labelY);
            for (let i = 1; i < labels.length; i += 1) {
              if (labels[i].labelY - labels[i - 1].labelY < LABEL_SPACING) {
                labels[i].labelY = labels[i - 1].labelY + LABEL_SPACING;
              }
            }
            const overflow = labels.length ? labels[labels.length - 1].labelY - bottomY : 0;
            if (overflow > 0) {
              labels.forEach((label) => { label.labelY = Math.max(label.labelY - overflow, PAD_TOP); });
            }

            const roundLabelStep = Math.max(1, Math.ceil(rounds / Math.max(Math.floor(plotW / MIN_ROUND_LABEL_GAP), 1)));
            const roundNumbers = Array.from({ length: rounds }, (_, idx) => idx + 1);

            return (
              <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block overflow-visible" role="img" aria-label="Running score by round">
                {roundNumbers.map((roundNumber) => (
                  <line key={`x-grid-${roundNumber}`} x1={x(roundNumber)} y1={PAD_TOP} x2={x(roundNumber)} y2={bottomY} style={{ stroke: 'var(--graph-grid)' }} strokeWidth="1" />
                ))}

                {min < 0 && (
                  <line x1={PAD_LEFT} y1={y(0)} x2={PAD_LEFT + plotW} y2={y(0)} style={{ stroke: 'var(--graph-axis)' }} strokeDasharray="4" />
                )}

                <line x1={PAD_LEFT} y1={bottomY} x2={PAD_LEFT + plotW} y2={bottomY} style={{ stroke: 'var(--graph-axis)' }} strokeWidth="1.2" />

                {roundNumbers
                  // Count back from the last round so the latest round always has a label.
                  .filter((roundNumber) => (rounds - roundNumber) % roundLabelStep === 0)
                  .map((roundNumber) => (
                    <text key={`x-label-${roundNumber}`} x={x(roundNumber)} y={bottomY + 17} textAnchor="middle" style={{ fill: 'var(--graph-label)' }} fontSize="11" fontWeight="700">
                      R{roundNumber}
                    </text>
                  ))}

                {series.map((d) => (
                  <polyline
                    key={`line-${d.id}`}
                    points={d.points.map((score, idx) => `${x(idx)},${y(score)}`).join(' ')}
                    fill="none"
                    style={{ stroke: d.color }}
                    strokeWidth={d.strokeWidth}
                    strokeDasharray={d.strokeDasharray || undefined}
                    strokeLinecap="butt"
                    strokeLinejoin="miter"
                  />
                ))}

                {labels.map((d) => (
                  <text key={`label-${d.id}`} x={PAD_LEFT + plotW + 8} y={d.labelY + 5} style={{ fill: d.color }} fontSize="14" fontWeight="bold">
                    {d.name} {d.finalScore}
                  </text>
                ))}
              </svg>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
