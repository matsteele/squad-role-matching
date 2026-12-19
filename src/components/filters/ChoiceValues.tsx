'use client';
import { useEffect, useId, useState } from 'react';
import Box from '@mui/material/Box';
import Popover from '@mui/material/Popover';
import type { ChoiceOptionsResponse } from '@/app/_data/types';
import { CHOICE_LABEL, DAY_STEPS, type Choice, type ChoiceKey, type Choices } from '@/matching/choices';
import type { ChoiceLayer } from './useChoices';

export const INK2 = '#4E5665';
export const LINE = '#E3E6EC';
export const PRI = '#6B3BF5';
export const PRI_D = '#5025D0';
export const PRI_L = '#F1ECFE';
export const coarse = '@media (pointer: coarse)';
const QUICK_PAY = [100, 150, 200, 250];
const LONG_LIST = 12;

export interface ChoiceCtx {
  choices: Choices;
  /** Null until loaded. */
  options: ChoiceOptionsResponse | null;
  setChoice: (layer: ChoiceLayer, key: ChoiceKey, choice: Choice | null) => void;
  clearKeys: (layer: ChoiceLayer, keys: ChoiceKey[]) => void;
}

/** What a role leaves unlisted, in words, for the line on hidden roles. */
const UNLISTED: Record<ChoiceKey, string> = { location: 'a location', setup: 'a work setup', function: 'a kind of work', skills: 'any skills', pay: 'a pay range', equity: 'any pay text', newer: 'a date' };
export const LAYER_NOTE: Record<ChoiceLayer, string> = {
  only: 'Other roles are hidden. Scores and place numbers stay the same.',
  prefer: 'Matching roles get more weight. Nothing is hidden.',
};

const rowSx = { display: 'flex', alignItems: 'center', gap: 1, minHeight: 36, [coarse]: { minHeight: 44 }, px: 1, borderRadius: '8px', cursor: 'pointer', fontSize: 14, '&:hover': { bgcolor: '#F6F4FC' }, '&:has(input:focus-visible)': { outline: `2px solid ${PRI}`, outlineOffset: -2 } } as const;
const inputSx = { m: 0, flex: 'none', width: 18, height: 18, accentColor: PRI_D, cursor: 'pointer' } as const;
const fieldSx = { font: 'inherit', fontSize: 14, [coarse]: { fontSize: 16, minHeight: 44 }, boxSizing: 'border-box', minHeight: 32, px: 1.25, border: '1px solid #8A93A3', borderRadius: '8px', '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 1 } } as const;
const count = (n: number) => `${n} open ${n === 1 ? 'role' : 'roles'}`;

interface BodyProps { k: ChoiceKey; layer: ChoiceLayer; ctx: ChoiceCtx }

function ListBody({ k, layer, ctx }: BodyProps) {
  const key = k as 'location' | 'setup' | 'function' | 'skills';
  const choice = ctx.choices[layer]?.[k];
  const [q, setQ] = useState('');
  const opts = ctx.options?.groups[key] ?? [];
  const values = choice?.values ?? [];
  // Values chosen but absent from the options still show, checked.
  const rows: { value: string; count: number | null; stated: boolean }[] = [
    ...opts.map((o) => ({ value: o.value, count: o.count, stated: o.stated })),
    ...values.filter((v) => !opts.some((o) => o.value === v)).map((v) => ({ value: v, count: null, stated: false })),
  ];
  const needle = q.trim().toLowerCase();
  const list = needle ? rows.filter((r) => r.value.toLowerCase().includes(needle)) : rows;
  const toggle = (v: string) => {
    const next = values.includes(v) ? values.filter((x) => x !== v) : [...values, v];
    ctx.setChoice(layer, k, next.length === 0 ? null : { ...(choice ?? {}), values: next });
  };
  return (
    <Box sx={{ px: 0.5, pb: 1 }}>
      {rows.length > LONG_LIST && (
        <Box sx={{ px: 1, pb: 0.75 }}>
          <Box
            component="input" type="search" value={q} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQ(e.target.value)}
            aria-label={`Narrow the ${CHOICE_LABEL[k].toLowerCase()} list`} placeholder={`Find in ${CHOICE_LABEL[k].toLowerCase()}`} autoComplete="off" spellCheck={false}
            sx={{ ...fieldSx, width: '100%' }}
          />
        </Box>
      )}
      {!ctx.options && <Box sx={{ px: 1, fontSize: 14, color: INK2 }}>Loading</Box>}
      {ctx.options && rows.length === 0 && <Box sx={{ px: 1, fontSize: 14, color: INK2 }}>No choices yet</Box>}
      {ctx.options && rows.length > 0 && list.length === 0 && <Box sx={{ px: 1, fontSize: 14, color: INK2 }}>Nothing matches that.</Box>}
      {list.map((r) => {
        const checked = values.includes(r.value);
        return (
          <Box key={r.value} component="label" sx={rowSx}>
            <Box component="input" type="checkbox" checked={checked} onChange={() => toggle(r.value)} sx={inputSx} />
            <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
              <Box component="span" sx={{ fontWeight: checked ? 600 : 400 }}>{r.value}</Box>
              {r.stated && <Box component="span" sx={{ ml: 1, fontSize: 12, color: INK2 }}>{k === 'skills' ? 'On your past roles' : 'You stated'}</Box>}
            </Box>
            {r.count !== null && <Box component="span" sx={{ fontSize: 12, color: INK2 }} aria-label={count(r.count)}>{r.count}</Box>}
          </Box>
        );
      })}
    </Box>
  );
}

function PayBody({ layer, ctx }: BodyProps) {
  const name = useId();
  const choice = ctx.choices[layer]?.pay;
  const min = choice?.min;
  const fromMin = min && !QUICK_PAY.includes(min / 1000) ? String(min / 1000) : '';
  const [text, setText] = useState(fromMin);
  useEffect(() => { setText(fromMin); }, [fromMin]);
  const setMin = (m: number) => ctx.setChoice(layer, 'pay', { ...(choice ?? {}), min: m });
  const commit = () => {
    const n = Number(text);
    if (!text.trim() || !Number.isFinite(n) || n <= 0) { setText(fromMin); return; }
    const m = Math.round(n * 1000);
    if (m !== min) setMin(m);
  };
  return (
    <Box sx={{ px: 0.5, pb: 1 }}>
      <Box role="radiogroup" aria-label="Minimum a year">
        {QUICK_PAY.map((q) => (
          <Box key={q} component="label" sx={rowSx}>
            <Box component="input" type="radio" name={name} checked={min === q * 1000} onChange={() => setMin(q * 1000)} sx={inputSx} />
            <Box component="span" sx={{ fontWeight: min === q * 1000 ? 600 : 400 }}>${q}k or more</Box>
          </Box>
        ))}
      </Box>
      <Box sx={{ px: 1, pt: 0.75 }}>
        <Box component="label" sx={{ display: 'block', fontSize: 14 }}>
          Minimum a year, USD
          <Box sx={{ fontSize: 12, color: INK2 }}>In thousands. Press Enter to apply.</Box>
          <Box
            component="input" type="number" inputMode="decimal" min={0} step="any" value={text} placeholder="e.g. 175"
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setText(e.target.value)} onBlur={commit}
            onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
            sx={{ ...fieldSx, display: 'block', mt: 0.5, width: 140 }}
          />
        </Box>
        <Box sx={{ mt: 0.75, fontSize: 13, color: INK2 }}>Uses the top of the listed range.</Box>
      </Box>
    </Box>
  );
}

function EquityBody({ layer, ctx }: BodyProps) {
  const on = !!ctx.choices[layer]?.equity;
  const n = ctx.options?.equity;
  return (
    <Box sx={{ px: 0.5, pb: 1 }}>
      <Box component="label" sx={rowSx}>
        <Box component="input" type="checkbox" checked={on} onChange={() => ctx.setChoice(layer, 'equity', on ? null : {})} sx={inputSx} />
        <Box component="span" sx={{ flex: 1, fontWeight: on ? 600 : 400 }}>Offers equity or tokens</Box>
        {n !== undefined && <Box component="span" sx={{ fontSize: 12, color: INK2 }} aria-label={count(n)}>{n}</Box>}
      </Box>
      <Box sx={{ px: 1, fontSize: 13, color: INK2 }}>Read from the pay text.</Box>
    </Box>
  );
}

function NewerBody({ layer, ctx }: BodyProps) {
  const name = useId();
  const choice = ctx.choices[layer]?.newer;
  return (
    <Box role="radiogroup" aria-label="Added within" sx={{ px: 0.5, pb: 1 }}>
      {DAY_STEPS.map((d) => {
        const on = choice?.days === d;
        const n = ctx.options?.newer[d];
        return (
          <Box key={d} component="label" sx={rowSx}>
            <Box component="input" type="radio" name={name} checked={on} onChange={() => ctx.setChoice(layer, 'newer', { ...(choice ?? {}), days: d })} sx={inputSx} />
            <Box component="span" sx={{ flex: 1, fontWeight: on ? 600 : 400 }}>Last {d} days</Box>
            {n !== undefined && <Box component="span" sx={{ fontSize: 12, color: INK2 }} aria-label={count(n)}>{n}</Box>}
          </Box>
        );
      })}
    </Box>
  );
}

/** The values of one consideration: the same list serves both layers. */
export function ChoiceValues(p: BodyProps) {
  if (p.k === 'pay') return <PayBody {...p} />;
  if (p.k === 'equity') return <EquityBody {...p} />;
  if (p.k === 'newer') return <NewerBody {...p} />;
  return <ListBody {...p} />;
}

/**
 * A popover holding the values of one or more considerations, with the one line at the top that says what the layer does.
 * Plain focusable controls in DOM order: Tab, Space, Enter, and arrows in the radio groups. Closes on Escape and outside click; focus returns to the button.
 */
export function ValuesPopover({ anchorEl, open, onClose, keys, layer, ctx, label }: {
  anchorEl: HTMLElement | null; open: boolean; onClose: () => void; keys: ChoiceKey[]; layer: ChoiceLayer; ctx: ChoiceCtx; label: string;
}) {
  const id = useId();
  const multi = keys.length > 1;
  const used = keys.filter((k) => ctx.choices[layer]?.[k]);
  return (
    <Popover
      open={open} anchorEl={anchorEl} onClose={onClose} transitionDuration={0}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }} transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{ paper: { id, role: 'dialog', 'aria-label': label, sx: { mt: 0.5, width: 'min(340px, calc(100vw - 32px))', maxHeight: '60vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', borderRadius: '12px' } } }}
    >
      <Box sx={{ flex: 'none', px: 1.5, py: 1, fontSize: 13, color: INK2, borderBottom: `1px solid ${LINE}` }}>{LAYER_NOTE[layer]}</Box>
      <Box sx={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', pt: 0.5 }}>
        {keys.map((k, i) => {
          const missing = layer === 'only' ? ctx.options?.missing[k] ?? 0 : 0;
          return (
            <Box key={k} sx={i > 0 ? { borderTop: `1px solid ${LINE}`, mt: 0.5, pt: 0.5 } : undefined}>
              {multi && <Box sx={{ px: 1.5, pt: 0.5, fontSize: 15, fontWeight: 600 }}>{CHOICE_LABEL[k]}</Box>}
              {missing > 0 && (
                <Box sx={{ px: 1.5, py: 0.5, fontSize: 13, color: INK2 }}>
                  {missing} {missing === 1 ? 'role that does not list' : 'roles that do not list'} {UNLISTED[k]} {missing === 1 ? 'is' : 'are'} hidden too.
                </Box>
              )}
              <ChoiceValues k={k} layer={layer} ctx={ctx} />
            </Box>
          );
        })}
      </Box>
      {used.length > 0 && (
        <Box sx={{ flex: 'none', borderTop: `1px solid ${LINE}`, px: 1, py: 0.5 }}>
          <Box
            component="button" type="button" onClick={() => ctx.clearKeys(layer, keys)}
            sx={{ font: 'inherit', fontSize: 14, fontWeight: 600, color: PRI_D, bgcolor: 'transparent', border: 0, minHeight: 36, [coarse]: { minHeight: 44 }, px: 1, cursor: 'pointer', textDecoration: 'underline', '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } }}
          >
            Clear
          </Box>
        </Box>
      )}
    </Popover>
  );
}
