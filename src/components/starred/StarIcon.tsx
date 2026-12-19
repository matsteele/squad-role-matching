'use client';
// The star: an outline, or filled gold with a darker edge so the filled state still reads on white.
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import StarOutlineRoundedIcon from '@mui/icons-material/StarOutlineRounded';

export const GOLD = '#F5B301';
export const GOLD_EDGE = '#9A6700';

export default function Star({ on, size = 22 }: { on: boolean; size?: number }) {
  return on
    ? <StarRoundedIcon aria-hidden sx={{ fontSize: size, color: GOLD, stroke: GOLD_EDGE, strokeWidth: 1.2 }} />
    : <StarOutlineRoundedIcon aria-hidden sx={{ fontSize: size }} />;
}
