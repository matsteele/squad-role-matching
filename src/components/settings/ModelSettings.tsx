'use client';
// Matching Model Settings: one button at the right end of the controls row. The panel holds the weight factors, how much each signal counts, and how the model performs.
// A popover from 600px, a full-screen sheet below.
import { useCallback, useId, useMemo, useRef } from 'react';
import Box from '@mui/material/Box';
import Dialog from '@mui/material/Dialog';
import Popover from '@mui/material/Popover';
import useMediaQuery from '@mui/material/useMediaQuery';
import TuneIcon from '@mui/icons-material/Tune';
import type { RankResponse } from '@/app/_data/types';
import { CHOICE_KEYS, choiceText, type Choices } from '@/matching/choices';
import type { PerformanceState } from '@/components/performance/PerformanceTab';
import { STEPS, WEIGHT_GROUPS, weighable, type SignalWeights, type WeightGroup, type WeightStep } from '@/matching/signalWeights';
import HowItPerforms from './HowItPerforms';

const INK2 = '#4E5665';
const LINE = '#E3E6EC';
const PRI = '#6B3BF5';
const PRI_D = '#5025D0';
const PRI_L = '#F1ECFE';
const coarse = '@media (pointer: coarse)';

export const SIGNALS: Record<WeightGroup, { label: string; text: string }> = {
  semantic: { label: 'Similar work', text: 'Roles close to ones you have worked.' },
  skills: { label: 'Skills', text: 'Skills a role shares with your work.' },
  track_record: { label: 'Your record', text: 'What your own history says about similar roles.' },
  preferences: { label: 'Preferences', text: 'What you said you want.' },
  company: { label: 'Company', text: 'On Normal, companies you know count slightly against a role.' },
  popularity: { label: 'Popularity', text: 'How many recruiters picked a role up.' },
};
const STEP_LABEL: Record<WeightStep, string> = { off: 'Off', less: 'Less', normal: 'Normal', more: 'More', favor: 'Favor', reverse: 'Reverse' };
const stepOf = (w: SignalWeights, g: WeightGroup): WeightStep => w[g] ?? 'normal';

export interface ModelSettingsProps {
  weights: SignalWeights;
  onStep: (group: WeightGroup, step: WeightStep) => void;
  onReset: () => void;
  /** The line saying what the last change did. */
  notice: string | null;
  disabled?: boolean;
  /** The current ranking, for what each signal can still do and the "About the model" numbers. */
  ranking: RankResponse | null;
  /** Weight factors and filters; the panel lists the weight factors. */
  choices: Choices;
  perf: PerformanceState;
  onRetryPerf: () => void;
  open: boolean;
  /** Which part the panel is at when it opens or a jump link is used. */
  part: 'settings' | 'performance';
  onOpenChange: (open: boolean, part: 'settings' | 'performance') => void;
}

const NO_HISTORY = 'You have no history yet, so popularity is all there is to order by. The other signals start to count once you have worked a role.';
const PERF_ID = 'panel-performance';
const link = { font: 'inherit', fontSize: 14, fontWeight: 600, color: PRI_D, bgcolor: 'transparent', border: 0, minHeight: 36, [coarse]: { minHeight: 44 }, px: 0.5, cursor: 'pointer', textDecoration: 'underline', '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } } as const;

function Segmented({ group, value, onChange, disabled, locked, describedBy }: { group: WeightGroup; value: WeightStep; onChange: (s: WeightStep) => void; disabled?: boolean; /** Steps that cannot be picked now. */ locked?: (s: WeightStep) => boolean; describedBy?: string }) {
  const name = useId();
  const steps = STEPS[group];
  return (
    <Box role="radiogroup" aria-label={SIGNALS[group].label} aria-describedby={describedBy} sx={{ display: 'flex', border: `1px solid #8A93A3`, borderRadius: '10px', overflow: 'hidden', width: '100%', maxWidth: 300 }}>
      {steps.map((s, i) => {
        const on = s === value;
        const off = !!disabled || !!locked?.(s);
        return (
          <Box
            key={s} component="label"
            sx={{
              flex: 1, position: 'relative', display: 'grid', placeItems: 'center', minHeight: 36, [coarse]: { minHeight: 44 }, fontSize: 14, fontWeight: on ? 600 : 400, cursor: off ? 'default' : 'pointer',
              bgcolor: on ? PRI_L : '#fff', color: on ? PRI_D : '#161A22', borderLeft: i ? `1px solid ${LINE}` : 0, boxShadow: on ? `inset 0 0 0 2px ${PRI}` : 'none', opacity: off ? 0.6 : 1,
              '&:hover': { bgcolor: on ? PRI_L : '#F6F4FC' }, '&:has(input:focus-visible)': { outline: `2px solid ${PRI}`, outlineOffset: -2 },
            }}
          >
            <Box component="input" type="radio" name={name} value={s} checked={on} disabled={off} onChange={() => onChange(s)} sx={{ position: 'absolute', inset: 0, opacity: 0, m: 0, cursor: 'inherit' }} />
            {STEP_LABEL[s]}
          </Box>
        );
      })}
    </Box>
  );
}

export default function ModelSettings({ weights, onStep, onReset, notice, disabled, ranking, choices, perf, onRetryPerf, open, part, onOpenChange }: ModelSettingsProps) {
  const popover = useMediaQuery('(min-width:600px)', { noSsr: true });
  const btn = useRef<HTMLButtonElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const partRef = useRef(part);
  partRef.current = part;
  const changed = WEIGHT_GROUPS.filter((g) => stepOf(weights, g) !== 'normal');
  const { idle, popularityLocked, fitIdle } = useMemo(() => weighable(ranking?.results ?? [], ranking?.signalWeights), [ranking]);
  const factors = CHOICE_KEYS.flatMap((k) => (choices.prefer?.[k] ? [choiceText(k, choices.prefer[k]!, 'prefer')] : []));
  const noteId = useId();
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const jump = (to: 'settings' | 'performance') => {
    onOpenChange(true, to);
    const b = body.current;
    const el = b?.querySelector<HTMLElement>(to === 'performance' ? `#${PERF_ID}` : '#panel-settings');
    if (b && el) b.scrollTo({ top: to === 'settings' ? 0 : el.offsetTop, behavior: reduce() ? 'auto' : 'smooth' });
  };
  // The body mounts after the panel opens; a link with ?tab=performance scrolls to the second part once it is there.
  const bodyRef = useCallback((el: HTMLDivElement | null) => {
    body.current = el;
    if (el && partRef.current === 'performance') requestAnimationFrame(() => { const t = el.querySelector<HTMLElement>(`#${PERF_ID}`); if (t) el.scrollTop = t.offsetTop; });
  }, []);

  const row = (g: WeightGroup) => {
    const gIdle = idle.has(g);
    return (
      <Box key={g} role="group" aria-labelledby={`sig-${g}`} sx={{ display: 'grid', gap: 0.75, py: 1.25, borderBottom: `1px solid ${LINE}`, gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) 280px' }, alignItems: 'center', columnGap: 2 }}>
        <Box sx={{ minWidth: 0 }}>
          <Box id={`sig-${g}`} sx={{ fontWeight: 600, fontSize: 15 }}>{SIGNALS[g].label}</Box>
          <Box sx={{ fontSize: 13, color: INK2 }}>{SIGNALS[g].text}</Box>
          {gIdle && !fitIdle && <Box sx={{ fontSize: 13, color: INK2 }}>Every role scores the same here, so this cannot move your list.</Box>}
          {g === 'popularity' && <Box sx={{ fontSize: 13, color: INK2 }}>Off orders your list by fit alone. Reverse puts roles that fewer recruiters are on first.</Box>}
        </Box>
        <Segmented
          group={g} value={stepOf(weights, g)} onChange={(s) => onStep(g, s)} disabled={disabled || gIdle}
          locked={g === 'popularity' && popularityLocked ? (s) => s === 'off' : undefined}
          describedBy={(fitIdle && gIdle) || (g === 'popularity' && popularityLocked) ? noteId : undefined}
        />
      </Box>
    );
  };

  const content = (
    <>
      <Box sx={{ px: 2, pt: 2, pb: 1, borderBottom: `1px solid ${LINE}`, flex: 'none' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Box component="h2" id="settings-h" sx={{ fontSize: 18, fontWeight: 600, m: 0 }}>Matching Model Settings</Box>
          {!popover && (
            <Box component="button" type="button" onClick={() => onOpenChange(false, 'settings')} sx={{ font: 'inherit', fontSize: 15, fontWeight: 600, color: PRI_D, minHeight: 44, minWidth: 44, px: 1.5, mr: -1, bgcolor: 'transparent', border: 0, borderRadius: '999px', cursor: 'pointer', '&:focus-visible': { outline: `2px solid ${PRI}` } }}>Done</Box>
          )}
        </Box>
        <Box component="nav" aria-label="Parts of this panel" sx={{ display: 'flex', gap: 1.5, ml: -0.5 }}>
          <Box component="button" type="button" onClick={() => jump('settings')} sx={link}>Settings</Box>
          <Box component="button" type="button" onClick={() => jump('performance')} sx={link}>How it performs</Box>
        </Box>
      </Box>
      <Box ref={bodyRef} sx={{ p: 2, overflowY: 'auto', overflowX: 'hidden', overscrollBehavior: 'contain', position: 'relative', flex: '1 1 auto', minHeight: 0 }}>
        <Box id="panel-settings" component="section" aria-label="Settings">
          <Box component="p" sx={{ m: 0, fontSize: 14, color: INK2 }}>This changes your list only. It does not retrain the model, and we have not tested whether it picks better roles.</Box>
          <Box role="status" sx={{ m: 0, mt: 1, minHeight: 20, fontSize: 14, fontWeight: 600 }}>{notice}</Box>

          <Box component="h3" sx={{ fontSize: 15, fontWeight: 600, m: 0, mt: 1 }}>Weight factors</Box>
          <Box sx={{ mt: 0.5, fontSize: 14, color: INK2 }}>
            {factors.length ? factors.map((t) => <Box key={t}>{t}</Box>) : 'None set. Add them above the first role.'}
          </Box>

          <Box component="h3" sx={{ fontSize: 15, fontWeight: 600, m: 0, mt: 2.5 }}>How much each signal counts</Box>
          {(fitIdle || popularityLocked) && <Box id={noteId} sx={{ mt: 0.5, fontSize: 14, color: INK2 }}>{NO_HISTORY}</Box>}
          <Box sx={{ borderTop: `1px solid ${LINE}`, mt: 1 }}>{WEIGHT_GROUPS.map(row)}</Box>
          <Box sx={{ mt: 1.5 }}>
            <Box
              component="button" type="button" disabled={changed.length === 0 || disabled} onClick={onReset}
              sx={{ font: 'inherit', fontSize: 14, fontWeight: 600, minHeight: 36, [coarse]: { minHeight: 44 }, px: 2, borderRadius: '999px', border: `1px solid #8A93A3`, bgcolor: '#fff', color: '#161A22', cursor: 'pointer', '&:hover:not(:disabled)': { bgcolor: '#F6F4FC' }, '&:disabled': { color: '#6B7280', borderColor: LINE, cursor: 'default' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } }}
            >
              Back to the model&apos;s own weights
            </Box>
          </Box>
        </Box>
        <Box id={PERF_ID} sx={{ mt: 4, pt: 3, borderTop: `1px solid ${LINE}` }}>
          <HowItPerforms ranking={ranking} perf={perf} onRetry={onRetryPerf} />
        </Box>
      </Box>
    </>
  );

  const close = () => onOpenChange(false, 'settings');
  const paper = { role: 'dialog', 'aria-labelledby': 'settings-h' } as const;
  return (
    <>
      <Box
        component="button" type="button" ref={btn} aria-haspopup="dialog" aria-expanded={open} onClick={() => onOpenChange(true, 'settings')}
        sx={{ font: 'inherit', fontSize: 13, fontWeight: changed.length ? 600 : 500, display: 'inline-flex', alignItems: 'center', gap: 0.75, maxWidth: 'calc(100vw - 32px)', minHeight: 36, [coarse]: { minHeight: 44 }, px: 1.25, borderRadius: '999px', border: `1px solid ${changed.length ? PRI : '#8A93A3'}`, bgcolor: changed.length ? PRI_L : '#fff', color: changed.length ? PRI_D : '#161A22', cursor: 'pointer', '&:hover': { bgcolor: changed.length ? PRI_L : '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } }}
      >
        <TuneIcon sx={{ fontSize: 18, flex: 'none' }} aria-hidden />
        <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Matching Model Settings{changed.length ? ` (${changed.length} changed)` : ''}</Box>
      </Box>
      {popover ? (
        <Popover
          open={open} anchorEl={btn.current} onClose={close} transitionDuration={0}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { ...paper, sx: { mt: 1, width: 560, maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 32px)', borderRadius: '16px', display: 'flex', flexDirection: 'column', overflow: 'hidden' } } }}
        >
          {content}
        </Popover>
      ) : (
        <Dialog fullScreen open={open} onClose={close} transitionDuration={0} slotProps={{ paper }}>
          {content}
        </Dialog>
      )}
    </>
  );
}
