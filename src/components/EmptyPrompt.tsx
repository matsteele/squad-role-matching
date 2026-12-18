'use client';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { RecruiterSummary } from '@/app/_data/types';

export default function EmptyPrompt({
  suggestions,
  loading,
  onPick,
}: {
  suggestions: RecruiterSummary[];
  loading: boolean;
  onPick: (r: RecruiterSummary) => void;
}) {
  return (
    <Box sx={{ maxWidth: 480, mt: 8, mx: 'auto', textAlign: 'center' }}>
      <Typography variant="body1">Pick a recruiter to see open roles ranked for them.</Typography>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2, mb: 1 }}>
        Most history:
      </Typography>
      <Stack direction="row" spacing={1} sx={{ justifyContent: "center", flexWrap: "wrap" }}>
        {loading
          ? [0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" width={160} height={32} />)
          : suggestions.slice(0, 3).map((r) => (
              <Chip key={r.id} clickable label={`${r.name} · ${r.historyRoles} worked`} onClick={() => onPick(r)} />
            ))}
      </Stack>
    </Box>
  );
}
