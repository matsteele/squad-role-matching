'use client';
import { useRef } from 'react';
import Box from '@mui/material/Box';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';

const PRI = '#6B3BF5';
const coarse = '@media (pointer: coarse)';

/** A search pill in the style of the pin buttons. The page owns the text. */
export default function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const input = useRef<HTMLInputElement | null>(null);
  const on = value.length > 0;
  const clear = () => { onChange(''); input.current?.focus(); };
  return (
    <Box
      sx={{
        position: 'relative', display: 'flex', alignItems: 'center', flex: { xs: '1 1 100%', sm: '1 1 240px' }, maxWidth: { sm: 340 }, minWidth: 0,
        height: 36, [coarse]: { height: 44 }, borderRadius: '999px', border: `1px solid ${on ? PRI : '#8A93A3'}`, bgcolor: on ? '#F1ECFE' : '#fff',
        '&:focus-within': { outline: `2px solid ${PRI}`, outlineOffset: 2 },
      }}
    >
      <SearchIcon aria-hidden sx={{ fontSize: 20, ml: 1.25, color: '#4E5665', flex: 'none' }} />
      <Box
        component="input" ref={input} type="text" role="searchbox" value={value}
        placeholder="Search role, company, skill, location or ID" aria-label="Search your roles"
        autoComplete="off" autoCorrect="off" spellCheck={false}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
        onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Escape' && value) { e.preventDefault(); clear(); } }}
        sx={{ font: 'inherit', fontSize: 14, [coarse]: { fontSize: 16 }, flex: 1, minWidth: 0, height: '100%', border: 0, outline: 0, bgcolor: 'transparent', color: '#161A22', pl: 1, pr: on ? 0 : 1.5, '&::placeholder': { color: '#4E5665', opacity: 1 } }}
      />
      {on && (
        <Box
          component="button" type="button" aria-label="Clear search" onClick={clear}
          sx={{ flex: 'none', width: 28, height: 28, [coarse]: { width: 44, height: 44 }, mr: 0.5, p: 0, border: 0, borderRadius: '50%', bgcolor: 'transparent', color: '#4E5665', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', '&:hover': { bgcolor: 'rgba(107,59,245,0.12)' }, '&:focus-visible': { outline: `2px solid ${PRI}` } }}
        >
          <CloseIcon aria-hidden sx={{ fontSize: 18 }} />
        </Box>
      )}
    </Box>
  );
}
