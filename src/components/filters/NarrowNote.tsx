'use client';
import Box from '@mui/material/Box';
import type { SearchRole } from '@/components/search/match';

const name = (r: SearchRole) => `${r.title} at ${r.company}`;
const link = { font: 'inherit', color: '#5025D0', bgcolor: 'transparent', border: 0, p: 0, cursor: 'pointer', textDecoration: 'underline', '&:focus-visible': { outline: '2px solid #6B3BF5', outlineOffset: 2 } } as const;

/**
 * The one line under the controls while a search, filters or both narrow the list. Same wording as the search note for a search alone,
 * and the same sentence about roles the recruiter already works.
 */
export default function NarrowNote({ query, filters, shown, total, worked, opened, onClearSearch, onClearFilters }: {
  query: string; filters: boolean;
  /** Roles that match, without any opened one. */
  shown: number; total: number; worked: SearchRole[];
  /** Roles opened although the filters hide them: they are listed anyway. */
  opened: number;
  onClearSearch: () => void; onClearFilters: () => void;
}) {
  const q = query.trim();
  const what = q && filters ? 'your search and filters' : q ? 'your search' : 'your filters';
  const head = shown === 0
    ? (q && !filters ? `No role on your list matches \u201c${q}\u201d.` : `No role matches ${q ? 'your search and filters' : 'all your filters'}.`)
    : `${shown} of ${total} ${shown === 1 ? 'role matches' : 'roles match'} ${what}.`;
  let tail = '';
  if (q && worked.length === 1) {
    tail = `You already work ${name(worked[0])}, so it is not on this list.`;
  } else if (q && worked.length > 1) {
    const named = worked.slice(0, 3).map(name).join(', ');
    const rest = worked.length > 3 ? ` and ${worked.length - 3} more` : '';
    tail = `You already work ${worked.length}${shown === 0 ? '' : ' more'} that match, so they are not on this list: ${named}${rest}.`;
  }
  return (
    <Box role="status" sx={{ fontSize: 14, color: '#4E5665' }}>
      {head}{tail ? ` ${tail}` : ''}{opened === 1 ? ' Also showing the role you opened.' : opened > 1 ? ` Also showing the ${opened} roles you opened.` : ''}
      {shown === 0 && q && <>{' '}<Box component="button" type="button" onClick={onClearSearch} sx={link}>Clear search</Box></>}
      {shown === 0 && filters && <>{' '}<Box component="button" type="button" onClick={onClearFilters} sx={link}>Clear filters</Box></>}
    </Box>
  );
}
