interface ValueChartProps {
  values: readonly { date: string; value: number }[];
  target: number | null;
  label: string;
  targetLabel: string;
  firstLabel: string;
  lastLabel: string;
}

const W = 360;
const H = 180;
const PAD = { top: 10, right: 8, bottom: 22, left: 34 };

/** Line of a measurable habit over the period, with its target dashed. */
export function ValueChart({ values, target, label, targetLabel, firstLabel, lastLabel }: ValueChartProps) {
  const all = [...values.map((v) => v.value), ...(target === null ? [] : [target])];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const lo = min - span * 0.1;
  const hi = max + span * 0.1;
  const x = (i: number) => PAD.left + (values.length <= 1 ? 0 : (i * (W - PAD.left - PAD.right)) / (values.length - 1));
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo)) * (H - PAD.top - PAD.bottom);
  const line = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(v.value).toFixed(1)}`).join(" ");
  const bottom = H - PAD.bottom;
  const area = values.length > 1 ? `${line} L${x(values.length - 1).toFixed(1)} ${String(bottom)} L${x(0).toFixed(1)} ${String(bottom)} Z` : "";
  const ticks = [hi, (hi + lo) / 2, lo].map((v) => Math.round(v * 10) / 10);
  const last = values.at(-1);

  return (
    <svg viewBox={`0 0 ${String(W)} ${String(H)}`} role="img" aria-label={label} className="h-auto w-full">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="stroke-line" />
          <text x={0} y={y(t) + 3} className="fill-faint font-mono text-[10px] sm:text-[7px]">
            {t}
          </text>
        </g>
      ))}
      {target === null ? null : (
        <>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(target)} y2={y(target)} strokeDasharray="4 4" strokeWidth={1.2} className="stroke-sage" />
          <text x={W - PAD.right} y={y(target) - 5} textAnchor="end" className="fill-sage font-mono text-[10px] sm:text-[7px]">
            {targetLabel}
          </text>
        </>
      )}
      {area ? <path d={area} className="fill-gold/10" /> : null}
      {line ? <path d={line} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-gold" /> : null}
      {last ? <circle cx={x(values.length - 1)} cy={y(last.value)} r={4.5} strokeWidth={2} className="fill-gold stroke-bg" /> : null}
      <text x={PAD.left} y={H - 4} className="fill-faint font-mono text-[10px] sm:text-[7px]">
        {firstLabel}
      </text>
      <text x={W - PAD.right} y={H - 4} textAnchor="end" className="fill-faint font-mono text-[10px] sm:text-[7px]">
        {lastLabel}
      </text>
    </svg>
  );
}
