'use client';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type { RankResponse, RankerInfo } from '@/app/_data/types';
import Paper from '@mui/material/Paper';
import RoleCard from './RoleCard';
import { formatDate } from './format';

export interface Column {
  data: RankResponse | null;
  loading: boolean;
  error: string | null;
}

function SkeletonCard() {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 } }}>
      <Stack direction="row" spacing={1.5}>
        <Skeleton variant="rounded" width={28} height={24} sx={{ flexShrink: 0 }} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Skeleton variant="rounded" width="60%" height={22} />
          <Skeleton variant="rounded" width="45%" height={20} sx={{ mt: 0.25 }} />
          <Skeleton variant="rounded" width="80%" height={20} sx={{ mt: 1 }} />
          <Skeleton variant="rounded" width="65%" height={16} sx={{ mt: 0.5 }} />
          <Skeleton variant="rounded" width="55%" height={16} sx={{ mt: 0.5 }} />
        </Box>
      </Stack>
    </Paper>
  );
}

export interface Other {
  letter: string;
  label: string;
  /** roleId -> rank in the other list, over every fetched result. */
  ranks: Map<string, number>;
  loaded: boolean;
}

export function LetterBadge({ letter }: { letter: string }) {
  const solid = letter === 'A';
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        width: 20,
        height: 20,
        flexShrink: 0,
        borderRadius: '4px',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '0.75rem',
        fontWeight: 600,
        bgcolor: solid ? '#161A22' : '#fff',
        color: solid ? '#fff' : '#161A22',
        border: '1px solid #161A22',
      }}
    >
      {letter}
    </Box>
  );
}

export default function RankedList({
  ranker,
  column,
  recruiterName,
  letter,
  other,
  onRetry,
}: {
  ranker: RankerInfo;
  column: Column;
  recruiterName: string;
  letter?: string;
  other?: Other;
  onRetry: () => void;
}) {
  const { data, loading, error } = column;
  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minHeight: 20, minWidth: 0 }}>
        {letter && <LetterBadge letter={letter} />}
        <Typography variant="subtitle2" noWrap sx={{ minWidth: 0 }}>
          {ranker.label}
        </Typography>
        {ranker.stub && (
          <Tooltip title="Placeholder scoring until the real rankers land. Reasons still come from data." enterTouchDelay={0}>
            <Chip size="small" label="stub" sx={{ bgcolor: 'transparent', border: '1px solid #DFE3E9', color: 'text.disabled', flexShrink: 0 }} />
          </Tooltip>
        )}
      </Stack>
      <Box sx={{ minHeight: 16, mb: 1.5, mt: 0.25 }}>
        {data ? (
          <Typography variant="caption" color="text.disabled" component="p" sx={{ m: 0 }}>
            {data.candidates} candidates · {data.ms} ms · as of {formatDate(data.asOf)}
          </Typography>
        ) : loading ? (
          <Skeleton width={220} height={16} />
        ) : null}
      </Box>
      {error ? (
        <Alert severity="error" action={<Button size="small" onClick={onRetry}>Retry</Button>}>
          {error}
        </Alert>
      ) : !data && loading ? (
        <Stack spacing={1.5}>
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </Stack>
      ) : data && data.results.length === 0 ? (
        <Box sx={{ border: '1px dashed #DFE3E9', borderRadius: 2, p: 3, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            No open roles to rank for {recruiterName}. {data.candidates} candidates were considered.
          </Typography>
        </Box>
      ) : data ? (
        <Stack spacing={1.5} sx={{ opacity: loading ? 0.5 : 1, transition: 'opacity 0.15s' }}>
          {data.results.map((r) => (
            <RoleCard
              key={r.roleId}
              role={r}
              match={
                other
                  ? {
                      otherLetter: other.letter,
                      otherLabel: other.label,
                      otherRank: other.ranks.get(r.roleId) ?? null,
                      loaded: other.loaded,
                    }
                  : undefined
              }
            />
          ))}
        </Stack>
      ) : null}
    </Box>
  );
}
