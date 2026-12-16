import type { TradeSetup } from "@/lib/types";
import { cn, fmtPct, fmtPrice } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";

function Cell({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: "accent" | "bull" | "bear" | "neutral";
}) {
  const toneClass =
    tone === "bull"
      ? "text-bull border-bull/25"
      : tone === "bear"
        ? "text-bear border-bear/25"
        : tone === "accent"
          ? "text-accent border-accent/25"
          : "text-ink border-hair";
  return (
    <div className={cn("border-l-2 bg-panelAlt/60 px-2.5 py-2", toneClass)}>
      <div className="text-2xs font-medium uppercase tracking-wide text-faint">{label}</div>
      <div className="num mt-0.5 text-md font-semibold leading-tight">{value}</div>
      <div className="text-2xs text-faint">{hint}</div>
    </div>
  );
}

export function TradeSetupCard({ setup }: { setup: TradeSetup }) {
  const { pick } = useI18n();
  const isBuy = setup.side === "buy";
  const mid = (setup.entryLow + setup.entryHigh) / 2;
  return (
    <div className="rounded-md border border-hair bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hair px-3 py-1.5">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
            {pick("Handels-Setup", "Trade setup")}
          </h3>
          <span
            className={cn(
              "rounded px-1.5 py-0.5 text-2xs font-semibold uppercase",
              isBuy ? "bg-bull/15 text-bull" : "bg-bear/15 text-bear",
            )}
          >
            {isBuy ? "Long" : pick("Short / Reduktion", "Short / trim")}
          </span>
        </div>
        <div className="num flex items-center gap-3 text-2xs">
          <span className="text-faint">
            {pick("Stop-Abstand", "Stop distance")}{" "}
            <span className="text-muted">{setup.stopDistancePct.toFixed(2)}%</span>
          </span>
          <span className="text-faint">
            {pick("C:R Ziel 1", "R:R TP1")}{" "}
            <span className="text-ink">{setup.riskReward.toFixed(2)}</span>
          </span>
          <span className="text-faint">
            {pick("Ziel 2", "TP2")}{" "}
            <span className="text-muted">{setup.riskRewardTp2.toFixed(2)}</span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px bg-hair md:grid-cols-4">
        <Cell
          label={isBuy ? pick("Einstiegszone", "Entry zone") : pick("Reduktionszone", "Trim zone")}
          value={`${fmtPrice(setup.entryLow)} – ${fmtPrice(setup.entryHigh)}`}
          hint={`${pick("Mitte", "Mid")} ${fmtPrice(mid)}`}
          tone="accent"
        />
        <Cell
          label={isBuy ? pick("Stop / Ungültig", "Stop / invalidation") : pick("Stop / Wiedereinstieg", "Stop / re-entry")}
          value={fmtPrice(setup.stop)}
          hint={`${isBuy ? pick("Unter", "Below") : pick("Über", "Above")} Einstieg · ${fmtPct(((setup.stop - mid) / mid) * 100)}`}
          tone="bear"
        />
        <Cell
          label={pick("Ziel 1", "Take profit 1")}
          value={fmtPrice(setup.tp1)}
          hint={`${fmtPct(((setup.tp1 - mid) / mid) * 100)} · ${setup.riskReward.toFixed(2)}R`}
          tone="bull"
        />
        <Cell
          label={pick("Ziel 2", "Take profit 2")}
          value={fmtPrice(setup.tp2)}
          hint={`${fmtPct(((setup.tp2 - mid) / mid) * 100)} · ${setup.riskRewardTp2.toFixed(2)}R`}
          tone="bull"
        />
      </div>

      <p className="border-t border-hair px-3 py-1.5 text-2xs leading-relaxed text-faint">
        <span className="text-muted">{pick("Ungültig bei:", "Invalidation:")}</span> {setup.invalidation}
      </p>
    </div>
  );
}
