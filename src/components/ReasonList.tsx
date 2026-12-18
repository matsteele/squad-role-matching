'use client';
import { useState } from 'react';
import Box from '@mui/material/Box';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import HistoryIcon from '@mui/icons-material/History';
import HubOutlinedIcon from '@mui/icons-material/HubOutlined';
import TuneIcon from '@mui/icons-material/Tune';
import BuildOutlinedIcon from '@mui/icons-material/BuildOutlined';
import BusinessIcon from '@mui/icons-material/Business';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import PriorityHighIcon from '@mui/icons-material/PriorityHigh';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import type { Reason } from '@/app/_data/types';
import { formatEvidenceValue, humaniseKey } from './format';

const KINDS: Record<string, { icon: React.ElementType; label: string }> = {
  similar_past_role: { icon: HistoryIcon, label: 'Similar to a role you worked' },
  semantic: { icon: HubOutlinedIcon, label: 'Similar description' },
  preference: { icon: TuneIcon, label: 'Your stated preferences' },
  skill_overlap: { icon: BuildOutlinedIcon, label: 'Skills overlap' },
  company: { icon: BusinessIcon, label: 'Company you know' },
  track_record: { icon: TrendingUpIcon, label: 'Your track record' },
  priority: { icon: PriorityHighIcon, label: 'Role priority' },
};

function ReasonRow({ reason }: { reason: Reason }) {
  const [open, setOpen] = useState(false);
  const kind = KINDS[reason.kind] ?? { icon: InfoOutlinedIcon, label: reason.kind };
  const Icon = kind.icon;
  const entries = Object.entries(reason.evidence ?? {});
  const share =
    reason.contribution > 0 && reason.contribution <= 1
      ? `${Math.round(reason.contribution * 100)}%`
      : reason.contribution.toFixed(2);
  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
        <Tooltip title={kind.label} enterTouchDelay={0}>
          <Icon fontSize="small" color="action" sx={{ mt: '2px' }} />
        </Tooltip>
        <Typography variant="body2" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
          {reason.text}
        </Typography>
        {entries.length > 0 && (
          <IconButton
            size="small"
            aria-label={open ? 'Hide evidence' : 'Show evidence'}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            sx={{ mt: '-4px', transform: open ? 'rotate(180deg)' : 'none' }}
          >
            <ExpandMoreIcon fontSize="small" />
          </IconButton>
        )}
      </Stack>
      {entries.length > 0 && (
        <Collapse in={open} unmountOnExit>
          <Box
            component="dl"
            sx={{
              typography: 'caption',
              color: 'text.secondary',
              bgcolor: 'action.hover',
              p: 1,
              m: 0,
              mt: 0.5,
              ml: 3.5,
              borderRadius: 1,
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              columnGap: 1.5,
              rowGap: 0.25,
            }}
          >
            {entries.map(([k, v]) => (
              <Box key={k} sx={{ display: 'contents' }}>
                <Box component="dt" sx={{ fontWeight: 600 }}>{humaniseKey(k)}</Box>
                <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>{formatEvidenceValue(v)}</Box>
              </Box>
            ))}
            <Box component="dt" sx={{ fontWeight: 600 }}>Share of score</Box>
            <Box component="dd" sx={{ m: 0 }}>{share}</Box>
          </Box>
        </Collapse>
      )}
    </Box>
  );
}

export default function ReasonList({ reasons }: { reasons: Reason[] }) {
  if (reasons.length === 0) return null;
  return (
    <Stack spacing={0.75}>
      {reasons.slice(0, 3).map((r, i) => (
        <ReasonRow key={`${r.kind}-${i}`} reason={r} />
      ))}
    </Stack>
  );
}
