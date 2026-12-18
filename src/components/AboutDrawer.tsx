'use client';
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import type { RankResponse } from '@/app/_data/types';
import PerformanceTab, { type PerformanceState } from './performance/PerformanceTab';
import { formatDate } from './format';

/** Right-hand drawer: how the model ranks, then the test results. Opened from "How it performs". */
export default function AboutDrawer({
  open, onClose, ranking, perf, onRetry,
}: {
  open: boolean;
  onClose: () => void;
  ranking: RankResponse | null;
  perf: PerformanceState;
  onRetry: () => void;
}) {
  return (
    <Drawer anchor="right" open={open} onClose={onClose} slotProps={{ paper: { sx: { width: { xs: '100%', sm: 760 }, maxWidth: '100%', bgcolor: '#fff' }, 'aria-label': 'How it performs' } }}>
      <Box sx={{ p: { xs: 2, sm: 3 }, overflowX: 'hidden' }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
          <Typography variant="h5" component="h2">How it performs</Typography>
          <IconButton aria-label="Close" onClick={onClose}><CloseIcon /></IconButton>
        </Stack>
        <Box component="section" aria-labelledby="about-h" sx={{ border: '1px solid #E3E6EC', borderRadius: '16px', p: 2, mb: 3 }}>
          <Typography id="about-h" variant="h6" component="h3">About the model</Typography>
          <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.5 }}>Hybrid model</Typography>
          <Typography variant="body2" sx={{ color: '#4E5665', mt: 0.5 }}>
            It scores every open role from the recruiter&apos;s past roles, stated preferences, skills, company history and how many recruiters picked the role up recently. It was fitted to which roles recruiters actually picked up.
          </Typography>
          <Typography variant="body2" sx={{ color: '#4E5665', mt: 0.5 }}>
            Roles you mark as a good match count as part of your history. Other feedback is stored and not used yet.
          </Typography>
          <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 16px', m: 0, mt: 1.5, fontSize: 14 }}>
            <Box component="dt" sx={{ color: '#4E5665' }}>Roles ranked</Box><Box component="dd" sx={{ m: 0 }}>{ranking ? ranking.candidates : '…'}</Box>
            <Box component="dt" sx={{ color: '#4E5665' }}>Data as of</Box><Box component="dd" sx={{ m: 0 }}>{ranking ? formatDate(ranking.asOf) : '…'}</Box>
            <Box component="dt" sx={{ color: '#4E5665' }}>Response time</Box><Box component="dd" sx={{ m: 0 }}>{ranking ? `${ranking.ms} ms` : '…'}</Box>
          </Box>
        </Box>
        <PerformanceTab state={perf} onRetry={onRetry} />
      </Box>
    </Drawer>
  );
}
