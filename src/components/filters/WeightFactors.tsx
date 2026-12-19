'use client';
import { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Popover from '@mui/material/Popover';
import { CHOICE_KEYS, CHOICE_LABEL, choiceText, type ChoiceKey } from '@/matching/choices';
import { INK2, LINE, PRI, PRI_D, ValuesPopover, coarse, type ChoiceCtx } from './ChoiceValues';

const btnBase = { font: 'inherit', fontSize: 14, minHeight: 36, [coarse]: { minHeight: 44 }, cursor: 'pointer', '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } } as const;

/**
 * Weight factors (layer prefer), under the sort control on the Recommended sort: matching roles get more weight, nothing is hidden.
 * With none set: one quiet button. Otherwise the label, one light button per factor, "+ Add" and "Clear".
 */
export default function WeightFactors({ ctx, clear, ready }: { ctx: ChoiceCtx; clear: () => void; ready: boolean }) {
  const set = ctx.choices.prefer;
  const used = CHOICE_KEYS.filter((k) => set?.[k]);
  const addBtn = useRef<HTMLButtonElement | null>(null);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState<{ key: ChoiceKey; anchor: HTMLElement | null } | null>(null);
  // Unticking a factor's last value removes its button while the popover is open: the popover and the focus then go to the Add button.
  const anchorOf = () => (editing?.anchor?.isConnected && (editing.anchor === addBtn.current || set?.[editing.key]) ? editing.anchor : addBtn.current);
  const closeEditing = () => {
    const gone = anchorOf() !== editing?.anchor;
    setEditing(null);
    if (gone) requestAnimationFrame(() => addBtn.current?.focus());
  };
  return (
    <Box role="group" aria-label="Weight factors" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, mt: 1.5, mb: 0.5, visibility: ready ? 'visible' : 'hidden', minHeight: 36 }}>
      {used.length > 0 && <Box component="span" sx={{ fontSize: 14, color: INK2 }}>Weight factors:</Box>}
      {used.map((k) => (
        <Box
          key={k} component="button" type="button" aria-haspopup="dialog" aria-label={choiceText(k, set![k]!, 'prefer', true)}
          onClick={(e: React.MouseEvent<HTMLButtonElement>) => setEditing({ key: k, anchor: e.currentTarget })}
          sx={{ ...btnBase, maxWidth: { xs: '100%', sm: 280 }, px: 1.5, borderRadius: '999px', border: '1px solid #8A93A3', bgcolor: '#fff', color: '#161A22', fontWeight: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', '&:hover': { bgcolor: '#F6F4FC' } }}
        >
          <span aria-hidden>+ {choiceText(k, set![k]!, 'prefer')}</span>
        </Box>
      ))}
      <Box
        component="button" type="button" ref={addBtn} onClick={() => setMenu(true)} aria-haspopup="dialog" aria-expanded={menu}
        sx={{ ...btnBase, px: 1.5, borderRadius: '999px', border: `1px solid ${used.length ? '#8A93A3' : 'transparent'}`, bgcolor: used.length ? '#fff' : 'transparent', color: used.length ? '#161A22' : PRI_D, fontWeight: used.length ? 400 : 500, '&:hover': { bgcolor: '#F6F4FC' } }}
      >
        {used.length ? '+ Add' : '+ Add a weight factor'}
      </Box>
      {used.length > 0 && (
        <Box component="button" type="button" onClick={clear} sx={{ ...btnBase, color: INK2, bgcolor: 'transparent', border: 0, px: 1, textDecoration: 'underline' }}>Clear</Box>
      )}
      <Popover
        open={menu} anchorEl={addBtn.current} onClose={() => setMenu(false)} transitionDuration={0}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }} transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: { role: 'dialog', 'aria-label': 'Add a weight factor', sx: { mt: 0.5, width: 'min(260px, calc(100vw - 32px))', borderRadius: '12px', py: 0.5 } } }}
      >
        {CHOICE_KEYS.map((k) => (
          <Box
            key={k} component="button" type="button" onClick={() => { setMenu(false); setEditing({ key: k, anchor: addBtn.current }); }}
            sx={{ ...btnBase, display: 'block', width: '100%', textAlign: 'left', px: 2, border: 0, bgcolor: 'transparent', color: '#161A22', fontWeight: set?.[k] ? 600 : 400, '&:hover': { bgcolor: '#F6F4FC' }, '&:not(:last-child)': { borderBottom: `1px solid ${LINE}` } }}
          >
            {CHOICE_LABEL[k]}
          </Box>
        ))}
      </Popover>
      {editing && (
        <ValuesPopover anchorEl={anchorOf()} open onClose={closeEditing} keys={[editing.key]} layer="prefer" ctx={ctx} label={CHOICE_LABEL[editing.key]} />
      )}
    </Box>
  );
}
