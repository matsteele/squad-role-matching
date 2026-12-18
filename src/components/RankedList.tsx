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
import RoleCard, { type InBoth } from './RoleCard';
import { formatDate } from './format';

export interface Column {
  data: RankResponse | null;
  loading: boolean;
  error: string | null;
}

export default function RankedList({
  ranker,
  column,
  recruiterName,
  inBoth,
  onRetry,
}: {
  ranker: RankerInfo;
  column: Column;
  recruiterName: string;
  inBoth?: Map<string, InBoth>;
  onRetry: () => void;
}) {
  const { data, loading, error } = column;
  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", mb: 0.5 }}>
        <Typography variant="subtitle2">{ranker.label}</Typography>
        {ranker.stub && (
          <Tooltip title="Placeholder scoring until the real rankers land. Reasons still come from data." enterTouchDelay={0}>
            <Chip size="small" color="warning" label="Stub ranker" />
          </Tooltip>
        )}
      </Stack>
      {data && (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5, mt: 0 }}>
          {data.candidates} candidates · {data.ms} ms · as of {formatDate(data.asOf)}
        </Typography>
      )}
      {error ? (
        <Alert severity="error" action={<Button size="small" onClick={onRetry}>Retry</Button>}>
          {error}
        </Alert>
      ) : !data && loading ? (
        <Stack spacing={1.5}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} variant="rounded" height={148} />
          ))}
        </Stack>
      ) : data && data.results.length === 0 ? (
        <Alert severity="info" variant="outlined">
          No open roles to rank for {recruiterName}. {data.candidates} candidates were considered.
        </Alert>
      ) : data ? (
        <Stack spacing={1.5} sx={{ opacity: loading ? 0.5 : 1, transition: 'opacity 0.15s' }}>
          {data.results.map((r) => (
            <RoleCard key={r.roleId} role={r} inBoth={inBoth?.get(r.roleId)} />
          ))}
        </Stack>
      ) : null}
    </Box>
  );
}
