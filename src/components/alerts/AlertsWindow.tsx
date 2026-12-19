'use client';
// The alerts window: a popover under the bell from 600px, a bottom sheet under that.
import { useRef } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import Popover from '@mui/material/Popover';
import useMediaQuery from '@mui/material/useMediaQuery';
import CloseIcon from '@mui/icons-material/Close';
import CheckIcon from '@mui/icons-material/Check';
import { aboveWords, alertNames, settingsWords } from '@/matching/alerts';
import type { WeightGroup } from '@/matching/signalWeights';
import type { useAlerts } from './useAlerts';

const INK2 = '#4E5665';
const LINE = '#E3E6EC';
const PRI = '#6B3BF5';
const PRI_D = '#5025D0';
const PRI_L = '#F1ECFE';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-03-02T..." -> "2 Mar", read from the UTC string, never through local time. */
const day = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

const small = { fontSize: 13, minHeight: 40, minWidth: 0, px: 1.5, textTransform: 'none', borderRadius: '20px' } as const;
type Alerts = ReturnType<typeof useAlerts>;

export default function AlertsWindow({
  open, anchorEl, onClose, alerts, newIds, passedIds, personal, anyInWindow, windowMeetsFactors, labelOf, onGoTo, onNew, onEdit, onUse,
}: {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  alerts: Alerts;
  /** Roles that were new when the window opened. */
  newIds: Set<string>;
  /** Roles the recruiter marked not for them. */
  passedIds: Set<string>;
  /** The recruiter has history, good matches or preferences. */
  personal: boolean;
  /** At least one open role was posted in the 30 days. */
  anyInWindow: boolean;
  /** Weight factors are set and no role posted in the 30 days matches them. */
  windowMeetsFactors: boolean;
  labelOf: (g: WeightGroup) => string;
  onGoTo: (roleId: string) => void;
  onNew: () => void;
  /** Applies the alert's settings first when they are not the ones in use. */
  onEdit: (id: number) => void;
  /** Sets weight factors and signal weights to the alert's, with one re-rank at the end. */
  onUse: (id: number) => void;
}) {
  const popover = useMediaQuery('(min-width:600px)', { noSsr: true });
  const heading = useRef<HTMLElement | null>(null);
  const { alerts: set, past, evalOf } = alerts;

  const body = (
    <Box sx={{ p: 2, overflowY: 'auto', overscrollBehavior: 'contain' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
        <Box component="h2" id="alerts-h" ref={heading} tabIndex={-1} sx={{ fontSize: 18, fontWeight: 600, m: 0, outline: 0 }}>Your alerts</Box>
        {!popover && (
          <Box component="button" type="button" aria-label="Close alerts" onClick={onClose} sx={{ width: 40, height: 40, mr: -1, display: 'grid', placeItems: 'center', bgcolor: 'transparent', border: 0, borderRadius: '50%', cursor: 'pointer', color: INK2, '&:focus-visible': { outline: `2px solid ${PRI}` } }}>
            <CloseIcon sx={{ fontSize: 20 }} />
          </Box>
        )}
      </Box>

      {set.length === 0 ? (
        <Box component="p" sx={{ m: 0, mt: 1, fontSize: 14, color: INK2 }}>No alert is set. Drag the dashed line on the chart, then press Set alert.</Box>
      ) : (
        <>
          <Box component="ul" aria-label="Your alerts" sx={{ listStyle: 'none', m: 0, mt: 1.5, p: 0, borderTop: `1px solid ${LINE}` }}>
            {set.map((a) => {
              const ev = evalOf.get(a.id);
              const drawn = alerts.drawn(a);
              return (
                <Box component="li" key={a.id} sx={{ py: 1.5, borderBottom: `1px solid ${LINE}` }}>
                  <Box sx={{ fontWeight: 600 }}>Alert {a.no}</Box>
                  <Box sx={{ fontSize: 13, color: INK2 }}>{settingsWords(a.settings, labelOf)}</Box>
                  <Box sx={{ fontSize: 13, mt: 0.25 }}>
                    {ev ? `${aboveWords(ev.above, ev.total, a.settings.choices ? ev.aboveMeeting : null, 'its')} ${ev.rate}.` : 'Counting roles...'}
                  </Box>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, mt: 0.75, ml: -1 }}>
                    <Button size="small" onClick={() => onEdit(a.id)} sx={{ ...small, color: PRI_D }}>Edit</Button>
                    <Button size="small" onClick={() => { alerts.remove(a.id); heading.current?.focus(); }} sx={{ ...small, color: PRI_D }}>Remove</Button>
                    {drawn ? (
                      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: 1.5, minHeight: 40, fontSize: 13, color: INK2 }}>
                        <CheckIcon sx={{ fontSize: 16 }} />On the chart
                      </Box>
                    ) : (
                      <Button size="small" variant="outlined" onClick={() => onUse(a.id)} sx={{ ...small, color: PRI_D, borderColor: PRI }}>Use these settings</Button>
                    )}
                  </Box>
                </Box>
              );
            })}
          </Box>
          <Button size="small" variant="contained" onClick={onNew} sx={{ ...small, mt: 1.5, bgcolor: PRI, boxShadow: 'none', '&:hover': { bgcolor: PRI_D, boxShadow: 'none' } }}>New alert</Button>

          <Box component="h3" sx={{ fontSize: 16, fontWeight: 600, m: 0, mt: 3 }}>Past alerts</Box>
          <Box component="p" sx={{ m: 0, mt: 0.5, fontSize: 14, color: INK2 }}>
            A replay of real posting dates, 8 Feb to 9 Mar. Nothing is sent in this demo. Each alert is checked with the settings it was set with.
          </Box>
          {!personal && <Box component="p" sx={{ m: 0, mt: 1, fontSize: 13, color: INK2 }}>Nothing here is personal yet. These alerts follow how many recruiters picked a role up.</Box>}

          {past.length === 0 ? (
            <Box sx={{ mt: 1.5 }}>
              <Box component="p" sx={{ m: 0, fontWeight: 600 }}>No alert would have fired.</Box>
              <Box component="p" sx={{ m: 0, mt: 0.5, fontSize: 14, color: INK2 }}>
                {!anyInWindow ? 'None of your open roles were posted in these 30 days.'
                  : windowMeetsFactors ? 'No role posted in these 30 days matches your weight factors.'
                  : 'A role posted in these 30 days would show here once an alert line sits below its score.'}
              </Box>
            </Box>
          ) : (
            <Box component="ul" aria-label="Past alerts" sx={{ listStyle: 'none', m: 0, mt: 1.5, p: 0, borderTop: `1px solid ${LINE}` }}>
              {past.map((a) => (
                <Box component="li" key={a.roleId} sx={{ borderBottom: `1px solid ${LINE}` }}>
                  <Box
                    component="button" type="button" onClick={() => onGoTo(a.roleId)}
                    sx={{ font: 'inherit', display: 'block', width: '100%', textAlign: 'left', bgcolor: 'transparent', border: 0, px: 0.5, py: 1.25, cursor: 'pointer', '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: -2 } }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5 }}>
                      <Box component="span" sx={{ fontWeight: 600, minWidth: 0 }}>{a.title}</Box>
                      <Box component="span" sx={{ fontSize: 12, color: INK2, whiteSpace: 'nowrap', flex: 'none' }}>{day(a.postedAt)}</Box>
                    </Box>
                    <Box sx={{ fontSize: 13, color: INK2 }}>
                      {a.company}
                      {newIds.has(a.roleId) && <Box component="span" sx={{ ml: 1, px: 0.75, borderRadius: '999px', bgcolor: PRI_L, color: PRI_D, fontSize: 12, fontWeight: 600 }}>New</Box>}
                    </Box>
                    <Box sx={{ fontSize: 12, color: PRI_D, mt: 0.25 }}>{alertNames(a.nos)}</Box>
                    {a.facts.map((t) => <Box key={t} sx={{ fontSize: 13, mt: 0.25 }}>{t}</Box>)}
                    {passedIds.has(a.roleId) && <Box sx={{ fontSize: 12, color: INK2, mt: 0.25 }}>You marked this not for you</Box>}
                  </Box>
                </Box>
              ))}
            </Box>
          )}
          <Box component="p" sx={{ m: 0, mt: 1.5, fontSize: 12, color: INK2 }}>
            Uses each role&apos;s score on 10 March, not on the day it was posted. Roles you already sent someone to are left out.
          </Box>
        </>
      )}
    </Box>
  );

  const paper = { role: 'dialog', 'aria-labelledby': 'alerts-h' } as const;
  return popover ? (
    <Popover
      open={open} anchorEl={anchorEl} onClose={onClose} transitionDuration={0}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      slotProps={{ paper: { ...paper, sx: { mt: 1, width: 400, maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 96px)', borderRadius: '16px', display: 'flex', flexDirection: 'column' } } }}
    >
      {body}
    </Popover>
  ) : (
    <Drawer
      anchor="bottom" open={open} onClose={onClose} transitionDuration={0}
      slotProps={{ paper: { ...paper, sx: { maxHeight: '85vh', borderRadius: '16px 16px 0 0', display: 'flex', flexDirection: 'column' } } }}
    >
      {body}
    </Drawer>
  );
}
