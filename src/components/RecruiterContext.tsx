'use client';
import { useState } from 'react';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { PastRole, RecruiterDetail, RecruiterSummary } from '@/app/_data/types';
import { formatMonth } from './format';

const label12 = { fontSize: '0.75rem', lineHeight: 1.333, color: 'text.disabled' } as const;
const sectionLabel = { ...label12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' } as const;

function ChipRow({ label, values }: { label: string; values: string[] }) {
  const [all, setAll] = useState(false);
  if (values.length === 0) return null;
  const shown = all ? values : values.slice(0, 6);
  return (
    <Box>
      <Typography component="div" sx={{ ...label12, mb: 0.5 }}>{label}</Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
        {shown.map((v) => (
          <Chip key={v} size="small" label={v} />
        ))}
        {!all && values.length > 6 && (
          <Chip size="small" label={`+${values.length - 6}`} clickable onClick={() => setAll(true)} />
        )}
      </Stack>
    </Box>
  );
}

function Preferences({ prefs }: { prefs: RecruiterSummary['preferences'] }) {
  const free = prefs.freeText?.trim();
  const none =
    prefs.roleTypes.length + prefs.locations.length + prefs.functions.length === 0 && !free;
  return (
    <Stack spacing={1}>
      <Typography sx={sectionLabel}>Preferences</Typography>
      {none ? (
        <Typography variant="body2" color="text.secondary">No stated preferences</Typography>
      ) : (
        <>
          <ChipRow label="Role type" values={prefs.roleTypes} />
          <ChipRow label="Locations" values={prefs.locations} />
          <ChipRow label="Functions" values={prefs.functions} />
          {free && (
            <Typography variant="body2" color="text.secondary" sx={{ borderLeft: '2px solid #DFE3E9', pl: 1.5 }}>
              {free}
            </Typography>
          )}
        </>
      )}
    </Stack>
  );
}

function Outcome({ n, noun, highlight }: { n: number; noun: string; highlight?: boolean }) {
  const on = highlight && n > 0;
  return (
    <Box component="span" sx={on ? { color: '#1A7F4B', fontWeight: 600 } : undefined}>
      {n} {noun}
    </Box>
  );
}

function RoleSection({
  title,
  total,
  items,
  kind,
  empty,
}: {
  title: string;
  total: number;
  items: PastRole[];
  kind: 'worked' | 'saved';
  empty: string;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 5);
  return (
    <Stack spacing={0.5}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography sx={sectionLabel}>{title}</Typography>
        {total > items.length && items.length > 0 && (
          <Typography sx={label12}>latest {items.length} of {total}</Typography>
        )}
      </Box>
      {items.length === 0 ? (
        <Typography variant="body2" color="text.secondary">{empty}</Typography>
      ) : (
        <Box>
          {shown.map((p, i) => {
            const bits: React.ReactNode[] = [];
            if (kind === 'worked') {
              if (p.submitted !== undefined) bits.push(<Outcome key="s" n={p.submitted} noun="submitted" />);
              if (p.reachedClient !== undefined) bits.push(<Outcome key="r" n={p.reachedClient} noun="reached client" highlight />);
              if (p.interviewed !== undefined) bits.push(<Outcome key="i" n={p.interviewed} noun="interviewed" highlight />);
            }
            return (
              <Box
                key={`${p.roleId}-${i}`}
                sx={{ py: 1, borderTop: i === 0 ? 0 : '1px solid #DFE3E9' }}
              >
                <Typography variant="body2" noWrap title={p.title}>{p.title}</Typography>
                <Typography noWrap sx={label12}>
                  {p.company} · {kind === 'saved' ? 'saved ' : ''}{formatMonth(p.at)}
                </Typography>
                {bits.length > 0 && (
                  <Typography
                    component="div"
                    sx={{ ...label12, '& > span + span::before': { content: '" · "', whiteSpace: 'pre', fontWeight: 400, color: 'text.disabled' } }}
                  >
                    {bits}
                  </Typography>
                )}
              </Box>
            );
          })}
        </Box>
      )}
      {items.length > 5 && (
        <Box>
          <Button size="small" variant="text" onClick={() => setAll((a) => !a)} sx={{ fontSize: '0.75rem', ml: -0.5, minWidth: 0 }}>
            {all ? 'Show fewer' : `Show ${items.length - 5} more`}
          </Button>
        </Box>
      )}
    </Stack>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <Box>
      <Typography variant="h5" component="div" sx={{ fontVariantNumeric: 'tabular-nums' }}>{n}</Typography>
      <Typography sx={label12}>{label}</Typography>
    </Box>
  );
}

export function ContextBody({
  detail,
  loading,
  error,
  onRetry,
  showHeading,
}: {
  detail: RecruiterDetail | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  showHeading: boolean;
}) {
  if (error) {
    return (
      <Alert severity="error" action={<Button size="small" onClick={onRetry}>Retry</Button>}>{error}</Alert>
    );
  }
  if (!detail || loading) {
    return (
      <Stack spacing={2}>
        {showHeading && (
          <Box>
            <Skeleton width="60%" height={22} />
            <Stack direction="row" spacing={3} sx={{ mt: 1 }}>
              <Skeleton width={56} height={44} />
              <Skeleton width={56} height={44} />
            </Stack>
          </Box>
        )}
        <Stack direction="row" spacing={0.5}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" width={56} height={22} />)}
        </Stack>
        {[0, 1, 2, 3, 4].map((i) => (
          <Box key={i}>
            <Skeleton width="80%" height={20} />
            <Skeleton width="55%" height={16} />
            <Skeleton width="65%" height={16} />
          </Box>
        ))}
      </Stack>
    );
  }
  return (
    <Stack spacing={2}>
      {showHeading && (
        <Box>
          <Typography variant="subtitle1" component="h2">{detail.name}</Typography>
          <Stack direction="row" spacing={3} sx={{ mt: 1 }}>
            <Stat n={detail.historyRoles} label="roles worked" />
            <Stat n={detail.savedRoles} label="saved" />
          </Stack>
        </Box>
      )}
      <Preferences prefs={detail.preferences} />
      <RoleSection
        title="Worked"
        total={detail.historyRoles}
        items={detail.worked}
        kind="worked"
        empty={`No roles worked before ${detail.asOf}`}
      />
      <RoleSection title="Saved" total={detail.savedRoles} items={detail.saved} kind="saved" empty="No saved roles" />
    </Stack>
  );
}

export default function RecruiterContext({
  summary,
  detail,
  loading,
  error,
  onRetry,
  variant,
}: {
  summary: RecruiterSummary;
  detail: RecruiterDetail | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  variant: 'panel' | 'accordion';
}) {
  if (variant === 'panel') {
    return (
      <Paper variant="outlined" sx={{ p: 2 }}>
        <ContextBody detail={detail} loading={loading} error={error} onRetry={onRetry} showHeading />
      </Paper>
    );
  }
  const p = summary.preferences;
  const chips = [...p.roleTypes, ...p.locations, ...p.functions].slice(0, 3);
  return (
    <Accordion disableGutters elevation={0} variant="outlined" sx={{ borderRadius: 2, borderColor: '#DFE3E9', '&::before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle2" noWrap>{summary.name}</Typography>
          <Typography sx={label12}>{summary.historyRoles} worked · {summary.savedRoles} saved</Typography>
          {chips.length > 0 && (
            <Stack direction="row" spacing={0.5} sx={{ mt: 0.5, overflow: 'hidden' }}>
              {chips.map((c) => <Chip key={c} size="small" label={c} />)}
            </Stack>
          )}
        </Box>
      </AccordionSummary>
      <AccordionDetails>
        <ContextBody detail={detail} loading={loading} error={error} onRetry={onRetry} showHeading={false} />
      </AccordionDetails>
    </Accordion>
  );
}
