'use client';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import type { RankedRole } from '@/app/_data/types';
import ReasonList from './ReasonList';
import { formatArrangement, formatComp } from './format';

export interface InBoth {
  a: number;
  b: number;
  labelA: string;
  labelB: string;
}

export default function RoleCard({ role, inBoth }: { role: RankedRole; inBoth?: InBoth }) {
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
      <Tooltip key="c" title={role.compText} enterTouchDelay={0}>
        {compNode}
      </Tooltip>
    ) : (
      <span key="c">{compNode}</span>
    ),
  ];
  if (loc) metaParts.push(<span key="l">{loc}</span>);
  if (showArrangement) metaParts.push(<span key="w">{arrangement}</span>);

  const chips = (
    <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", rowGap: 0.75 }}>
      {role.priority === 'Critical' && <Chip size="small" label="Critical" color="error" />}
      {role.priority === 'High' && <Chip size="small" label="High" variant="outlined" />}
      {role.savedByRecruiter && (
        <Chip size="small" icon={<BookmarkIcon />} label="You saved this" color="primary" variant="outlined" />
      )}
      {inBoth && (
        <Tooltip
          title={`#${inBoth.a} in ${inBoth.labelA}, #${inBoth.b} in ${inBoth.labelB}`}
          enterTouchDelay={0}
        >
          <Chip size="small" icon={<CompareArrowsIcon />} label="In both top 10" color="success" variant="outlined" />
        </Tooltip>
      )}
    </Stack>
  );

  return (
    <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 2 }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
        <Typography variant="h6" color="text.secondary" sx={{ minWidth: 28, fontVariantNumeric: 'tabular-nums' }}>
          {role.rank}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            variant="subtitle1"
            component="h3"
           
            title={role.title}
            sx={{ fontWeight: 600, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}
          >
            {role.title}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap title={role.company}>
            {role.company}
          </Typography>
          <Box sx={{ mt: 0.75 }}>{chips}</Box>
          <Typography
            variant="body2"
            sx={{ mt: 0.75, '& > span + span::before': { content: '" · "', whiteSpace: 'pre' } }}
          >
            {metaParts}
          </Typography>
        </Box>
      </Stack>
      {role.reasons.length > 0 && (
        <>
          <Divider sx={{ my: 1 }} />
          <ReasonList reasons={role.reasons} />
        </>
      )}
    </Paper>
  );
}
