'use client';
// The alerts window: a popover under the bell from 600px, a bottom sheet under that.
import Box from '@mui/material/Box';
import Drawer from '@mui/material/Drawer';
import Popover from '@mui/material/Popover';
import useMediaQuery from '@mui/material/useMediaQuery';
import CloseIcon from '@mui/icons-material/Close';
import type { AlertSource, useAlerts } from './useAlerts';

const INK2 = '#4E5665';
const LINE = '#E3E6EC';
const PRI = '#6B3BF5';
const PRI_D = '#5025D0';
const PRI_L = '#F1ECFE';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-03-02T..." -> "2 Mar", read from the UTC string, never through local time. */
const day = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

const textBtn = {
  font: 'inherit', fontSize: 14, color: PRI_D, bgcolor: 'transparent', border: 0, p: 0, cursor: 'pointer', textDecoration: 'underline',
  '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 },
} as const;

type Alerts = ReturnType<typeof useAlerts>;

/** Up to two strongest facts. Reasons hold only what raises the score, so a role with none still says how many recruiters picked it up. */
function factsOf(a: AlertSource): string[] {
  const facts = a.reasons.slice(0, 2).map((r) => r.text);
  if (facts.length) return facts;
  const n = a.signals?.popularity?.evidence?.recent;
  if (typeof n !== 'number') return [];
  return [n === 0 ? 'No recruiter has picked this up in the last 60 days' : `Picked up by ${n} ${n === 1 ? 'recruiter' : 'recruiters'} in the last 60 days`];
}

export default function AlertsWindow({
  open, anchorEl, onClose, alerts, newIds, passedIds, personal, pinned, anyInWindow, onGoTo, onChangeLevel,
}: {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  alerts: Alerts;
  /** Alerts that were new when the window opened. */
  newIds: Set<string>;
  /** Roles the recruiter marked not for them. */
  passedIds: Set<string>;
  /** The recruiter has history, good matches or preferences. */
  personal: boolean;
  pinned: boolean;
  /** At least one open role was posted in the 30 days. */
  anyInWindow: boolean;
  onGoTo: (roleId: string) => void;
  onChangeLevel: () => void;
}) {
  const popover = useMediaQuery('(min-width:600px)', { noSsr: true });
  const { alerts: list, rate } = alerts;

  const body = (
    <Box sx={{ p: 2, overflowY: 'auto', overscrollBehavior: 'contain' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
        <Box component="h2" id="alerts-h" sx={{ fontSize: 18, fontWeight: 600, m: 0 }}>Alerts</Box>
        {!popover && (
          <Box component="button" type="button" aria-label="Close alerts" onClick={onClose} sx={{ width: 40, height: 40, mr: -1, display: 'grid', placeItems: 'center', bgcolor: 'transparent', border: 0, borderRadius: '50%', cursor: 'pointer', color: INK2, '&:focus-visible': { outline: `2px solid ${PRI}` } }}>
            <CloseIcon sx={{ fontSize: 20 }} />
          </Box>
        )}
      </Box>
      <Box component="p" sx={{ m: 0, fontSize: 14, color: INK2 }}>Alerts you would have had at this level, 8 Feb to 9 Mar. Nothing is sent in this demo.</Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 12px', mt: 1.5 }}>
        <Box component="span" sx={{ fontSize: 14, fontWeight: 600 }}>{rate}</Box>
        <Box component="button" type="button" onClick={onChangeLevel} sx={textBtn}>Change the level</Box>
      </Box>
      {!personal && <Box component="p" sx={{ m: 0, mt: 1, fontSize: 13, color: INK2 }}>Nothing here is personal yet. These alerts follow how many recruiters picked a role up.</Box>}
      {pinned && <Box component="p" sx={{ m: 0, mt: 1, fontSize: 13, color: INK2 }}>Only roles that meet your pins.</Box>}

      {list.length === 0 ? (
        <Box sx={{ mt: 2 }}>
          <Box component="p" sx={{ m: 0, fontWeight: 600 }}>No alerts at this level.</Box>
          <Box component="p" sx={{ m: 0, mt: 0.5, fontSize: 14, color: INK2 }}>
            {anyInWindow
              ? 'A role posted in these 30 days would show here once your line sits below its score. Lower the line to let more through.'
              : pinned ? 'No role posted in these 30 days meets your pins.' : 'None of your open roles were posted in these 30 days.'}
          </Box>
        </Box>
      ) : (
        <Box component="ul" aria-label="Alerts" sx={{ listStyle: 'none', m: 0, mt: 1.5, p: 0, borderTop: `1px solid ${LINE}` }}>
          {list.map((a) => (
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
                {factsOf(a).map((t) => <Box key={t} sx={{ fontSize: 13, mt: 0.25 }}>{t}</Box>)}
                {passedIds.has(a.roleId) && <Box sx={{ fontSize: 12, color: INK2, mt: 0.25 }}>You marked this not for you</Box>}
              </Box>
            </Box>
          ))}
        </Box>
      )}
      <Box component="p" sx={{ m: 0, mt: 1.5, fontSize: 12, color: INK2 }}>
        Uses each role&apos;s score on 10 March, not on the day it was posted. Roles you already sent someone to are left out.
      </Box>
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
