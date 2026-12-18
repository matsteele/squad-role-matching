'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { RankedRole } from '@/app/_data/types';
import { cartOrder, mergeOrder, moveRole } from '@/matching/cart';
import type { useFeedback } from '../recommended/useFeedback';

export interface CartApi {
  /** Roles in the cart, in the recruiter's order, with their card data. */
  items: RankedRole[];
  has: (roleId: string) => boolean;
  /** True while a change to this role is being saved. */
  busy: (roleId: string) => boolean;
  add: (role: RankedRole) => Promise<void>;
  remove: (roleId: string) => Promise<void>;
  /** Move one step up (-1) or down (+1). Returns the new place (1-based), or null when nothing moved. */
  move: (roleId: string, step: -1 | 1) => number | null;
  /** Show this role's card. */
  goTo: (roleId: string) => void;
}

export const CartContext = createContext<CartApi | null>(null);
export const useCartContext = () => useContext(CartContext);

/**
 * The cart for one recruiter, kept in the feedback events: `cart` rows and `cart_order` rows. Stored only; ranking never reads them.
 * The order shown follows the recruiter's last move at once; the saves go one after another so the last one stored is the last made.
 */
export function useCart({
  recruiterId, roles, fb, goTo,
}: {
  recruiterId: string | null;
  roles: RankedRole[];
  fb: Pick<ReturnType<typeof useFeedback>, 'events' | 'send' | 'undo'>;
  goTo: (roleId: string) => void;
}): CartApi {
  const [local, setLocal] = useState<string[] | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const fbRef = useRef(fb);
  fbRef.current = fb;
  const flight = useRef<Set<string>>(new Set());

  useEffect(() => { setLocal(null); }, [recruiterId]);

  const stored = useMemo(() => cartOrder(fb.events), [fb.events]);
  const ids = useMemo(() => (local ? mergeOrder(local, stored) : stored), [local, stored]);
  const byId = useMemo(() => new Map(roles.map((r) => [r.roleId, r])), [roles]);
  const items = useMemo(() => ids.map((id) => byId.get(id)).filter((r): r is RankedRole => !!r), [ids, byId]);
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const inCart = useMemo(() => new Set(ids), [ids]);

  const mark = (roleId: string, on: boolean) => {
    if (on) flight.current.add(roleId); else flight.current.delete(roleId);
    setPending(new Set(flight.current));
  };

  const add = useCallback(async (role: RankedRole) => {
    if (flight.current.has(role.roleId) || idsRef.current.includes(role.roleId)) return;
    mark(role.roleId, true);
    try { await fbRef.current.send({ kind: 'cart', roleId: role.roleId, position: role.rank }); } finally { mark(role.roleId, false); }
  }, []);

  const remove = useCallback(async (roleId: string) => {
    if (flight.current.has(roleId)) return;
    mark(roleId, true);
    try {
      const rows = fbRef.current.events.filter((e) => e.kind === 'cart' && e.roleId === roleId);
      for (const e of rows) await fbRef.current.undo(e.id);
      setLocal((l) => (l ? l.filter((x) => x !== roleId) : l));
    } finally { mark(roleId, false); }
  }, []);

  const move = useCallback((roleId: string, step: -1 | 1) => {
    const cur = idsRef.current;
    const next = moveRole(cur, roleId, step);
    if (next === cur) return null;
    idsRef.current = next;
    setLocal(next);
    queue.current = queue.current.then(async () => {
      const ev = await fbRef.current.send({ kind: 'cart_order', roleIds: next });
      if (!ev) setLocal(null);
    });
    return next.indexOf(roleId) + 1;
  }, []);

  return useMemo(() => ({ items, has: (id) => inCart.has(id), busy: (id) => pending.has(id), add, remove, move, goTo }), [items, inCart, pending, add, remove, move, goTo]);
}
