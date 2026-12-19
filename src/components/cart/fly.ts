// The small movement when a role is added to the cart or bookmarked, and the one-line announcements for the page's live region.
const PILL = '#F1ECFE';

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const frames = (n: number) => new Promise<void>((res) => { const step = (k: number) => (k <= 0 ? res() : requestAnimationFrame(() => step(k - 1))); step(n); });

export const ANNOUNCE = 'pf-announce';
export const announce = (text: string) => window.dispatchEvent(new CustomEvent<string>(ANNOUNCE, { detail: text }));

/** Entries that are about to land: the lists draw them hidden until the movement ends. Keys are `cart:<id>` / `bookmark:<id>`. */
export const arriving = new Set<string>();

/**
 * Call right after the new entry was saved. The title travels from `from` to the entry (the "Cart (n)" button when the list is not on the page, which then pulses),
 * the entry appears, and its background fades from light purple. With reduced motion nothing moves: the entry just shows.
 */
export async function land(key: string, from: DOMRect | null, title: string, pill: boolean) {
  await frames(2);
  const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  const find = () => document.querySelector<HTMLElement>(`[data-entry="${kind}"][data-role="${id}"]`);
  const entry = find();
  const button = document.querySelector<HTMLElement>('[data-cart-button]');
  // Looked up again: the drop-down may have opened while the title was on its way, with this entry still hidden.
  const done = () => { arriving.delete(key); find()?.removeAttribute('data-arriving'); };
  if (reduced()) return done();
  entry?.scrollIntoView({ block: 'nearest' });
  const to = (entry ?? (pill ? button : null))?.getBoundingClientRect();
  const reveal = () => {
    done();
    if (entry) entry.animate([{ backgroundColor: PILL }, { backgroundColor: 'rgba(241,236,254,0)' }], { duration: 1000 });
    else if (button) button.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 300 });
  };
  if (!pill || !from || !to) return reveal();
  const el = document.createElement('div');
  el.textContent = title;
  Object.assign(el.style, {
    position: 'fixed', left: `${from.left}px`, top: `${from.top}px`, maxWidth: '240px', padding: '4px 10px', borderRadius: '999px', background: PILL, color: '#5025D0',
    fontSize: '13px', fontWeight: '600', lineHeight: '20px', fontFamily: 'inherit', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', pointerEvents: 'none', zIndex: '1400',
  });
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  const move = el.animate(
    [{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${to.left - from.left}px,${to.top - from.top}px)`, opacity: 0.7 }],
    { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' },
  );
  const end = () => { el.remove(); reveal(); };
  move.onfinish = end;
  move.oncancel = end;
}
