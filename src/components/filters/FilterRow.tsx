'use client';
import { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import useMediaQuery from '@mui/material/useMediaQuery';
import FilterAltIcon from '@mui/icons-material/FilterAlt';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { CHOICE_KEYS } from '@/matching/choices';
import ChoiceMenu from './ChoiceMenu';
import { INK2, PRI, PRI_D, ValuesPopover, coarse, type ChoiceCtx } from './ChoiceValues';

const MENUS = ['location', 'setup', 'function', 'pay', 'skills', 'more'] as const;

/** The filters: one dropdown each, then "Clear filters". Below 600px they collapse into one "Filters" button with all of them as sections. */
export default function FilterRow({ ctx, clear, ready }: {
  ctx: ChoiceCtx;
  clear: () => void;
  /** False until the stored choices are known. The buttons keep their space but stay hidden, so they cannot move under the pointer. */
  ready: boolean;
}) {
  const narrow = useMediaQuery('(max-width:599.95px)', { noSsr: true });
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement | null>(null);
  const n = CHOICE_KEYS.filter((k) => ctx.choices.only?.[k]).length;
  return (
    <Box role="group" aria-label="Filters" sx={{ display: 'contents', visibility: ready ? 'visible' : 'hidden' }}>
      {narrow ? (
        <>
          <Box
            component="button" type="button" ref={btn} onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open}
            sx={{
              font: 'inherit', fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 0.5, minHeight: 36, [coarse]: { minHeight: 44 }, pl: n ? 1.25 : 1.75, pr: 1, borderRadius: '999px',
              border: `1px solid ${n ? PRI_D : '#8A93A3'}`, bgcolor: n ? PRI_D : '#fff', color: n ? '#fff' : '#161A22', fontWeight: n ? 600 : 500, cursor: 'pointer', '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 },
            }}
          >
            {n > 0 && <FilterAltIcon sx={{ fontSize: 18 }} aria-hidden />}
            Filters{n ? ` (${n})` : ''}
            <KeyboardArrowDownIcon sx={{ fontSize: 18 }} aria-hidden />
          </Box>
          <ValuesPopover anchorEl={btn.current} open={open} onClose={() => setOpen(false)} keys={CHOICE_KEYS} layer="only" ctx={ctx} label="Filters" />
        </>
      ) : (
        MENUS.map((m) => <ChoiceMenu key={m} id={m} ctx={ctx} />)
      )}
      {n > 0 && (
        <Box
          component="button" type="button" onClick={clear}
          sx={{ font: 'inherit', fontSize: 13, color: INK2, bgcolor: 'transparent', border: 0, minHeight: 36, [coarse]: { minHeight: 44 }, px: 0.5, cursor: 'pointer', textDecoration: 'underline', '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } }}
        >
          Clear filters
        </Box>
      )}
    </Box>
  );
}
