'use client';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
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
    <Box sx={{ maxWidth: 420, mt: 8, mx: 'auto', textAlign: 'center' }}>
      <Typography variant="h5" component="h2">Pick a recruiter</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        Pick a recruiter to see open roles ranked for them.
      </Typography>
      <Typography sx={{ mt: 3, mb: 1, fontSize: '0.75rem', lineHeight: 1.333, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'text.disabled', textAlign: 'left' }}>
        Most history
      </Typography>
      <Stack spacing={1}>
        {loading
          ? [0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={40} />)
          : suggestions.slice(0, 3).map((r) => (
              <Button
                key={r.id}
                variant="outlined"
                onClick={() => onPick(r)}
                sx={{ height: 40, justifyContent: 'space-between', color: 'text.primary', borderColor: '#DFE3E9', bgcolor: '#fff', '&:hover': { bgcolor: 'action.hover', borderColor: '#DFE3E9' } }}
              >
                <span>{r.name}</span>
                <Typography component="span" sx={{ fontSize: '0.75rem', fontWeight: 400, color: 'text.disabled' }}>
                  {r.historyRoles} worked
                </Typography>
              </Button>
            ))}
      </Stack>
    </Box>
  );
}
