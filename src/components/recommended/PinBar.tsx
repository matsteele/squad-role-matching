'use client';
import { useId, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import PushPinIcon from '@mui/icons-material/PushPin';
import type { Pin, PinGroup, PinOption } from '@/app/_data/types';

const GROUPS: { key: PinGroup; label: string }[] = [
  { key: 'location', label: 'Location' },
  { key: 'setup', label: 'Work setup' },
  { key: 'function', label: 'Kind of work' },
];

export interface PinBarProps {
  /** From GET /api/pins/options: values per group, the recruiter's stated ones first. */
  options: Record<PinGroup, PinOption[]>;
  /** Values pinned now. */
  pinned: Pin[];
  onPin: (pin: Pin) => void;
  onUnpin: (pin: Pin) => void;
  /** True while a request is in flight. */
  disabled?: boolean;
}

// Touch devices get 44px targets; a mouse gets the compact size.
const coarse = '@media (pointer: coarse)';

function GroupMenu({ group, label, options, pinned, onPin, onUnpin, disabled }: {
  group: PinGroup; label: string; options: PinOption[]; pinned: Pin[]; onPin: PinBarProps['onPin']; onUnpin: PinBarProps['onUnpin']; disabled?: boolean;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const id = useId();
  const mine = pinned.filter((p) => p.group === group);
  const isPinned = (v: string) => mine.some((p) => p.value === v);
  return (
    <>
      <Button
        variant="outlined"
        size="small"
        color={mine.length ? 'primary' : 'inherit'}
        disabled={disabled || options.length === 0}
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        aria-controls={anchor ? id : undefined}
        endIcon={<KeyboardArrowDownIcon />}
        sx={{ minHeight: 32, borderColor: mine.length ? 'primary.main' : '#8A93A3', color: mine.length ? 'primary.dark' : 'text.primary', [coarse]: { minHeight: 44 } }}
      >
        {label}
      </Button>
      <Menu
        id={id}
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        slotProps={{ paper: { sx: { width: 'min(320px, calc(100vw - 32px))', maxHeight: '60vh' } }, list: { 'aria-label': label } }}
      >
        {options.map((o) => {
          const on = isPinned(o.value);
          return (
            <MenuItem
              key={o.value}
              role="menuitemcheckbox"
              aria-checked={on}
              disabled={disabled}
              onClick={() => (on ? onUnpin({ group, value: o.value }) : onPin({ group, value: o.value }))}
              sx={{ gap: 1, [coarse]: { minHeight: 44 } }}
            >
              <CheckIcon sx={{ fontSize: 18, color: 'primary.main', visibility: on ? 'visible' : 'hidden' }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography component="span" variant="body2" sx={{ fontWeight: on ? 600 : 400 }}>{o.value}</Typography>
                {o.stated && <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>You stated</Typography>}
              </Box>
              <Typography component="span" variant="caption" color="text.secondary" aria-label={`${o.count} open ${o.count === 1 ? 'role' : 'roles'}`}>{o.count}</Typography>
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}

/** Pin what matters for this list: location, work setup, kind of work. Presentational; the page owns the requests. */
export default function PinBar({ options, pinned, onPin, onUnpin, disabled }: PinBarProps) {
  return (
    <Box role="group" aria-label="Pin what matters" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
      <Typography variant="subtitle2" component="span" sx={{ mr: 0.5 }}>Pin what matters</Typography>
      {pinned.map((p) => (
        <Box
          key={`${p.group}:${p.value}`}
          sx={{ display: 'inline-flex', alignItems: 'center', height: 32, pl: 1.25, pr: 0.25, gap: 0.5, borderRadius: 999, bgcolor: 'primary.main', color: '#fff', maxWidth: '100%' }}
        >
          <PushPinIcon sx={{ fontSize: 14 }} aria-hidden />
          <Typography variant="body2" component="span" sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.value}</Typography>
          <IconButton
            size="small"
            disabled={disabled}
            onClick={() => onUnpin(p)}
            aria-label={`Remove pin: ${p.value}`}
            sx={{ color: '#fff', width: 28, height: 28, '&:hover': { bgcolor: 'primary.dark' }, '&.Mui-disabled': { color: 'rgba(255,255,255,0.6)' }, [coarse]: { width: 44, height: 44, my: -0.75 } }}
          >
            <CloseIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Box>
      ))}
      {GROUPS.map((g) => (
        <GroupMenu key={g.key} group={g.key} label={g.label} options={options[g.key] ?? []} pinned={pinned} onPin={onPin} onUnpin={onUnpin} disabled={disabled} />
      ))}
    </Box>
  );
}
