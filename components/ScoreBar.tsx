import { cn, scoreColor } from "@/lib/format";

export function ScoreBar({
  score,
  className,
  showValue = true,
}: {
  score: number;
  className?: string;
  showValue?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, score));
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="h-[3px] w-14 overflow-hidden rounded-full bg-[#2A2E39]">
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${clamped}%`, backgroundColor: scoreColor(clamped) }}
        />
      </div>
      {showValue && (
        <span
          className="num w-6 text-right text-xs font-semibold"
          style={{ color: scoreColor(clamped) }}
        >
          {Math.round(clamped)}
        </span>
      )}
    </div>
  );
}

export function ScoreRing({ score, side }: { score: number; side: "buy" | "sell" }) {
  const clamped = Math.max(0, Math.min(100, score));
  const size = 62;
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (clamped / 100) * circumference;
  const color = side === "buy" ? "#089981" : "#F23645";
  return (
    <div className="relative flex h-[62px] w-[62px] items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#2A2E39"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={`${dash} ${circumference}`}
          strokeLinecap="round"
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute text-center">
        <div className="num text-md font-semibold leading-none text-ink">{Math.round(clamped)}</div>
        <div className="text-2xs uppercase tracking-wider text-faint">Score</div>
      </div>
    </div>
  );
}
