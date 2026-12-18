import Box from '@mui/material/Box';
import { Tip } from './chartLayout';
import { COLORS } from './format';
import { useWidth } from './useWidth';

export interface Dot {
  rank: number;
  strong: boolean;
  title: string;
  company: string;
}

const PAD = 14;
const HEIGHT = 110;
const AXIS_Y = 84;
const BASE_Y = 70;
const LEVEL = 12;
const MAX_LEVELS = 4;
const NEAR = 11;
const BAND = '#EEF1FC';

export default function RankPicture({ name, dots, candidates, k }: { name: string; dots: Dot[]; candidates: number; k: number }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const cand = Math.max(candidates, 2);
  const plotW = Math.max(40, W - 2 * PAD);
  const x = (rank: number) => PAD + (Math.log(rank) / Math.log(cand)) * plotW;
  const bandX = x(k + 0.5);

  const sorted = [...dots].sort((a, b) => a.rank - b.rank);
  const lastX: number[] = [];
  const placed = sorted.map((d) => {
    const cx = x(d.rank);
    let level = 0;
    while (level < MAX_LEVELS - 1 && level in lastX && cx - lastX[level] < NEAR) level++;
    lastX[level] = cx;
    return { ...d, cx, cy: BASE_Y - level * LEVEL };
  });

  const wanted = [1, k, 50, 100, candidates].filter((t, i, a) => t >= 1 && t <= candidates && a.indexOf(t) === i).sort((a, b) => a - b);
  const ticks = wanted.filter((t, i) => i === wanted.length - 1 || x(wanted[i + 1]) - x(t) >= 28);

  const ranks = sorted.map((d) => d.rank).join(', ');
  const strongRanks = sorted.filter((d) => d.strong).map((d) => d.rank).join(', ');
  const hits = sorted.filter((d) => d.rank <= k).length;
  const m = sorted.length;
  const aria =
    `${name}: ${m} later ${m === 1 ? 'pick' : 'picks'} at ${m === 1 ? 'rank' : 'ranks'} ${ranks} of ${candidates}. ${hits} in the top ${k}. ` +
    (strongRanks ? `Strong ${strongRanks.includes(',') ? 'picks at ranks' : 'pick at rank'} ${strongRanks}.` : 'No strong picks.');

  const s = sorted.filter((d) => d.strong).length;
  const tail =
    m === 1 ? (s === 1 ? 'It is a strong pick.' : 'It is a weak pick.') : s === 0 ? 'None are strong.' : s === m ? 'All are strong.' : `${s} of ${m} are strong.`;

  return (
    <Box sx={{ mb: 3 }}>
      <Box ref={ref} sx={{ minHeight: HEIGHT }}>
        {W > 0 && (
          <svg width="100%" height={HEIGHT} role="img" aria-label={aria} style={{ display: 'block', fontSize: 14 }}>
            <rect x={0} y={22} width={bandX} height={AXIS_Y - 22} fill={BAND} />
            <line x1={bandX} x2={bandX} y1={22} y2={AXIS_Y} stroke={COLORS.hybrid} strokeWidth={1.5} />
            <text x={4} y={16} fontSize={14} fill={COLORS.ink}>Top {k}</text>
            <text x={bandX + 6} y={16} fontSize={14} fill={COLORS.muted}>Ranked {k + 1} to {candidates}</text>
            <line x1={PAD} x2={W - PAD} y1={AXIS_Y} y2={AXIS_Y} stroke={COLORS.grid} />
            {ticks.map((t) => (
              <g key={t}>
                <line x1={x(t)} x2={x(t)} y1={AXIS_Y} y2={AXIS_Y + 4} stroke={COLORS.muted} />
                <text x={x(t)} y={AXIS_Y + 20} fontSize={14} fill={COLORS.muted} textAnchor="middle">{t}</text>
              </g>
            ))}
            {placed.map((d) => {
              const inside = d.rank <= k;
              const c = inside ? COLORS.hybrid : COLORS.muted;
              return (
                <Tip key={`${d.rank}-${d.title}-${d.company}`} title={`Rank ${d.rank} of ${candidates} \u00b7 ${d.title}, ${d.company} \u00b7 ${d.strong ? 'strong' : 'weak'} pick`}>
                  <circle cx={d.cx} cy={d.cy} r={5} fill={d.strong ? c : '#fff'} stroke={c} strokeWidth={d.strong ? 0 : 2} />
                </Tip>
              );
            })}
          </svg>
        )}
      </Box>
      <Box sx={{ fontSize: '0.875rem', color: 'text.secondary', mt: 0.5 }}>
        Rank, 1 to {candidates}. The left side is stretched so the top {k} is readable.
      </Box>
      <Box sx={{ fontSize: '0.875rem', color: 'text.secondary', mt: 1, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <svg width={14} height={14} aria-hidden style={{ flexShrink: 0 }}><circle cx={7} cy={7} r={5} fill={COLORS.muted} /></svg>
          Strong pick: a dashboard submission or a save.
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <svg width={14} height={14} aria-hidden style={{ flexShrink: 0 }}><circle cx={7} cy={7} r={5} fill="#fff" stroke={COLORS.muted} strokeWidth={2} /></svg>
          Weak pick: an older submission with no recorded origin.
        </Box>
        <Box>{tail}</Box>
      </Box>
    </Box>
  );
}
