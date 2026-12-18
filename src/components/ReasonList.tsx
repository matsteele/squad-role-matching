'use client';
import { useState } from 'react';
import Box from '@mui/material/Box';
import Collapse from '@mui/material/Collapse';
import ButtonBase from '@mui/material/ButtonBase';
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
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import type { Reason } from '@/app/_data/types';
import { formatEvidenceValue, highlightParts, humaniseKey, isHiddenEvidence } from './format';

const KINDS: Record<string, { icon: React.ElementType; label: string }> = {
  similar_past_role: { icon: HistoryIcon, label: 'Similar to a role you worked' },
  semantic: { icon: HubOutlinedIcon, label: 'Similar description' },
  preference: { icon: TuneIcon, label: 'Your stated preferences' },
  skill_overlap: { icon: BuildOutlinedIcon, label: 'Skills overlap' },
  company: { icon: BusinessIcon, label: 'Company you know' },
  track_record: { icon: TrendingUpIcon, label: 'Your track record' },
  priority: { icon: PriorityHighIcon, label: 'Role priority' },
  popularity: { icon: GroupsOutlinedIcon, label: 'Popular with recruiters' },
};

function ReasonRow({ reason, lead, share }: { reason: Reason; lead: boolean; share: number | null }) {
  const [open, setOpen] = useState(false);
  const kind = KINDS[reason.kind] ?? { icon: InfoOutlinedIcon, label: reason.kind };
  const Icon = kind.icon;
  const entries = Object.entries(reason.evidence ?? {}).filter(([k, v]) => !isHiddenEvidence(k, v));
  const expandable = entries.length > 0;
  const parts = highlightParts(reason.text, reason.kind, reason.evidence);

  const row = (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', width: '100%' }}>
      <Tooltip title={kind.label} enterTouchDelay={0}>
        <Icon
          sx={{
            fontSize: lead ? 16 : 14,
            mt: lead ? '3px' : '1px',
            color: lead ? 'primary.main' : 'text.disabled',
            flexShrink: 0,
          }}
        />
      </Tooltip>
      <Typography
        variant={lead ? 'body2' : 'caption'}
        component="span"
        sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', color: lead ? 'text.primary' : 'text.secondary' }}
      >
        {parts.map((p, i) =>
          p.strong ? (
            <Box key={i} component="strong" sx={{ fontWeight: 600, color: 'text.primary' }}>
              {p.t}
            </Box>
          ) : (
            <span key={i}>{p.t}</span>
          ),
        )}
      </Typography>
      {share !== null && (
        <Typography
          variant="caption"
          component="span"
          title="Share of the reasons shown"
          sx={{ color: 'text.disabled', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
        >
          {share}%
        </Typography>
      )}
      {expandable && (
        <ExpandMoreIcon
          sx={{
            fontSize: 16,
            color: 'text.disabled',
            flexShrink: 0,
            mt: lead ? '3px' : '0px',
            transform: open ? 'rotate(180deg)' : 'none',
          }}
        />
      )}
    </Stack>
  );

  return (
    <Box>
      {expandable ? (
        <ButtonBase
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} evidence: ${reason.text}`}
          sx={{
            textAlign: 'left',
            borderRadius: 0.5,
            mx: -0.5,
            px: 0.5,
            display: 'block',
            width: 'calc(100% + 8px)',
            '&:hover': { bgcolor: 'action.hover' },
          }}
        >
          {row}
        </ButtonBase>
      ) : (
        row
      )}
      {expandable && (
        <Collapse in={open} unmountOnExit>
          <Box
            component="dl"
            sx={{
              typography: 'caption',
              color: 'text.primary',
              bgcolor: 'action.hover',
              px: 1.5,
              py: 1,
              m: 0,
              mt: 0.5,
              ml: 3,
              borderRadius: 0.5,
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              columnGap: 1.5,
              rowGap: 0.25,
            }}
          >
            {entries.map(([k, v]) => (
              <Box key={k} sx={{ display: 'contents' }}>
                <Box component="dt" sx={{ color: 'text.disabled' }}>{humaniseKey(k)}</Box>
                <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>{formatEvidenceValue(v)}</Box>
              </Box>
            ))}
            {share !== null && (
              <>
                <Box component="dt" sx={{ color: 'text.disabled' }}>Share of reasons shown</Box>
                <Box component="dd" sx={{ m: 0 }}>{share}%</Box>
              </>
            )}
          </Box>
        </Collapse>
      )}
    </Box>
  );
}

export default function ReasonList({ reasons }: { reasons: Reason[] }) {
  if (reasons.length === 0) {
    return (
      <Typography variant="caption" component="p" sx={{ m: 0, color: 'text.disabled' }}>
        No supporting reason from this ranker.
      </Typography>
    );
  }
  const shown = reasons.slice(0, 3);
  const sum = shown.reduce((a, r) => a + (r.contribution > 0 ? r.contribution : 0), 0);
  const showShare = shown.length > 1 && sum > 0;
  return (
    <Stack spacing={0.5}>
      {shown.map((r, i) => (
        <ReasonRow
          key={`${r.kind}-${i}`}
          reason={r}
          lead={i === 0}
          share={showShare ? Math.round((100 * Math.max(r.contribution, 0)) / sum) : null}
        />
      ))}
    </Stack>
  );
}
