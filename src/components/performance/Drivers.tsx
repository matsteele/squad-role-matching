import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { Tip, barPath, layoutPanels, rowCy } from './chartLayout';
import { NumbersTable } from './NumbersTable';
import { Caption, Lead, Section } from './Section';
import { COLORS, groupName, pct, type Report } from './format';
import { useWidth } from './useWidth';

const shareText = (s: number) => (s > 0 && pct(s) === '0%' ? 'under 1%' : pct(s));

function Finding({ lead, children }: { lead: string; children: string }) {
  return (
    <Typography variant="body2" sx={{ mt: 1.5 }}>
      <b style={{ fontWeight: 600 }}>{lead}</b> {children}
    </Typography>
  );
}

export default function Drivers({ report }: { report: Report }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const { weights } = report;
  const axisMax = Math.ceil(Math.max(...weights.map((w) => w.share)) * 10) / 10 || 0.1;
  const ticks = Array.from({ length: Math.round(axisMax * 10) + 1 }, (_, i) => i / 10);
  const L = W > 0 ? layoutPanels(W, weights.length, 1, 36, 52) : null;
  const aria =
    'Bar chart. Share of score movement by kind of evidence. ' +
    weights.map((w) => `${groupName(w.group)}: ${shareText(w.share)}.`).join(' ');
  const companyCoef = weights.flatMap((w) => w.features).find((f) => f.name === 'company_worked')?.coef;

  return (
    <Section title="What drives a match">
      <Lead>
        The hybrid score adds up several kinds of evidence. This shows how much each one moves the score across the
        tested lists.
      </Lead>
      <Box ref={ref} sx={{ minHeight: 200 }}>
        {L && (
          <svg width="100%" height={L.height} role="img" aria-label={aria} style={{ display: 'block', fontSize: 14 }}>
            {(() => {
              const p = L.panels[0];
              const x = (v: number) => p.plotX + (v / axisMax) * p.plotW;
              const bottom = p.rowsY + weights.length * L.rowH;
              return (
                <g>
                  {ticks.map((t) => (
                    <g key={t}>
                      <line x1={x(t)} x2={x(t)} y1={p.rowsY} y2={bottom} stroke={COLORS.grid} />
                      <text x={x(t)} y={bottom + 18} fontSize={14} fill={COLORS.muted} textAnchor="middle">{pct(t)}</text>
                    </g>
                  ))}
                  <text x={p.plotX + p.plotW / 2} y={bottom + 40} fontSize={14} fill={COLORS.muted} textAnchor="middle">
                    Share of the movement in scores
                  </text>
                  {weights.map((w, i) => {
                    const cy = rowCy(L, p, i, 36);
                    return (
                      <Tip key={w.group} title={`${groupName(w.group)}: ${shareText(w.share)}`}>
                        <g>
                          <text
                            x={0}
                            y={L.mobile ? p.rowsY + i * L.rowH + 16 : cy}
                            dominantBaseline="central"
                            fontSize={14}
                            fill={COLORS.ink}
                          >
                            {groupName(w.group)}
                          </text>
                          <path d={barPath(x(0), x(w.share), cy)} fill={COLORS.other} />
                          <text x={x(w.share) + 8} y={cy} dominantBaseline="central" fontSize={14} fill={COLORS.ink} style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {shareText(w.share)}
                          </text>
                        </g>
                      </Tip>
                    );
                  })}
                </g>
              );
            })()}
          </svg>
        )}
      </Box>
      <NumbersTable head={['Kind of evidence', 'Share']} rows={weights.map((w) => [groupName(w.group), shareText(w.share)])} />
      <Caption>
        Share shows how much a kind of evidence moves the score. It does not show direction, and it does not show
        whether that evidence helps the ranking.
      </Caption>

      {weights[0]?.group === 'preferences' && (
        <Finding lead="Preferences move the score most, and are not enough alone.">
          {`Stated preferences account for ${pct(weights[0].share)} of the movement, the largest share. Yet in a separate check, ranking on preferences alone did no better than a random order.`}
        </Finding>
      )}
      {companyCoef !== undefined && companyCoef < 0 && (
        <Finding lead="Having worked with the company lowers the score.">
          {'The weight on "worked with the company before" is negative. Once similarity to past roles is counted, a past relationship with the company pushes a role down, not up.'}
        </Finding>
      )}
    </Section>
  );
}
