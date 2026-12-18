import CheckIcon from '@mui/icons-material/Check';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { NUM } from './format';

const chipSx = { height: 24, fontSize: '0.875rem' } as const;
// Same look as the "agrees" chips on the recommendation cards.
const agreeSx = { bgcolor: '#F1ECFE', color: '#5025D0', fontWeight: 600 };

export interface PickRowProps {
  rank: number;
  title: string;
  company: string;
  /** Appended to the secondary text, e.g. "ranked 40 of 150". */
  note?: string;
  /** Highlight as a hit and show the "Picked later" chip. */
  hit?: boolean;
  /** undefined: not a pick. */
  pick?: { strong: boolean };
}

export default function PickRow({ rank, title, company, note, hit, pick }: PickRowProps) {
  const secondary = [company, note].filter(Boolean).join(' \u00b7 ');
  return (
    <Paper
      variant="outlined"
      sx={{
        minHeight: 40,
        px: 1.5,
        py: 0.75,
        mb: '6px',
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        ...(hit ? { borderLeft: '3px solid #6B3BF5' } : {}),
      }}
    >
      <Typography sx={{ width: 40, flexShrink: 0, fontWeight: 600, fontSize: '0.875rem', ...NUM }}>#{rank}</Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: '0.875rem', fontWeight: 600, overflowWrap: 'anywhere' }}>{title}</Typography>
        {secondary && (
          <Typography color="text.secondary" sx={{ fontSize: '0.875rem', overflowWrap: 'anywhere' }}>{secondary}</Typography>
        )}
      </Box>
      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: 0, maxWidth: { xs: 110, sm: 'none' } }}>
        {hit && <Chip size="small" icon={<CheckIcon />} label="Picked later" sx={{ ...chipSx, ...agreeSx }} />}
        {pick &&
          (pick.strong ? (
            <Chip size="small" label="Strong pick" sx={{ ...chipSx, ...agreeSx }} />
          ) : (
            <Chip size="small" label="Weak pick" sx={{ ...chipSx, bgcolor: 'transparent', border: '1px solid #DFE3E9' }} />
          ))}
      </Box>
    </Paper>
  );
}
