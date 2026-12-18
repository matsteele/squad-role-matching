// The cart: roles a recruiter chose to work on now. Pure TypeScript, so the app and the static demo show the same order.
// Stored as `cart` rows (a role; undo = remove) and `cart_order` rows (the full order; the latest wins).

export interface CartEvent {
  id: number;
  kind: string;
  roleId: string | null;
  roleIds?: string[] | null;
}

/**
 * The roles in the cart, in the recruiter's order, from the live events (undone rows already removed).
 * A role listed in the latest order goes where the order puts it, unless it was added after that order was stored:
 * then it is new to the cart (for instance removed and added again) and goes last. Roles the order does not list go last, oldest first.
 * Roles in the order that are no longer in the cart are ignored.
 */
export function cartOrder(events: CartEvent[]): string[] {
  const added = new Map<string, number>();
  let order: { id: number; roleIds: string[] } | null = null;
  for (const e of events) {
    if (e.kind === 'cart' && e.roleId) {
      const had = added.get(e.roleId);
      if (had === undefined || e.id < had) added.set(e.roleId, e.id);
    } else if (e.kind === 'cart_order' && e.roleIds && (!order || e.id > order.id)) order = { id: e.id, roleIds: e.roleIds };
  }
  const out: string[] = [];
  const used = new Set<string>();
  for (const id of order?.roleIds ?? []) {
    const at = added.get(id);
    if (at !== undefined && at < order!.id && !used.has(id)) { out.push(id); used.add(id); }
  }
  const rest = [...added].filter(([id]) => !used.has(id)).sort((a, b) => a[1] - b[1]);
  for (const [id] of rest) out.push(id);
  return out;
}

/** The ids with one role moved a step (-1 up, +1 down). Unchanged at either end or for an unknown id. */
export function moveRole(ids: string[], roleId: string, step: -1 | 1): string[] {
  const i = ids.indexOf(roleId);
  const j = i + step;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const next = ids.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Keep a local order across a change to the cart: drop roles no longer in it, put new ones last. */
export function mergeOrder(local: string[], inCart: string[]): string[] {
  const have = new Set(inCart);
  const kept = local.filter((id) => have.has(id));
  const known = new Set(kept);
  return [...kept, ...inCart.filter((id) => !known.has(id))];
}
