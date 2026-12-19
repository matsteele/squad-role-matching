import type { ReactNode } from 'react';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import DragHandleIcon from '@mui/icons-material/DragHandle';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { LABEL, rankerName, verdict, type Report, type Verdict } from './format';

/** One list per verdict: ranker names followed by the labels that share that verdict. */
export function verdictLists(report: Report): Record<Verdict, string[]> {
  const versus: string[] = [];
  for (const d of report.differences) if (!versus.includes(d.versus)) versus.push(d.versus);
  const out: Record<Verdict, string[]> = { ahead: [], behind: [], chance: [] };
  for (const v of versus) {
    const rows = report.differences.filter((d) => d.versus === v);
    for (const kind of ['ahead', 'behind', 'chance'] as const) {
      const hit = rows.filter((d) => verdict(d) === kind);
      if (hit.length === 0) continue;
      const tag = hit.length === rows.length && rows.length > 1 ? 'both' : hit.map((d) => LABEL[d.label]).join(', ');
      out[kind].push(`${rankerName(v)} (${tag})`);
    }
  }
  return out;
}

function Line({ icon, lead, items }: { icon: ReactNode; lead: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', py: 0.25 }}>
      <Box sx={{ mt: '3px', display: 'flex', color: '#4E5665', flexShrink: 0 }}>{icon}</Box>
      <Typography variant="body2" sx={{ color: '#161A22' }}>
        <b style={{ fontWeight: 600 }}>{lead}</b> {items.join('; ')}
      </Typography>
    </Box>
  );
}

export default function VerdictBox({ report }: { report: Report }) {
  const l = verdictLists(report);
  const icon = { sx: { fontSize: 16 } };
  return (
    <>
      <Box sx={{ bgcolor: '#fff', border: '1px solid #DFE3E9', borderLeft: '3px solid #6B3BF5', borderRadius: 1, px: 2, py: 1.25 }}>
        <Line icon={<ArrowUpwardIcon {...icon} />} lead="Hybrid is ahead of:" items={l.ahead} />
        <Line icon={<ArrowDownwardIcon {...icon} />} lead="Hybrid is behind:" items={l.behind} />
        <Line icon={<DragHandleIcon {...icon} />} lead="Too close to call:" items={l.chance} />
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 3 }}>
        &ldquo;Too close to call&rdquo; means the gap could be chance: with this many recruiters, a rerun on a similar
        group could come out the other way.
      </Typography>
    </>
  );
}
