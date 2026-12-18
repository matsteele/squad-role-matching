import Box from '@mui/material/Box';
import { Tip, barPath, layoutPanels, rowCy } from './chartLayout';
import { NumbersTable } from './NumbersTable';
import { COLORS, cell, pct, rankerName, type Report } from './format';
import { useWidth } from './useWidth';

export default function RecallBars({ report }: { report: Report }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const { rankers, setup } = report;
  const { k, recruitersStrong, recruitersAny } = setup;
  const axisMax = Math.ceil(Math.max(...rankers.flatMap((r) => [r.strong.high, r.any.high])) * 10) / 10 || 0.1;
  const ticks = Array.from({ length: Math.round(axisMax * 10) + 1 }, (_, i) => i / 10);
  const kinds = [
    { key: 'strong' as const, title: `Strong picks (${recruitersStrong} recruiters)` },
    { key: 'any' as const, title: `Any pick (${recruitersAny} recruiters)` },
  ];
  const aria =
    `Bar chart. Share of later picks in the top ${k}, by ranker, for strong picks and any pick. ` +
    rankers.map((r) => `${rankerName(r.name)}: ${pct(r.strong.mean)} strong, ${pct(r.any.mean)} any.`).join(' ');
  const L = W > 0 ? layoutPanels(W, rankers.length, 2, 36, 52) : null;

  return (
    <Box>
      <Box ref={ref} sx={{ minHeight: 200 }}>
        {L && (
          <svg width="100%" height={L.height} role="img" aria-label={aria} style={{ display: 'block', fontSize: 14 }}>
            {kinds.map((kind, pi) => {
              const p = L.panels[pi];
              const x = (v: number) => p.plotX + (v / axisMax) * p.plotW;
              const bottom = p.rowsY + rankers.length * L.rowH;
              return (
                <g key={kind.key}>
                  <text x={p.x} y={p.y + 14} fontSize={14} fontWeight={600} fill={COLORS.ink}>{kind.title}</text>
                  {ticks.map((t) => (
                    <g key={t}>
                      <line x1={x(t)} x2={x(t)} y1={p.rowsY} y2={bottom} stroke={COLORS.grid} />
                      <text x={x(t)} y={bottom + 18} fontSize={14} fill={COLORS.muted} textAnchor="middle">{pct(t)}</text>
                    </g>
                  ))}
                  <text x={p.plotX + p.plotW / 2} y={bottom + 40} fontSize={14} fill={COLORS.muted} textAnchor="middle">
                    Share of later picks found in the top {k}
                  </text>
                  {rankers.map((r, i) => {
                    const iv = r[kind.key];
                    const cy = rowCy(L, p, i, 36);
                    const hybrid = r.name === 'hybrid';
                    const showLabel = !L.mobile ? pi === 0 : true;
                    return (
                      <Tip key={r.name} title={`${rankerName(r.name)}: ${cell(iv)}`}>
                        <g>
                          {showLabel && (
                            <text
                              x={L.mobile ? p.x : 0}
                              y={L.mobile ? p.rowsY + i * L.rowH + 16 : cy}
                              dominantBaseline="central"
                              fontSize={14}
                              fontWeight={hybrid ? 600 : 400}
                              fill={COLORS.ink}
                            >
                              {rankerName(r.name)}
                            </text>
                          )}
                          <path d={barPath(x(0), x(iv.mean), cy)} fill={hybrid ? COLORS.hybrid : COLORS.other} />
                          <line x1={x(iv.low)} x2={x(iv.high)} y1={cy} y2={cy} stroke={COLORS.ink} strokeWidth={2} />
                          <line x1={x(iv.low)} x2={x(iv.low)} y1={cy - 4} y2={cy + 4} stroke={COLORS.ink} strokeWidth={2} />
                          <line x1={x(iv.high)} x2={x(iv.high)} y1={cy - 4} y2={cy + 4} stroke={COLORS.ink} strokeWidth={2} />
                          <text x={x(iv.high) + 8} y={cy} dominantBaseline="central" fontSize={14} fill={COLORS.ink} style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {pct(iv.mean)}
                          </text>
                        </g>
                      </Tip>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        )}
      </Box>
      <NumbersTable
        head={['Ranker', 'Strong picks', 'Any pick']}
        rows={rankers.map((r) => [rankerName(r.name), cell(r.strong), cell(r.any)])}
      />
    </Box>
  );
}
