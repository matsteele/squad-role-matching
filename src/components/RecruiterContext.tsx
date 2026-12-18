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
import Divider from '@mui/material/Divider';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { PastRole, RecruiterDetail, RecruiterSummary } from '@/app/_data/types';
import { formatMonth } from './format';

function ChipRow({ label, values }: { label: string; values: string[] }) {
  const [all, setAll] = useState(false);
  if (values.length === 0) return null;
  const shown = all ? values : values.slice(0, 6);
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="div">{label}</Typography>
      <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", rowGap: 0.5 }}>
        {shown.map((v) => (
          <Chip key={v} size="small" variant="outlined" label={v} />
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
      <Typography variant="overline">Preferences</Typography>
      {none ? (
        <Typography variant="body2" color="text.secondary">No stated preferences</Typography>
      ) : (
        <>
          <ChipRow label="Role type" values={prefs.roleTypes} />
          <ChipRow label="Locations" values={prefs.locations} />
          <ChipRow label="Functions" values={prefs.functions} />
          {free && (
            <Typography variant="body2" sx={{ fontStyle: 'italic' }}>&ldquo;{free}&rdquo;</Typography>
          )}
        </>
      )}
    </Stack>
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
      <Typography variant="overline">{title} ({total})</Typography>
      {items.length === 0 ? (
        <Typography variant="body2" color="text.secondary">{empty}</Typography>
      ) : (
        <List dense disablePadding>
          {shown.map((p, i) => {
            const bits: React.ReactNode[] = [];
            if (kind === 'worked') {
              if (p.submitted !== undefined) bits.push(<span key="s">{p.submitted} submitted</span>);
              if (p.reachedClient !== undefined)
                bits.push(
                  <Box key="r" component="span" sx={{ color: p.reachedClient > 0 ? 'success.main' : undefined }}>
                    {p.reachedClient} reached client
                  </Box>,
                );
              if (p.interviewed !== undefined) bits.push(<span key="i">{p.interviewed} interviewed</span>);
            }
            return (
              <ListItem key={`${p.roleId}-${i}`} disableGutters sx={{ display: 'block', py: 0.5 }}>
                <ListItemText
                  sx={{ m: 0 }}
                  primary={p.title}
                  secondary={`${p.company} · ${kind === 'saved' ? 'saved ' : ''}${formatMonth(p.at)}`}
                  slotProps={{ primary: { noWrap: true, title: p.title }, secondary: { noWrap: true } }}
                />
                {bits.length > 0 && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    component="div"
                    sx={{ '& > span + span::before, & > span + .MuiBox-root::before': { content: '" · "', whiteSpace: 'pre' } }}
                  >
                    {bits}
                  </Typography>
                )}
              </ListItem>
            );
          })}
        </List>
      )}
      {items.length > 5 && (
        <Box>
          <Button size="small" variant="text" onClick={() => setAll((a) => !a)}>
            {all ? 'Show fewer' : `Show ${items.length - 5} more`}
          </Button>
        </Box>
      )}
      {total > items.length && items.length > 0 && (
        <Typography variant="caption" color="text.secondary">
          Most recent {items.length} of {total}
        </Typography>
      )}
    </Stack>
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
        <Box>
          <Skeleton width="70%" />
          <Skeleton width="50%" />
          <Skeleton width="60%" />
        </Box>
        <Stack direction="row" spacing={0.5}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" width={56} height={24} />)}
        </Stack>
        {[0, 1, 2, 3, 4].map((i) => (
          <Box key={i}>
            <Skeleton width="80%" />
            <Skeleton width="55%" />
          </Box>
        ))}
      </Stack>
    );
  }
  return (
    <Stack spacing={2} divider={<Divider />}>
      {showHeading && (
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{detail.name}</Typography>
          <Typography variant="caption" color="text.secondary">
            {detail.historyRoles} roles worked · {detail.savedRoles} saved
          </Typography>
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
    return <ContextBody detail={detail} loading={loading} error={error} onRetry={onRetry} showHeading />;
  }
  const p = summary.preferences;
  const chips = [...p.roleTypes, ...p.locations, ...p.functions].slice(0, 3);
  return (
    <Accordion disableGutters elevation={0} variant="outlined" sx={{ borderRadius: 2, '&::before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
            {summary.name}: {summary.historyRoles} worked, {summary.savedRoles} saved
          </Typography>
          {chips.length > 0 && (
            <Stack direction="row" spacing={0.5} sx={{ mt: 0.5, overflow: 'hidden' }}>
              {chips.map((c) => <Chip key={c} size="small" variant="outlined" label={c} />)}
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
