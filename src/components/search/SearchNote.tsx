'use client';
import Box from '@mui/material/Box';
import type { SearchRole } from './match';

const name = (r: SearchRole) => `${r.title} at ${r.company}`;

/** One line under the controls while a search narrows the list. */
export default function SearchNote({ query, shown, total, worked, onClear }: {
  query: string; shown: number; total: number; worked: SearchRole[]; onClear: () => void;
}) {
  const q = query.trim();
  const head = shown === 0
    ? `No role on your list matches \u201c${q}\u201d.`
    : `${shown} of ${total} ${shown === 1 ? 'role matches' : 'roles match'} your search.`;
  let tail = '';
  if (worked.length === 1) {
    tail = `You already work ${name(worked[0])}, so it is not on this list.`;
  } else if (worked.length > 1) {
    const named = worked.slice(0, 3).map(name).join(', ');
    const rest = worked.length > 3 ? ` and ${worked.length - 3} more` : '';
    tail = `You already work ${worked.length}${shown === 0 ? '' : ' more'} that match, so they are not on this list: ${named}${rest}.`;
  }
  return (
    <Box role="status" sx={{ fontSize: 14, color: '#4E5665' }}>
      {head}{tail ? ` ${tail}` : ''}
      {shown === 0 && (
        <>
          {' '}
          <Box component="button" type="button" onClick={onClear} sx={{ font: 'inherit', color: '#5025D0', bgcolor: 'transparent', border: 0, p: 0, cursor: 'pointer', textDecoration: 'underline', '&:focus-visible': { outline: '2px solid #6B3BF5', outlineOffset: 2 } }}>Clear search</Box>
        </>
      )}
    </Box>
  );
}
