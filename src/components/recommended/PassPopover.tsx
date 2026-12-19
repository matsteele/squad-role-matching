'use client';
import { useId, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import type { SxProps, Theme } from '@mui/material/styles';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import type { FeedbackInput } from './useFeedback';

type Reason = NonNullable<FeedbackInput['reason']>;

const INK2 = '#4E5665';
const LINE = '#E3E6EC';
const GAP = 4;

/** Where the popup's right corner goes, and whether it opens upward. */
type Place = { top: number; left: number; up: boolean };

/**
 * Below the button and the role's title, or above both when there is no room below, so the title stays readable.
 * `rows` is the number of reasons.
 */
function placeFor(button: HTMLElement, rows: number): Place {
  const b = button.getBoundingClientRect();
  const t = button.closest('article')?.querySelector('h3')?.getBoundingClientRect() ?? b;
  const rowHeight = window.matchMedia('(pointer: coarse)').matches ? 44 : window.innerWidth < 600 ? 40 : 36;
  const height = rows * rowHeight + 46; // heading, padding and border
  const below = Math.max(b.bottom, t.bottom) + GAP;
  const above = Math.min(b.top, t.top) - GAP;
  const up = below + height > window.innerHeight - 16 && above - height >= 16;
  return { top: up ? above : below, left: b.right, up };
}

/**
 * The button is gone once the card shows the pass, so hand focus to Undo. The card may redraw a few frames later:
 * wait until its popup button has left and Undo can take focus.
 */
function focusUndo(roleId: string, frames = 30) {
  const card = document.getElementById(`role-${roleId}`);
  const undo = card && !card.querySelector('[aria-haspopup]') ? card.querySelector('button') : null;
  if (undo && !undo.disabled) undo.focus({ preventScroll: true });
  else if (frames > 0) requestAnimationFrame(() => focusUndo(roleId, frames - 1));
}

/** "Not for me" and the short "Why not?" menu it opens. A pass is saved only when a reason is picked. */
export default function PassPopover({ roleId, title, reasons, busy, buttonSx, onPick }: {
  roleId: string;
  title: string;
  reasons: { key: Reason; label: string }[];
  busy: boolean;
  buttonSx: SxProps<Theme>;
  /** Saves the pass; resolves true once it is stored. */
  onPick: (reason: Reason) => Promise<boolean>;
}) {
  const [place, setPlace] = useState<Place | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const id = useId();
  const open = place !== null;
  const close = () => setPlace(null);

  const pick = async (reason: Reason) => {
    if (busy || !(await onPick(reason))) return;
    close();
    focusUndo(roleId);
  };

  return (
    <>
      <Box
        component="button" type="button" ref={button} sx={buttonSx}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={`Not for me: ${title}`} title="Not for me"
        onClick={() => setPlace(open || !button.current ? null : placeFor(button.current, reasons.length))}
      >
        <BlockOutlinedIcon aria-hidden sx={{ fontSize: 18 }} />
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Not for me</Box>
      </Box>
      <Menu
        id={id} open={open} onClose={close} variant="menu"
        anchorReference="anchorPosition" anchorPosition={place ?? undefined}
        transformOrigin={{ vertical: place?.up ? 'bottom' : 'top', horizontal: 'right' }}
        slotProps={{
          paper: { sx: { minWidth: 168, border: `1px solid ${LINE}`, borderRadius: '12px', boxShadow: '0 8px 24px rgba(22,26,34,0.16)' } },
          list: {
            'aria-labelledby': `${id}-why`,
            sx: { py: 0.5 },
            subheader: <Box component="li" role="presentation" id={`${id}-why`} sx={{ listStyle: 'none', px: 2, pt: 0.5, pb: 0.25, fontSize: 13, lineHeight: '20px', fontWeight: 600, color: INK2 }}>Why not?</Box>,
          },
        }}
      >
        {reasons.map((r) => (
          <MenuItem
            key={r.key} aria-disabled={busy} onClick={() => void pick(r.key)}
            sx={{ fontSize: 14, minHeight: 36, '@media (max-width:599px)': { minHeight: 40 }, '@media (pointer: coarse)': { minHeight: 44 } }}
          >
            {r.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
