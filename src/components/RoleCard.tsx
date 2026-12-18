'use client';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import type { RankedRole } from '@/app/_data/types';
import ReasonList from './ReasonList';
import { formatArrangement, formatComp } from './format';

export interface Match {
  otherLetter: string;
  otherLabel: string;
  /** Rank this role has in the other list, or null when absent. */
  otherRank: number | null;
  /** False while the other list is still loading. */
  loaded: boolean;
}

const TOP_N = 20;

export default function RoleCard({ role, match }: { role: RankedRole; match?: Match }) {
  const comp = formatComp(role.compText, role.maxComp);
  const arrangement = formatArrangement(role.workArrangement);
  const loc = role.location?.trim() || null;
  const showArrangement =
    arrangement && !(loc && loc.toLowerCase().startsWith(arrangement.toLowerCase()));

  const compNode = (
    <Box
      component="span"
      sx={{
        color: comp.missing ? 'text.disabled' : undefined,
        textDecoration: comp.shortened ? 'underline dotted' : undefined,
      }}
    >
      {comp.text}
    </Box>
  );
  const metaParts: React.ReactNode[] = [
    comp.shortened && role.compText ? (
      <span key="c">
        <Tooltip title={role.compText} enterTouchDelay={0}>
          {compNode}
        </Tooltip>
      </span>
    ) : (
      <span key="c">{compNode}</span>
    ),
  ];
  if (loc) metaParts.push(<span key="l">{loc}</span>);
  if (showArrangement) metaParts.push(<span key="w">{arrangement}</span>);

  const agreeSx = { bgcolor: '#EEF1FC', color: '#24369C', fontWeight: 600 };
  const priority = role.priority && role.priority !== 'Critical' ? `${role.priority} priority` : null;
  const metaText = [
    role.company,
    comp.text,
    loc,
    showArrangement ? arrangement : null,
    priority,
  ]
    .filter(Boolean)
    .join(' · ');

  let matchTag: React.ReactNode = null;
  let agree = false;
  if (match && match.loaded) {
    if (match.otherRank === null) {
      matchTag = (
        <Typography variant="caption" component="span" sx={{ color: 'text.disabled', whiteSpace: 'nowrap' }}>
          not in {match.otherLetter}&apos;s top {TOP_N}
        </Typography>
      );
    } else {
      const diff = match.otherRank - role.rank;
      const arrow = diff === 0 ? '=' : diff > 0 ? `↓${diff}` : `↑${-diff}`;
      agree = role.rank <= 10 && match.otherRank <= 10;
      const where =
        diff === 0 ? 'same place as here' : `${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'place' : 'places'} ${diff > 0 ? 'lower' : 'higher'} than here`;
      const tip = `Ranked #${match.otherRank} by ${match.otherLabel}, ${where}`;
      matchTag = (
        <Tooltip title={tip} enterTouchDelay={0}>
          <Chip
            size="small"
            aria-label={tip}
            label={`${agree ? 'In both top 10 · ' : ''}${match.otherLetter} #${match.otherRank} ${arrow}`}
            sx={
              agree
                ? agreeSx
                : { bgcolor: 'transparent', border: '1px solid #DFE3E9', fontVariantNumeric: 'tabular-nums' }
            }
          />
        </Tooltip>
      );
    }
  }

  const markers = (
    <Stack
      direction="row"
      sx={{ gap: 0.5, flexShrink: 0, flexWrap: 'wrap', alignItems: 'center', maxWidth: '100%' }}
    >
      {role.priority === 'Critical' && (
        <Chip size="small" label="Critical" sx={{ bgcolor: '#FEECEA', color: '#B42318', fontWeight: 600 }} />
      )}
      {role.savedByRecruiter && (
        <Chip size="small" icon={<BookmarkIcon />} label="You saved this" sx={agreeSx} />
      )}
      {matchTag}
    </Stack>
  );

  return (
    <Paper
      variant="outlined"
      sx={{ p: { xs: 1.5, sm: 2 }, ...(agree && { borderLeft: '3px solid #3046C5' }) }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
        <Typography
          variant="h5"
          component="span"
          sx={{ width: 28, flexShrink: 0, color: '#161A22', fontVariantNumeric: 'tabular-nums' }}
        >
          {role.rank}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <Typography
              variant="subtitle1"
              component="h3"
              title={role.title}
              sx={{
                flex: '1 1 200px',
                minWidth: 0,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                overflowWrap: 'anywhere',
              }}
            >
              {role.title}
            </Typography>
            {markers}
          </Box>
          <Typography
            variant="body2"
            color="text.secondary"
            title={metaText}
            sx={{
              display: { xs: '-webkit-box', sm: 'block' },
              WebkitLineClamp: { xs: 2, sm: 'unset' },
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: { xs: 'normal', sm: 'nowrap' },
              '& > span + span::before': { content: '" · "', whiteSpace: 'pre' },
            }}
          >
            <Box component="span" sx={{ color: 'text.primary' }}>{role.company}</Box>
            {metaParts}
            {priority && (
              <Box component="span" sx={{ color: 'text.disabled' }}>
                {priority}
              </Box>
            )}
          </Typography>
          <Box sx={{ mt: 1 }}>
            <ReasonList reasons={role.reasons} />
          </Box>
        </Box>
      </Stack>
    </Paper>
  );
}
