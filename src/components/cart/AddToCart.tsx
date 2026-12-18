'use client';
// "Add to cart" on a role card; "In cart" while it is in. Reads the cart from context, so the card needs no props for it.
import Box from '@mui/material/Box';
import AddShoppingCartOutlinedIcon from '@mui/icons-material/AddShoppingCartOutlined';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import type { RankedRole } from '@/app/_data/types';
import { useCartContext } from './useCart';

const PRI = '#6B3BF5';
const PRI_D = '#5025D0';
const EDGE = '#8A93A3';

export default function AddToCart({ role }: { role: RankedRole }) {
  const cart = useCartContext();
  if (!cart) return null;
  const on = cart.has(role.roleId);
  const label = on ? 'In cart' : 'Add to cart';
  return (
    <Box
      component="button" type="button" aria-pressed={on} aria-label={label} title={on ? 'In your cart. Press to remove' : 'Add to cart'}
      disabled={cart.busy(role.roleId)}
      onClick={() => (on ? cart.remove(role.roleId) : cart.add(role))}
      sx={{
        font: 'inherit', fontSize: 13, fontWeight: 600, height: 32, minWidth: { xs: 40, sm: 0 }, px: { xs: 0, sm: 1.25 }, borderRadius: '999px', border: `1px solid ${on ? PRI : EDGE}`,
        bgcolor: on ? PRI : '#fff', color: on ? '#fff' : '#161A22', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, flex: 'none', whiteSpace: 'nowrap',
        '@media (max-width:599px)': { height: 40 },
        '&:hover': { bgcolor: on ? PRI_D : '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 }, '&:disabled': { opacity: 0.6, cursor: 'default' },
      }}
    >
      {on ? <ShoppingCartIcon sx={{ fontSize: 18 }} /> : <AddShoppingCartOutlinedIcon sx={{ fontSize: 18 }} />}
      <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{label}</Box>
    </Box>
  );
}
