'use client';
// The cart as a plain list: the roles chosen to work on now, in the recruiter's order. No layout of its own.
import { useLayoutEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import { useCartContext } from './useCart';

const INK2 = '#4E5665';
const LINE = '#E3E6EC';
const PRI = '#6B3BF5';
const EDGE = '#8A93A3';

const small = {
  font: 'inherit', fontSize: 13, height: 32, px: 1.25, borderRadius: '999px', border: `1px solid ${EDGE}`, bgcolor: '#fff', color: '#161A22', cursor: 'pointer',
  '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 }, '&:disabled': { opacity: 0.45, cursor: 'default' },
  '@media (pointer: coarse)': { height: 44, minWidth: 44 },
} as const;

type Act = 'up' | 'down' | 'remove';

export default function CartList() {
  const cart = useCartContext();
  const root = useRef<HTMLDivElement | null>(null);
  const after = useRef<{ roleId: string; act: Act; next?: string | null } | null>(null);
  const [said, setSaid] = useState('');
  const items = cart?.items ?? [];
  const key = items.map((r) => r.roleId).join(',');

  // Focus stays on the moved role. A button that went disabled at an end hands focus to the other move button; after a removal it goes to the next role.
  useLayoutEffect(() => {
    const a = after.current;
    if (!a || !root.current) return;
    after.current = null;
    const q = (id: string, act: Act) => root.current!.querySelector<HTMLButtonElement>(`[data-role="${id}"][data-act="${act}"]`);
    let el: HTMLButtonElement | null = null;
    if (a.act === 'remove') el = (a.next ? q(a.next, 'remove') : null) ?? root.current.querySelector<HTMLButtonElement>('[data-act="remove"]');
    else {
      const order: Act[] = a.act === 'up' ? ['up', 'down', 'remove'] : ['down', 'up', 'remove'];
      el = order.map((x) => q(a.roleId, x)).find((b) => b && !b.disabled) ?? null;
    }
    (el ?? root.current.querySelector<HTMLElement>('h2'))?.focus();
  }, [key]);

  if (!cart) return null;
  const n = items.length;

  const move = (roleId: string, title: string, step: -1 | 1) => {
    after.current = { roleId, act: step < 0 ? 'up' : 'down' };
    const place = cart.move(roleId, step);
    if (place === null) after.current = null;
    else setSaid(`Moved ${title} to place ${place} of ${n}.`);
  };
  const remove = async (roleId: string, title: string, i: number) => {
    after.current = { roleId, act: 'remove', next: (items[i + 1] ?? items[i - 1])?.roleId ?? null };
    setSaid(`Removed ${title}. ${n - 1} ${n - 1 === 1 ? 'role' : 'roles'} left.`);
    await cart.remove(roleId);
  };

  return (
    <Box ref={root} component="section" aria-labelledby="cart-h" sx={{ minWidth: 0, position: 'relative' }}>
      <Box component="h2" id="cart-h" tabIndex={-1} sx={{ outline: 0, fontSize: 16, fontWeight: 600, m: 0 }}>Roles to work on</Box>
      <Box component="p" sx={{ m: 0, fontSize: 13, color: INK2 }}>Working on these would start in Squad.</Box>
      <Box role="status" aria-live="polite" sx={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{said}</Box>
      {n === 0 ? (
        <Box component="p" sx={{ m: 0, mt: 1, fontSize: 14 }}>Roles you plan to work will build up here.</Box>
      ) : (
        <Box component="ol" aria-label="Roles to work on" sx={{ listStyle: 'none', m: 0, mt: 1, p: 0, borderTop: `1px solid ${LINE}` }}>
          {items.map((r, i) => (
            <Box component="li" key={r.roleId} sx={{ borderBottom: `1px solid ${LINE}`, py: 1, minWidth: 0 }}>
              <Box sx={{ display: 'flex', gap: 1, minWidth: 0 }}>
                <Box component="span" aria-hidden sx={{ fontSize: 12, fontWeight: 600, color: INK2, pt: '3px', flex: 'none' }}>{i + 1}</Box>
                <Box sx={{ minWidth: 0 }}>
                  <Box
                    component="button" type="button" onClick={() => cart.goTo(r.roleId)} aria-label={`${r.title}, show its card`}
                    sx={{ font: 'inherit', fontWeight: 600, textAlign: 'left', p: 0, border: 0, bgcolor: 'transparent', color: 'inherit', cursor: 'pointer', textDecoration: 'underline', overflowWrap: 'anywhere', '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } }}
                  >{r.title}</Box>
                  <Box sx={{ fontSize: 13, color: INK2, overflowWrap: 'anywhere' }}>{r.company}</Box>
                  <Box sx={{ fontSize: 13, color: INK2, overflowWrap: 'anywhere' }}>{r.location ?? 'Location not listed'}</Box>
                </Box>
              </Box>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px', mt: 0.75, ml: 2.5 }}>
                <Box component="button" type="button" data-role={r.roleId} data-act="up" disabled={i === 0} aria-label={`Move up: ${r.title}`} onClick={() => move(r.roleId, r.title, -1)} sx={small}>Move up</Box>
                <Box component="button" type="button" data-role={r.roleId} data-act="down" disabled={i === n - 1} aria-label={`Move down: ${r.title}`} onClick={() => move(r.roleId, r.title, 1)} sx={small}>Move down</Box>
                <Box component="button" type="button" data-role={r.roleId} data-act="remove" disabled={cart.busy(r.roleId)} aria-label={`Remove from cart: ${r.title}`} onClick={() => remove(r.roleId, r.title, i)} sx={small}>Remove</Box>
              </Box>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
