'use client';
import { useId, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import CheckIcon from '@mui/icons-material/Check';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import type { Pin, PinGroup, PinOption } from '@/app/_data/types';

const GROUPS: { key: PinGroup; label: string }[] = [
  { key: 'location', label: 'Location' },
  { key: 'setup', label: 'Work setup' },
  { key: 'function', label: 'Kind of work' },
];

const INK2 = '#4E5665';
const PRI = '#6B3BF5';
const PRI_D = '#5025D0';
const PRI_L = '#F1ECFE';
const coarse = '@media (pointer: coarse)';

export interface PinBarProps {
  /** From GET /api/pins/options: values per group, the recruiter's stated ones first. Empty until loaded. */
  options: Partial<Record<PinGroup, PinOption[]>>;
  /** Values pinned now. */
  pinned: Pin[];
  onPin: (pin: Pin) => void;
  onUnpin: (pin: Pin) => void;
  /** False until the stored pins are known. The buttons keep their space but stay hidden, so they cannot move under the pointer. */
  ready: boolean;
}

/** "Location", "Location: New York", "Location: New York +2". */
const labelOf = (label: string, values: string[]) => (values.length ? `${label}: ${values[0]}${values.length > 1 ? ` +${values.length - 1}` : ''}` : label);

// Nothing here is ever disabled: a list that is open stays open through a late load or a re-rank.
function GroupMenu({ group, label, options, pinned, onPin, onUnpin }: {
  group: PinGroup; label: string; options: PinOption[]; pinned: Pin[]; onPin: PinBarProps['onPin']; onUnpin: PinBarProps['onUnpin'];
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement | null>(null);
  const id = useId();
  const mine = pinned.filter((p) => p.group === group);
  const isPinned = (v: string) => mine.some((p) => p.value === v);
  const on = mine.length > 0;
  return (
    <>
      <Box
        component="button" type="button" ref={btn}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={on ? `${label}: ${mine.map((p) => p.value).join(', ')}` : label}
        sx={{
          font: 'inherit', fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 0.5, maxWidth: { xs: '100%', sm: 260 }, minHeight: 36, [coarse]: { minHeight: 44 }, pl: 1.75, pr: 1, borderRadius: '999px',
          border: `1px solid ${on ? PRI : '#8A93A3'}`, bgcolor: on ? PRI_L : '#fff', color: on ? PRI_D : '#161A22', fontWeight: on ? 600 : 500, cursor: 'pointer',
          '&:hover': { bgcolor: on ? PRI_L : '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 },
        }}
      >
        <Box component="span" aria-hidden sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{labelOf(label, mine.map((p) => p.value))}</Box>
        <KeyboardArrowDownIcon sx={{ fontSize: 18, flex: 'none' }} aria-hidden />
      </Box>
      <Menu
        id={id} anchorEl={btn.current} open={open} onClose={() => setOpen(false)}
        slotProps={{ paper: { sx: { width: 'min(320px, calc(100vw - 32px))', maxHeight: '60vh' } }, list: { 'aria-label': label } }}
      >
        {options.length === 0 && <MenuItem disabled sx={{ fontSize: 14 }}>No choices yet</MenuItem>}
        {options.map((o) => {
          const checked = isPinned(o.value);
          return (
            <MenuItem
              key={o.value}
              role="menuitemcheckbox"
              aria-checked={checked}
              onClick={() => (checked ? onUnpin({ group, value: o.value }) : onPin({ group, value: o.value }))}
              sx={{ gap: 1, [coarse]: { minHeight: 44 } }}
            >
              <CheckIcon sx={{ fontSize: 18, color: 'primary.main', visibility: checked ? 'visible' : 'hidden' }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography component="span" variant="body2" sx={{ fontWeight: checked ? 600 : 400 }}>{o.value}</Typography>
                {o.stated && <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>You stated</Typography>}
              </Box>
              <Typography component="span" variant="caption" color="text.secondary" aria-label={`${o.count} open ${o.count === 1 ? 'role' : 'roles'}`}>{o.count}</Typography>
            </MenuItem>
          );
        })}
        {on && (
          <MenuItem onClick={() => mine.forEach((p) => onUnpin(p))} sx={{ fontSize: 14, fontWeight: 600, color: PRI_D, borderTop: '1px solid #E3E6EC', [coarse]: { minHeight: 44 } }}>Clear</MenuItem>
        )}
      </Menu>
    </>
  );
}

/** The three pin lists and "Clear all". Items of the controls row; the page owns the requests. */
export default function PinBar({ options, pinned, onPin, onUnpin, ready }: PinBarProps) {
  return (
    <Box role="group" aria-label="Pin what matters" sx={{ display: 'contents', visibility: ready ? 'visible' : 'hidden' }}>
      {GROUPS.map((g) => (
        <GroupMenu key={g.key} group={g.key} label={g.label} options={options[g.key] ?? []} pinned={pinned} onPin={onPin} onUnpin={onUnpin} />
      ))}
      {pinned.length > 0 && (
        <Box
          component="button" type="button" onClick={() => pinned.forEach((p) => onUnpin(p))}
          sx={{ font: 'inherit', fontSize: 14, color: INK2, bgcolor: 'transparent', border: 0, minHeight: 36, [coarse]: { minHeight: 44 }, px: 1, cursor: 'pointer', textDecoration: 'underline', '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } }}
        >
          Clear all
        </Box>
      )}
    </Box>
  );
}
