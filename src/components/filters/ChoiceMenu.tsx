'use client';
import { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import FilterAltIcon from '@mui/icons-material/FilterAlt';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { choiceText, type ChoiceKey } from '@/matching/choices';
import { PRI, PRI_D, ValuesPopover, coarse, type ChoiceCtx } from './ChoiceValues';

export type MenuId = 'location' | 'setup' | 'function' | 'pay' | 'skills' | 'more';
export const MENU_LABEL: Record<MenuId, string> = { location: 'Location', setup: 'Work setup', function: 'Kind of work', pay: 'Pay', skills: 'Skills', more: 'More' };
export const MENU_KEYS: Record<MenuId, ChoiceKey[]> = { location: ['location'], setup: ['setup'], function: ['function'], pay: ['pay'], skills: ['skills'], more: ['equity', 'newer'] };

/** One filter dropdown (layer only). Closed and in use: the filter look, solid with an icon. */
export default function ChoiceMenu({ id, ctx }: { id: MenuId; ctx: ChoiceCtx }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement | null>(null);
  const label = MENU_LABEL[id];
  const keys = MENU_KEYS[id];
  const set = ctx.choices.only;
  const used = keys.filter((k) => set?.[k]);
  const on = used.length > 0;
  const text = used.length === 0 ? label : used.length === 1 ? choiceText(used[0], set![used[0]]!, 'only') : `${label}: ${used.length} in use`;
  const aria = on ? used.map((k) => choiceText(k, set![k]!, 'only', true)).join('; ') : label;
  return (
    <>
      <Box
        component="button" type="button" ref={btn} onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog" aria-expanded={open} aria-label={aria}
        sx={{
          font: 'inherit', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 0.5, maxWidth: { xs: '100%', sm: 260 }, minHeight: 36, [coarse]: { minHeight: 44 }, pl: on ? 1 : 1.25, pr: 0.75, borderRadius: '999px',
          border: `1px solid ${on ? PRI_D : '#8A93A3'}`, bgcolor: on ? PRI_D : '#fff', color: on ? '#fff' : '#161A22', fontWeight: on ? 600 : 500, cursor: 'pointer',
          '&:hover': { bgcolor: on ? '#3F1DA6' : '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 },
        }}
      >
        {on && <FilterAltIcon sx={{ fontSize: 18, flex: 'none' }} aria-hidden />}
        <Box component="span" aria-hidden sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{text}</Box>
        <KeyboardArrowDownIcon sx={{ fontSize: 18, flex: 'none' }} aria-hidden />
      </Box>
      <ValuesPopover anchorEl={btn.current} open={open} onClose={() => setOpen(false)} keys={keys} layer="only" ctx={ctx} label={label} />
    </>
  );
}
