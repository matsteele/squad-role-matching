'use client';
// Bookmarked roles (the card's star), newest first, with the re-rank button. One copy at a time: a column beside the cards, or the drop-down under 1200px.
import { useLayoutEffect, useRef } from 'react';
import Box from '@mui/material/Box';
import type { RankedRole } from '@/app/_data/types';
import Star from './StarIcon';

const INK = '#161A22';
const INK2 = '#4E5665';
const LINE = '#E3E6EC';
const PRI = '#6B3BF5';
const EDGE = '#8A93A3';

const icon = {
  all: 'unset', boxSizing: 'border-box', width: 40, height: 40, display: 'grid', placeItems: 'center', borderRadius: '8px', cursor: 'pointer', flex: 'none',
  '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: -2 },
} as const;
const link = {
  all: 'unset', boxSizing: 'border-box', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere', maxWidth: '100%',
  fontSize: 14, lineHeight: '20px', fontWeight: 600, color: INK, cursor: 'pointer',
  '&:hover': { textDecoration: 'underline' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 1, borderRadius: '4px' },
} as const;

export interface StarredPanelProps {
  /** Bookmarked roles that are on the list, newest first. */
  roles: RankedRole[];
  onRemove: (role: RankedRole) => void;
  /** Show this role's card. */
  onGoTo: (roleId: string) => void;
  onRerank: () => void;
  /** A bookmark was added or removed since the last ranking. */
  canRerank: boolean;
  /** What the last re-rank from the button changed. */
  notice: string | null;
  /** Set in the drop-down: shows a "Close" button. */
  onClose?: () => void;
}

export default function StarredPanel({ roles, onRemove, onGoTo, onRerank, canRerank, notice, onClose }: StarredPanelProps) {
  const root = useRef<HTMLDivElement | null>(null);
  /** After a removal here: the entry focus goes to (null = the heading). */
  const after = useRef<string | null | undefined>(undefined);
  const key = roles.map((r) => r.roleId).join(',');

  useLayoutEffect(() => {
    const next = after.current;
    if (next === undefined || !root.current) return;
    after.current = undefined;
    ((next ? root.current.querySelector<HTMLElement>(`[data-role="${next}"] [data-act="remove"]`) : null) ?? root.current.querySelector<HTMLElement>('#starred-h'))?.focus();
  }, [key]);

  const n = roles.length;
  return (
    <Box ref={root} sx={{ minWidth: 0 }}>
      <Box component="section" aria-labelledby="starred-h">
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Box component="h2" id="starred-h" tabIndex={-1} sx={{ outline: 0, fontSize: 16, lineHeight: '24px', fontWeight: 600, m: 0 }}>Bookmarks</Box>
          <Box component="span" aria-label={`${n} ${n === 1 ? 'role' : 'roles'}`} sx={{ fontSize: 14, color: INK2 }}>{n}</Box>
        </Box>
        {n > 0 ? (
          <Box component="ul" aria-labelledby="starred-h" sx={{ listStyle: 'none', m: 0, mt: 0.5, p: 0, borderTop: `1px solid ${LINE}` }}>
            {roles.map((r, i) => (
              <Box component="li" key={r.roleId} data-role={r.roleId} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', alignItems: 'center', columnGap: 0.5, borderBottom: `1px solid ${LINE}`, pt: '8px', pb: '2px' }}>
                <Box sx={{ gridColumn: '1 / -1', minWidth: 0 }}>
                  <Box component="button" type="button" onClick={() => onGoTo(r.roleId)} aria-label={`${r.title}, show its card`} sx={link}>{r.title}</Box>
                </Box>
                <Box sx={{ minWidth: 0, fontSize: 12, lineHeight: '16px', color: INK2, overflowWrap: 'anywhere' }}>{r.company} · {r.location ?? 'Location not listed'}</Box>
                <Box
                  component="button" type="button" data-act="remove" aria-label={`Remove bookmark: ${r.title}`} title="Remove bookmark" sx={icon}
                  onClick={() => { after.current = (roles[i + 1] ?? roles[i - 1])?.roleId ?? null; onRemove(r); }}
                ><Star on /></Box>
              </Box>
            ))}
          </Box>
        ) : <Box component="p" sx={{ m: 0, mt: 0.5, fontSize: 13, color: INK2 }}>Roles you bookmark are kept here.</Box>}
        <Box
          component="button" type="button" disabled={!canRerank} onClick={onRerank}
          sx={{
            font: 'inherit', fontWeight: 600, lineHeight: '18px', width: '100%', minHeight: 40, px: 1.5, py: 1, mt: 1.5, borderRadius: '999px', border: `1px solid ${EDGE}`, bgcolor: '#fff', color: INK, cursor: 'pointer',
            '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 }, '&:disabled': { opacity: 0.5, cursor: 'default', bgcolor: '#fff' },
          }}
        >Re-rank using these roles as indicative</Box>
        <Box component="p" sx={{ m: 0, mt: 1, fontSize: 13, color: INK2 }}>Treats them as examples of roles you would pick. The model itself is not retrained.</Box>
        <Box role="status" sx={{ fontSize: 13, color: INK, mt: notice ? 1 : 0 }}>{notice}</Box>
      </Box>
      {onClose && <Box component="button" type="button" onClick={onClose} sx={{ font: 'inherit', fontWeight: 600, height: 40, px: 2, mt: 1.5, borderRadius: '999px', border: `1px solid ${EDGE}`, bgcolor: '#fff', color: INK, cursor: 'pointer', '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } }}>Close</Box>}
    </Box>
  );
}
