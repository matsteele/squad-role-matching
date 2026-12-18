import Box from '@mui/material/Box';
import { Tip, layoutPanels, rowCy } from './chartLayout';
import { NumbersTable } from './NumbersTable';
import { COLORS, LABEL, diffCell, pts, rankerName, verdict, verdictWord, type Report } from './format';
import { useWidth } from './useWidth';

export default function DifferencePlot({ report }: { report: Report }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const { differences, setup } = report;
  const versus: string[] = [];
  for (const d of differences) if (!versus.includes(d.versus)) versus.push(d.versus);
  const find = (v: string, label: 'strong' | 'any') => differences.find((d) => d.versus === v && d.label === label);
  const axisMax = Math.ceil(Math.max(...differences.flatMap((d) => [Math.abs(d.low), Math.abs(d.high)])) * 10) / 10 || 0.1;
  const n = Math.round(axisMax * 10);
  const ticks = Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) / 10);
  const kinds = [
    { key: 'strong' as const, title: 'Strong picks' },
    { key: 'any' as const, title: 'Any pick' },
  ];
  const aria =
    'Difference plot. Hybrid minus each alternative, in points, with 95% intervals. ' +
    versus
      .flatMap((v) =>
        (['strong', 'any'] as const).map((l) => {
          const d = find(v, l);
          return d ? `vs ${rankerName(v)}, ${LABEL[l]}: ${pts(d.mean)}, ${pts(d.low)} to ${pts(d.high)}, ${verdictWord(verdict(d))}.` : '';
        }),
      )
      .join(' ');
  const L = W > 0 ? layoutPanels(W, versus.length, 2, 40, 76) : null;
  const strongN = differences.find((d) => d.label === 'strong')?.recruiters ?? setup.recruitersStrong;
  const anyN = differences.find((d) => d.label === 'any')?.recruiters ?? setup.recruitersAny;

  return (
    <Box>
      <Box component="h3" sx={{ fontSize: '0.875rem', fontWeight: 600, m: 0, mb: 1 }}>
        Hybrid minus each alternative, same recruiters
      </Box>
      <Box ref={ref} sx={{ minHeight: 200 }}>
        {L && (
          <svg width="100%" height={L.height} role="img" aria-label={aria} style={{ display: 'block', fontSize: 14 }}>
            {kinds.map((kind, pi) => {
              const p = L.panels[pi];
              const x = (v: number) => p.plotX + ((v + axisMax) / (2 * axisMax)) * p.plotW;
              const bottom = p.rowsY + versus.length * L.rowH;
              return (
                <g key={kind.key}>
                  <text x={p.x} y={p.y + 14} fontSize={14} fontWeight={600} fill={COLORS.ink}>{kind.title}</text>
                  {ticks.map((t) => (
                    <g key={t}>
                      <line x1={x(t)} x2={x(t)} y1={p.rowsY} y2={bottom} stroke={COLORS.grid} />
                      <text x={x(t)} y={bottom + 18} fontSize={14} fill={COLORS.muted} textAnchor="middle">{pts(t, 0)}</text>
                    </g>
                  ))}
                  <line x1={x(0)} x2={x(0)} y1={p.rowsY} y2={bottom} stroke="#4E5665" strokeWidth={1.5} />
                  <text x={x(-axisMax / 2)} y={bottom + 40} fontSize={14} fill={COLORS.muted} textAnchor="middle">
                    &larr; alternative better
                  </text>
                  <text x={x(axisMax / 2)} y={bottom + 40} fontSize={14} fill={COLORS.muted} textAnchor="middle">
                    hybrid better &rarr;
                  </text>
                  {versus.map((v, i) => {
                    const d = find(v, kind.key);
                    if (!d) return null;
                    const cy = rowCy(L, p, i, 38);
                    const vd = verdict(d);
                    const top = p.rowsY + i * L.rowH;
                    const showLabel = !L.mobile ? pi === 0 : true;
                    return (
                      <Tip key={v} title={`vs ${rankerName(v)}: ${diffCell(d)}, ${verdictWord(vd)}`}>
                        <g>
                          {showLabel && (
                            <text x={L.mobile ? p.x : 0} y={L.mobile ? top + 16 : cy} dominantBaseline="central" fontSize={14} fill={COLORS.ink}>
                              vs {rankerName(v)}
                            </text>
                          )}
                          <line x1={x(d.low)} x2={x(d.high)} y1={cy} y2={cy} stroke={COLORS.ink} strokeWidth={2} />
                          <line x1={x(d.low)} x2={x(d.low)} y1={cy - 4} y2={cy + 4} stroke={COLORS.ink} strokeWidth={2} />
                          <line x1={x(d.high)} x2={x(d.high)} y1={cy - 4} y2={cy + 4} stroke={COLORS.ink} strokeWidth={2} />
                          <circle
                            cx={x(d.mean)}
                            cy={cy}
                            r={5}
                            fill={vd === 'chance' ? '#fff' : COLORS.ink}
                            stroke={COLORS.ink}
                            strokeWidth={vd === 'chance' ? 2 : 0}
                          />
                          <text x={x(d.high) + 8} y={cy} dominantBaseline="central" fontSize={14} fill={COLORS.ink} style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {pts(d.mean)}
                          </text>
                          {L.mobile && (
                            <text x={p.x} y={top + 64} fontSize={14} fill={COLORS.muted} style={{ fontVariantNumeric: 'tabular-nums' }}>
                              {diffCell(d)}, {verdictWord(vd)}
                            </text>
                          )}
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
      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 3, rowGap: 0.5, mt: 1, fontSize: '0.875rem', color: 'text.secondary', alignItems: 'center' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <svg width={14} height={14} aria-hidden><circle cx={7} cy={7} r={5} fill={COLORS.ink} /></svg>
          interval clear of zero: unlikely to be chance
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <svg width={14} height={14} aria-hidden><circle cx={7} cy={7} r={5} fill="#fff" stroke={COLORS.ink} strokeWidth={2} /></svg>
          interval crosses zero: too close to call
        </Box>
      </Box>
      <Box sx={{ mt: 1, fontSize: '0.875rem', color: 'text.secondary' }}>
        Each recruiter&apos;s score under the hybrid minus their score under the alternative, averaged, in percentage
        points. Strong picks: {strongN} recruiters. Any pick: {anyN} recruiters. Intervals come from resampling
        recruiters.
      </Box>
      <NumbersTable
        head={['Comparison', 'Strong picks', 'Any pick']}
        rows={versus.map((v) => {
          const s = find(v, 'strong');
          const a = find(v, 'any');
          return [`vs ${rankerName(v)}`, s ? diffCell(s) : '', a ? diffCell(a) : ''];
        })}
      />
    </Box>
  );
}
