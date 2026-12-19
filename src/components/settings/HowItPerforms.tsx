'use client';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { RankResponse } from '@/app/_data/types';
import PerformanceTab, { type PerformanceState } from '@/components/performance/PerformanceTab';
import { formatDate } from '@/components/format';

/** Second part of the settings panel: how the model ranks, then the test results. */
export default function HowItPerforms({ ranking, perf, onRetry }: { ranking: RankResponse | null; perf: PerformanceState; onRetry: () => void }) {
  return (
    <Box component="section" aria-labelledby="perf-h">
      <Typography id="perf-h" variant="h6" component="h2" sx={{ fontSize: 18, fontWeight: 600 }}>How it performs</Typography>
      <Box role="note" sx={{ mt: 1, mb: 2, p: 1.5, bgcolor: '#F1ECFE', borderRadius: '10px', fontSize: 14, color: '#161A22' }}>
        These numbers are for the model as it ships. They are not for a recruiter&apos;s own settings, weight factors, filters or starred roles.
      </Box>
      <Box component="section" aria-labelledby="about-h" sx={{ border: '1px solid #E3E6EC', borderRadius: '16px', p: 2, mb: 3 }}>
        <Typography id="about-h" variant="h6" component="h3" sx={{ fontSize: 16 }}>About the model</Typography>
        <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.5 }}>Hybrid model</Typography>
        <Typography variant="body2" sx={{ color: '#4E5665', mt: 0.5 }}>
          It scores every open role from the recruiter&apos;s past roles, stated preferences, skills, company history and how many recruiters picked the role up recently. It was fitted to which roles recruiters actually picked up.
        </Typography>
        <Typography variant="body2" sx={{ color: '#4E5665', mt: 0.5 }}>
          Roles you star count as part of your history once you re-rank. Other feedback is stored and not used yet.
        </Typography>
        <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 16px', m: 0, mt: 1.5, fontSize: 14 }}>
          <Box component="dt" sx={{ color: '#4E5665' }}>Roles ranked</Box><Box component="dd" sx={{ m: 0 }}>{ranking ? ranking.candidates : '…'}</Box>
          <Box component="dt" sx={{ color: '#4E5665' }}>Data as of</Box><Box component="dd" sx={{ m: 0 }}>{ranking ? formatDate(ranking.asOf) : '…'}</Box>
          <Box component="dt" sx={{ color: '#4E5665' }}>Response time</Box><Box component="dd" sx={{ m: 0 }}>{ranking ? `${ranking.ms} ms` : '…'}</Box>
        </Box>
      </Box>
      <PerformanceTab state={perf} onRetry={onRetry} />
    </Box>
  );
}
