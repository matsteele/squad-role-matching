'use client';
// The cart in the recruiter's order, then the bookmarks with the re-rank button. One copy at a time: a column beside the cards, or the drop-down under 1200px.
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import CloseIcon from '@mui/icons-material/Close';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import type { RankedRole } from '@/app/_data/types';
import { useCartContext } from './useCart';
import { announce, arriving } from './fly';

const INK = '#161A22';
const INK2 = '#4E5665';
const LINE = '#E3E6EC';
const PRI = '#6B3BF5';
const EDGE = '#8A93A3';

const icon = {
  all: 'unset', boxSizing: 'border-box', width: 26, height: 40, display: 'grid', placeItems: 'center', borderRadius: '8px', color: INK2, cursor: 'pointer', flex: 'none',
  '&:hover': { bgcolor: '#F6F4FC', color: INK }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: -2 }, '&[disabled]': { color: '#C3C8D2', cursor: 'default', bgcolor: 'transparent' },
  '@media (pointer: coarse)': { width: 40 },
} as const;
const link = {
  all: 'unset', boxSizing: 'border-box', display: 'block', maxWidth: '100%', fontSize: 14, lineHeight: '20px', fontWeight: 600, color: INK, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
  '&:hover': { textDecoration: 'underline' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 1, borderRadius: '4px' },
} as const;
const sub = (r: RankedRole) => `${r.company} · ${r.location ?? 'Location not listed'}`;

type Act = 'up' | 'down' | 'remove';

export interface CartPanelProps {
  /** Bookmarked roles that are on the list, oldest first. */
  bookmarks: RankedRole[];
  onRemoveBookmark: (role: RankedRole) => void;
  onRerank: () => void;
  /** A bookmark was added or removed since the last ranking. */
  canRerank: boolean;
  /** What the last re-rank from the button changed. */
  notice: string | null;
  /** Set in the drop-down: shows a "Close" button. */
  onClose?: () => void;
  /** Called after a title sends the recruiter to its card (the drop-down closes there). */
  onGoTo?: () => void;
}

export default function CartPanel({ bookmarks, onRemoveBookmark, onRerank, canRerank, notice, onClose, onGoTo }: CartPanelProps) {
  const cart = useCartContext();
  const root = useRef<HTMLDivElement | null>(null);
  const after = useRef<{ roleId: string; act: Act; next?: string | null } | null>(null);
  const afterBm = useRef<string | null | undefined>(undefined);
  const items = cart?.items ?? [];
  const key = items.map((r) => r.roleId).join(',');
  const bmKey = bookmarks.map((r) => r.roleId).join(',');

  // Focus stays on the moved role. A button that went disabled at an end hands focus to the other move button; after a removal it goes to the next entry.
  useLayoutEffect(() => {
    const a = after.current;
    if (!a || !root.current) return;
    after.current = null;
    const q = (id: string, act: Act) => root.current!.querySelector<HTMLButtonElement>(`[data-entry="cart"][data-role="${id}"] [data-act="${act}"]`);
    let el: HTMLElement | null = null;
    if (a.act === 'remove') el = (a.next ? q(a.next, 'remove') : null) ?? root.current.querySelector<HTMLElement>('#cart-h');
    else {
      const order: Act[] = a.act === 'up' ? ['up', 'down', 'remove'] : ['down', 'up', 'remove'];
      el = order.map((x) => q(a.roleId, x)).find((b) => b && !b.disabled) ?? null;
    }
    el?.focus();
  }, [key]);
  useLayoutEffect(() => {
    const next = afterBm.current;
    if (next === undefined || !root.current) return;
    afterBm.current = undefined;
    ((next ? root.current.querySelector<HTMLElement>(`[data-entry="bookmark"][data-role="${next}"] [data-act="remove"]`) : null) ?? root.current.querySelector<HTMLElement>('#bookmarks-h'))?.focus();
  }, [bmKey]);

  if (!cart) return null;
  const n = items.length;
  const go = (roleId: string) => { cart.goTo(roleId); onGoTo?.(); };

  const move = (roleId: string, title: string, step: -1 | 1) => {
    after.current = { roleId, act: step < 0 ? 'up' : 'down' };
    const place = cart.move(roleId, step);
    if (place === null) after.current = null;
    else announce(`Moved ${title} to place ${place} of ${n}.`);
  };
  const remove = async (roleId: string, title: string, i: number) => {
    after.current = { roleId, act: 'remove', next: (items[i + 1] ?? items[i - 1])?.roleId ?? null };
    await cart.remove(roleId);
    announce(`Removed from cart: ${title}`);
  };
  const removeBm = (r: RankedRole, i: number) => {
    afterBm.current = (bookmarks[i + 1] ?? bookmarks[i - 1])?.roleId ?? null;
    onRemoveBookmark(r);
  };

  const head = (id: string, text: string, count: number) => (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <Box component="h2" id={id} tabIndex={-1} sx={{ outline: 0, fontSize: 16, lineHeight: '24px', fontWeight: 600, m: 0 }}>{text}</Box>
      <Box component="span" aria-label={`${count} ${count === 1 ? 'role' : 'roles'}`} sx={{ fontSize: 14, color: INK2 }}>{count}</Box>
    </Box>
  );
  const entry = (kind: 'cart' | 'bookmark', r: RankedRole, place: number | null, controls: ReactNode) => (
    <Box
      component="li" key={r.roleId} data-entry={kind} data-role={r.roleId} data-arriving={arriving.has(`${kind}:${r.roleId}`) ? '' : undefined}
      sx={{ display: 'grid', gridTemplateColumns: place ? '18px minmax(0, 1fr) auto' : 'minmax(0, 1fr) auto', alignItems: 'center', columnGap: 0.5, borderBottom: `1px solid ${LINE}`, py: '2px', '&[data-arriving]': { opacity: 0 } }}
    >
      {place && <Box component="span" aria-hidden sx={{ fontSize: 12, color: INK2 }}>{place}</Box>}
      <Box sx={{ minWidth: 0 }}>
        <Box component="button" type="button" onClick={() => go(r.roleId)} aria-label={`${r.title}, show its card`} sx={link}>{r.title}</Box>
        <Box sx={{ fontSize: 12, lineHeight: '16px', color: INK2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub(r)}</Box>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center' }}>{controls}</Box>
    </Box>
  );
  const list = { listStyle: 'none', m: 0, mt: 0.5, p: 0, borderTop: `1px solid ${LINE}` } as const;
  const empty = { m: 0, mt: 0.5, fontSize: 13, color: INK2 } as const;

  return (
    <Box ref={root} sx={{ minWidth: 0 }}>
      <Box component="section" aria-labelledby="cart-h">
        {head('cart-h', 'Cart', n)}
        {n > 0 && (
          <Box component="ol" aria-labelledby="cart-h" sx={list}>
            {items.map((r, i) => entry('cart', r, i + 1, (
              <>
                <Box component="button" type="button" data-act="up" disabled={i === 0} aria-label={`Move up: ${r.title}`} onClick={() => move(r.roleId, r.title, -1)} sx={icon}><KeyboardArrowUpIcon aria-hidden sx={{ fontSize: 20 }} /></Box>
                <Box component="button" type="button" data-act="down" disabled={i === n - 1} aria-label={`Move down: ${r.title}`} onClick={() => move(r.roleId, r.title, 1)} sx={icon}><KeyboardArrowDownIcon aria-hidden sx={{ fontSize: 20 }} /></Box>
                <Box component="button" type="button" data-act="remove" disabled={cart.busy(r.roleId)} aria-label={`Remove from cart: ${r.title}`} onClick={() => void remove(r.roleId, r.title, i)} sx={icon}><CloseIcon aria-hidden sx={{ fontSize: 18 }} /></Box>
              </>
            )))}
          </Box>
        )}
        <Box component="p" sx={{ ...empty, mt: n ? 1 : 0.5 }}>{n === 0 ? 'Roles you plan to work will build up here.' : 'Working on these would start in Squad.'}</Box>
      </Box>

      <Box component="section" aria-labelledby="bookmarks-h" sx={{ mt: 2.5 }}>
        {head('bookmarks-h', 'Bookmarks', bookmarks.length)}
        {bookmarks.length > 0 ? (
          <Box component="ul" aria-labelledby="bookmarks-h" sx={list}>
            {bookmarks.map((r, i) => entry('bookmark', r, null, (
              <Box component="button" type="button" data-act="remove" aria-label={`Remove bookmark: ${r.title}`} onClick={() => removeBm(r, i)} sx={icon}><CloseIcon aria-hidden sx={{ fontSize: 18 }} /></Box>
            )))}
          </Box>
        ) : <Box component="p" sx={empty}>Roles you bookmark are kept here.</Box>}
        <Box
          component="button" type="button" disabled={!canRerank} onClick={onRerank}
          sx={{
            font: 'inherit', fontWeight: 600, width: '100%', height: 40, mt: 1.5, borderRadius: '999px', border: `1px solid ${EDGE}`, bgcolor: '#fff', color: INK, cursor: 'pointer',
            '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 }, '&:disabled': { opacity: 0.5, cursor: 'default', bgcolor: '#fff' },
          }}
        >Re-rank with my bookmarks</Box>
        <Box component="p" sx={{ ...empty, mt: 1 }}>Uses your bookmarks as part of your history. The model itself is not retrained.</Box>
        <Box role="status" sx={{ fontSize: 13, color: INK, mt: notice ? 1 : 0 }}>{notice}</Box>
      </Box>
      {onClose && <Box component="button" type="button" onClick={onClose} sx={{ font: 'inherit', fontWeight: 600, height: 40, px: 2, mt: 1.5, borderRadius: '999px', border: `1px solid ${EDGE}`, bgcolor: '#fff', color: INK, cursor: 'pointer', '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } }}>Close</Box>}
    </Box>
  );
}
