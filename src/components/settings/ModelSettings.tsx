'use client';
// Matching Model Settings: pins and how much each signal counts, in a popover from 600px and a sheet below.
// Above the cards only the button and one removable chip per active pin and per changed signal.
import { useId, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import Popover from '@mui/material/Popover';
import useMediaQuery from '@mui/material/useMediaQuery';
import CloseIcon from '@mui/icons-material/Close';
import TuneIcon from '@mui/icons-material/Tune';
import { STEPS, WEIGHT_GROUPS, type SignalWeights, type WeightGroup, type WeightStep } from '@/matching/signalWeights';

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
const STEP_LABEL: Record<WeightStep, string> = { off: 'Off', less: 'Less', normal: 'Normal', more: 'More', favor: 'Favor' };
const stepOf = (w: SignalWeights, g: WeightGroup): WeightStep => w[g] ?? 'normal';

export interface ModelSettingsProps {
  weights: SignalWeights;
  onStep: (group: WeightGroup, step: WeightStep) => void;
  onReset: () => void;
  /** The line saying what the last change did. */
  notice: string | null;
  /** No list yet: nothing to change. */
  disabled?: boolean;
}

function Segmented({ group, value, onChange, disabled }: { group: WeightGroup; value: WeightStep; onChange: (s: WeightStep) => void; disabled?: boolean }) {
  const name = useId();
  const steps = STEPS[group];
  return (
    <Box role="radiogroup" aria-label={SIGNALS[group].label} sx={{ display: 'flex', border: `1px solid #8A93A3`, borderRadius: '10px', overflow: 'hidden', width: '100%', maxWidth: 300 }}>
      {steps.map((s, i) => {
        const on = s === value;
        return (
          <Box
            key={s} component="label"
            sx={{
              flex: 1, position: 'relative', display: 'grid', placeItems: 'center', minHeight: 36, [coarse]: { minHeight: 44 }, fontSize: 14, fontWeight: on ? 600 : 400, cursor: disabled ? 'default' : 'pointer',
              bgcolor: on ? PRI_L : '#fff', color: on ? PRI_D : '#161A22', borderLeft: i ? `1px solid ${LINE}` : 0, boxShadow: on ? `inset 0 0 0 2px ${PRI}` : 'none', opacity: disabled ? 0.6 : 1,
              '&:hover': { bgcolor: on ? PRI_L : '#F6F4FC' }, '&:has(input:focus-visible)': { outline: `2px solid ${PRI}`, outlineOffset: -2 },
            }}
          >
            <Box component="input" type="radio" name={name} value={s} checked={on} disabled={disabled} onChange={() => onChange(s)} sx={{ position: 'absolute', inset: 0, opacity: 0, m: 0, cursor: 'inherit' }} />
            {STEP_LABEL[s]}
          </Box>
        );
      })}
    </Box>
  );
}

export default function ModelSettings({ weights, onStep, onReset, notice, disabled }: ModelSettingsProps) {
  const [open, setOpen] = useState(false);
  const popover = useMediaQuery('(min-width:600px)', { noSsr: true });
  const btn = useRef<HTMLButtonElement | null>(null);
  const changed = WEIGHT_GROUPS.filter((g) => stepOf(weights, g) !== 'normal');
  const row = (g: WeightGroup) => (
    <Box key={g} role="group" aria-labelledby={`sig-${g}`} sx={{ display: 'grid', gap: 0.75, py: 1.25, borderBottom: `1px solid ${LINE}`, gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) 280px' }, alignItems: 'center', columnGap: 2 }}>
      <Box sx={{ minWidth: 0 }}>
        <Box id={`sig-${g}`} sx={{ fontWeight: 600, fontSize: 15 }}>{SIGNALS[g].label}</Box>
        <Box sx={{ fontSize: 13, color: INK2 }}>{SIGNALS[g].text}</Box>
      </Box>
      <Segmented group={g} value={stepOf(weights, g)} onChange={(s) => onStep(g, s)} disabled={disabled} />
    </Box>
  );

  const body = (
    <Box sx={{ p: 2, overflowY: 'auto', overscrollBehavior: 'contain' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
        <Box component="h2" id="settings-h" sx={{ fontSize: 18, fontWeight: 600, m: 0 }}>Matching Model Settings</Box>
        {!popover && (
          <Box component="button" type="button" aria-label="Close settings" onClick={() => setOpen(false)} sx={{ width: 40, height: 40, mr: -1, display: 'grid', placeItems: 'center', bgcolor: 'transparent', border: 0, borderRadius: '50%', cursor: 'pointer', color: INK2, '&:focus-visible': { outline: `2px solid ${PRI}` } }}>
            <CloseIcon sx={{ fontSize: 20 }} />
          </Box>
        )}
      </Box>
      <Box component="p" sx={{ m: 0, fontSize: 14, color: INK2 }}>This changes your list only. It does not retrain the model, and we have not tested whether it picks better roles.</Box>
      <Box role="status" sx={{ m: 0, mt: 1, minHeight: 20, fontSize: 14, fontWeight: 600 }}>{notice}</Box>

      <Box component="h3" sx={{ fontSize: 15, fontWeight: 600, m: 0, mt: 1 }}>How much each signal counts</Box>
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
  );

  const paper = { role: 'dialog', 'aria-labelledby': 'settings-h' } as const;
  return (
    <>
      <Box
        component="button" type="button" ref={btn} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
        sx={{ font: 'inherit', fontSize: 14, fontWeight: changed.length ? 600 : 500, display: 'inline-flex', alignItems: 'center', gap: 0.75, maxWidth: '100%', minHeight: 36, [coarse]: { minHeight: 44 }, px: 1.75, borderRadius: '999px', border: `1px solid ${changed.length ? PRI : '#8A93A3'}`, bgcolor: changed.length ? PRI_L : '#fff', color: changed.length ? PRI_D : '#161A22', cursor: 'pointer', '&:hover': { bgcolor: changed.length ? PRI_L : '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } }}
      >
        <TuneIcon sx={{ fontSize: 18, flex: 'none' }} aria-hidden />
        <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Matching Model Settings{changed.length ? `: ${changed.length} changed` : ''}</Box>
      </Box>
      {popover ? (
        <Popover
          open={open} anchorEl={btn.current} onClose={() => setOpen(false)} transitionDuration={0}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }} transformOrigin={{ vertical: 'top', horizontal: 'left' }}
          slotProps={{ paper: { ...paper, sx: { mt: 1, width: 520, maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 96px)', borderRadius: '16px', display: 'flex', flexDirection: 'column' } } }}
        >
          {body}
        </Popover>
      ) : (
        <Drawer
          anchor="bottom" open={open} onClose={() => setOpen(false)} transitionDuration={0}
          slotProps={{ paper: { ...paper, sx: { maxHeight: '90vh', borderRadius: '16px 16px 0 0', display: 'flex', flexDirection: 'column' } } }}
        >
          {body}
        </Drawer>
      )}
    </>
  );
}
