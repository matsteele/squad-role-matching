'use client';
// "Add to cart" on a role card; "In cart" while it is in. Reads the cart from context, so the card needs no props for it.
import Box from '@mui/material/Box';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import type { RankedRole } from '@/app/_data/types';
import { useCartContext } from './useCart';
import { announce, arriving, land } from './fly';

const PRI = '#6B3BF5';
const PRI_D = '#5025D0';

export default function AddToCart({ role }: { role: RankedRole }) {
  const cart = useCartContext();
  if (!cart) return null;
  const on = cart.has(role.roleId);
  const label = on ? 'In cart' : 'Add to cart';
  const press = async (from: DOMRect) => {
    if (on) {
      await cart.remove(role.roleId);
      announce(`Removed from cart: ${role.title}`);
      return;
    }
    const key = `cart:${role.roleId}`;
    arriving.add(key);
    await cart.add(role);
    announce(`Added to cart: ${role.title}`);
    await land(key, from, role.title, true);
  };
  return (
    <Box
      component="button" type="button" aria-pressed={on} aria-label={label} title={on ? 'In your cart. Press to remove' : 'Add to cart'}
      disabled={cart.busy(role.roleId)}
      onClick={(e: React.MouseEvent<HTMLElement>) => void press(e.currentTarget.getBoundingClientRect())}
      sx={{
        font: 'inherit', fontSize: 13, fontWeight: 600, height: 32, px: 1.25, borderRadius: '999px', border: `1px solid ${PRI}`,
        bgcolor: on ? PRI : '#fff', color: on ? '#fff' : PRI_D, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, flex: 'none', whiteSpace: 'nowrap',
        '@media (max-width:599px)': { height: 40, px: 1.75 },
        '&:hover': { bgcolor: on ? PRI_D : '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 }, '&:disabled': { opacity: 0.6, cursor: 'default' },
      }}
    >
      {on ? <CheckIcon aria-hidden sx={{ fontSize: 18 }} /> : <AddIcon aria-hidden sx={{ fontSize: 18 }} />}
      {label}
    </Box>
  );
}
