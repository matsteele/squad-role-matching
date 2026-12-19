'use client';
import { useId, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import CheckIcon from '@mui/icons-material/Check';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { EXAMPLE_SIZE_NOTE, SORT_KEYS, SORT_LABEL, recommendedLabel, type SortKey } from './sort';

const INK2 = '#4E5665';
const PRI = '#6B3BF5';
const coarse = '@media (pointer: coarse)';

/** "Sort by:" with the current order in a pill, and how many roles are listed. */
export default function SortControl({ value, onChange, count, popular }: {
  value: SortKey; onChange: (k: SortKey) => void; count: number; popular: boolean;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement | null>(null);
  const id = useId();
  const noteId = `${id}-size-note`;
  const sized = value === 'company_size';
  const label = (k: SortKey) => (k === 'recommended' ? recommendedLabel(popular) : SORT_LABEL[k]);
  return (
    <>
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, rowGap: 0.5, mb: sized ? 0.5 : 1.5 }}>
      <Box component="span" sx={{ fontSize: 14, color: INK2 }}>Sort by:</Box>
      <Box
        component="button" type="button" ref={btn}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={`Sort by: ${label(value)}`} aria-describedby={sized ? noteId : undefined}
        sx={{
          font: 'inherit', fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 0.5, maxWidth: '100%', minHeight: 36, [coarse]: { minHeight: 44 }, pl: 1.75, pr: 1, borderRadius: '999px',
          border: '1px solid #8A93A3', bgcolor: '#fff', color: '#161A22', fontWeight: 500, cursor: 'pointer',
          '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 },
        }}
      >
        <Box component="span" aria-hidden sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{label(value)}</Box>
        <KeyboardArrowDownIcon sx={{ fontSize: 18, flex: 'none' }} aria-hidden />
      </Box>
      <Box component="span" sx={{ fontSize: 14, color: INK2 }}>{count} open {count === 1 ? 'role' : 'roles'}</Box>
      <Menu
        id={id} anchorEl={btn.current} open={open} onClose={() => setOpen(false)}
        slotProps={{ paper: { sx: { width: 'min(320px, calc(100vw - 32px))', maxHeight: '60vh' } }, list: { 'aria-label': 'Sort by' } }}
      >
        {SORT_KEYS.map((k) => {
          const checked = k === value;
          return (
            <MenuItem
              key={k}
              role="menuitemradio"
              selected={checked} // the menu opens on the current sort
              aria-checked={checked}
              onClick={() => { onChange(k); setOpen(false); }}
              sx={{ gap: 1, fontSize: 14, fontWeight: checked ? 600 : 400, [coarse]: { minHeight: 44 } }}
            >
              <CheckIcon sx={{ fontSize: 18, color: 'primary.main', visibility: checked ? 'visible' : 'hidden' }} />
              {label(k)}
            </MenuItem>
          );
        })}
      </Menu>
    </Box>
    {sized && <Box id={noteId} sx={{ fontSize: 13, fontWeight: 600, color: '#161A22', mb: 1.5 }}>{EXAMPLE_SIZE_NOTE}</Box>}
    </>
  );
}
