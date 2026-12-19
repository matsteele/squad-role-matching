'use client';
// Static frame for context: a stand-in for Squad's own top bar. Only the account block works.
import { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Popover from '@mui/material/Popover';
import HomeOutlinedIcon from '@mui/icons-material/HomeOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import WorkOutlinedIcon from '@mui/icons-material/WorkOutlined';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import type { RecruiterSummary } from '@/app/_data/types';
import RecruiterPicker from '../RecruiterPicker';
import AlertsWindow from '../alerts/AlertsWindow';
import type { useAlerts } from '../alerts/useAlerts';
import type { WeightGroup } from '@/matching/signalWeights';
import Inert from './Inert';

const PRI = '#6B3BF5';
const INK2 = '#4E5665';
const LINE = '#E3E6EC';

const initials = (n: string) => n.split(/\s+/).map((w) => w.replace(/^[^A-Za-z0-9]+/, '')).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

function Count({ n, active }: { n: number | null; active?: boolean }) {
  if (n === null) return null;
  return (
    <Box component="span" sx={{ fontSize: 12, lineHeight: '18px', px: 0.75, borderRadius: '999px', bgcolor: active ? 'rgba(255,255,255,0.25)' : '#F1F3F6', color: active ? '#fff' : INK2 }}>{n}</Box>
  );
}

export default function TopBar({
  recruiters, selected, loading, onChange, browseCount, myCandidates, mySaved, bell,
}: {
  recruiters: RecruiterSummary[];
  selected: RecruiterSummary | null;
  loading: boolean;
  onChange: (r: RecruiterSummary | null) => void;
  browseCount: number | null;
  myCandidates: number | null;
  mySaved: number | null;
  /** The alerts bell and its window; absent until a recruiter's list is ranked. */
  bell?: {
    alerts: ReturnType<typeof useAlerts>;
    passedIds: Set<string>;
    personal: boolean;
    anyInWindow: boolean;
    windowMeetsFactors: boolean;
    labelOf: (g: WeightGroup) => string;
    onGoTo: (roleId: string) => void;
    onNew: () => void;
    onEdit: (id: number) => void;
    onUse: (id: number) => void;
  };
}) {
  const [alertsOpen, setAlertsOpen] = useState(false);
  // Which alerts were new when the window opened: opening marks them seen, the tags stay until it closes.
  const [newAtOpen, setNewAtOpen] = useState<Set<string>>(new Set());
  const bellRef = useRef<HTMLButtonElement | null>(null);
  // Focus returns to the bell on close; a pick, "New alert" or "Edit" moves on once that has happened.
  const after = (f: () => void) => { setAlertsOpen(false); setTimeout(f, 120); };
  const newCount = bell?.alerts.newIds.size ?? 0;
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const item = { display: 'inline-flex', alignItems: 'center', gap: 0.75, height: 36, px: 1.5, borderRadius: '999px', whiteSpace: 'nowrap', fontSize: 14, fontWeight: 500, color: '#161A22', flex: 'none' } as const;
  const name = selected?.name ?? 'Choose a recruiter';

  const nav = (
    <Box component="nav" aria-label="Squad" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, overflowX: 'auto', minWidth: 0, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
      <Inert sx={item}><HomeOutlinedIcon sx={{ fontSize: 18 }} />Overview</Inert>
      <Inert sx={item}><PeopleOutlinedIcon sx={{ fontSize: 18 }} />My Candidates<Count n={myCandidates} /></Inert>
      <Inert sx={item}><StarBorderIcon sx={{ fontSize: 18 }} />My Roles<Count n={mySaved} /></Inert>
      <Box component="span" aria-current="page" sx={{ ...item, bgcolor: PRI, color: '#fff', boxShadow: '0 2px 8px rgba(107,59,245,0.35)' }}>
        <WorkOutlinedIcon sx={{ fontSize: 18 }} />Browse Roles<Count n={browseCount} active />
      </Box>
    </Box>
  );

  return (
    <Box component="header" sx={{ borderBottom: `1px solid ${LINE}`, bgcolor: '#fff' }}>
      <Box sx={{ maxWidth: 1280, mx: 'auto', px: { xs: 2, md: 3 }, py: 1.25, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: { xs: 1, md: 2.5 }, rowGap: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flex: 'none', order: 1 }}>
          <Box aria-hidden sx={{ width: 36, height: 36, borderRadius: '50%', bgcolor: PRI, display: 'grid', placeItems: 'center' }}>
            <Box sx={{ width: 14, height: 14, borderRadius: '50%', border: '3px solid #fff' }} />
          </Box>
          <Box component="span" sx={{ display: 'none', '@media (min-width: 600px) and (max-width: 899px), (min-width: 1200px)': { display: 'inline' }, fontSize: 16, fontWeight: 500, whiteSpace: 'nowrap' }}>Squad Dashboard</Box>
        </Box>
        <Box sx={{ order: { xs: 4, md: 2 }, flex: { xs: '1 0 100%', md: '0 1 auto' }, minWidth: 0 }}>{nav}</Box>
        <Box sx={{ order: 3, ml: 'auto', display: 'flex', alignItems: 'center', gap: 1.5, flex: 'none' }}>
          {bell ? (
            <Box
              component="button" type="button" ref={bellRef} aria-haspopup="dialog" aria-expanded={alertsOpen}
              aria-label={newCount > 0 ? `Alerts, ${newCount} new` : 'Alerts'}
              onClick={() => { setNewAtOpen(new Set(bell.alerts.newIds)); setAlertsOpen(true); bell.alerts.markSeen(); }}
              sx={{ position: 'relative', width: 40, height: 40, p: 0, borderRadius: '50%', border: `1px solid ${LINE}`, bgcolor: '#fff', color: 'inherit', display: 'grid', placeItems: 'center', cursor: 'pointer', '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } }}
            >
              <NotificationsNoneIcon sx={{ fontSize: 22 }} />
              {newCount > 0 && (
                <Box component="span" aria-hidden sx={{ position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, px: 0.5, borderRadius: '999px', bgcolor: PRI, color: '#fff', fontSize: 11, lineHeight: '18px', fontWeight: 600, textAlign: 'center', boxSizing: 'border-box' }}>{newCount > 99 ? '99+' : newCount}</Box>
              )}
            </Box>
          ) : (
            <Inert label="Alerts" sx={{ width: 40, height: 40, borderRadius: '50%', border: `1px solid ${LINE}`, display: 'grid', placeItems: 'center' }}><NotificationsNoneIcon sx={{ fontSize: 22 }} /></Inert>
          )}
          <Box
            component="button" type="button" aria-haspopup="dialog" aria-expanded={!!anchor} aria-label={`Viewing as ${name}. Change recruiter`}
            onClick={(e: React.MouseEvent<HTMLElement>) => setAnchor(e.currentTarget)}
            sx={{ font: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 1.25, bgcolor: 'transparent', border: 0, p: 0.5, borderRadius: '999px', cursor: 'pointer', textAlign: 'left', '&:hover': { bgcolor: '#F6F4FC' }, '&:focus-visible': { outline: `2px solid ${PRI}`, outlineOffset: 2 } }}
          >
            <Box aria-hidden component="span" sx={{ width: 32, height: 32, borderRadius: '50%', bgcolor: '#F1F3F6', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 600 }}>{selected ? initials(selected.name) : '?'}</Box>
            <Box component="span" sx={{ display: { xs: 'none', sm: 'flex' }, flexDirection: 'column', lineHeight: 1.25 }}>
              <Box component="span" sx={{ fontSize: 14, fontWeight: 500, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</Box>
              <Box component="span" sx={{ fontSize: 12, color: INK2 }}>Recruiter</Box>
            </Box>
            <KeyboardArrowDownIcon sx={{ fontSize: 20, color: INK2 }} />
          </Box>
        </Box>
      </Box>
      {bell && (
        <AlertsWindow
          open={alertsOpen} anchorEl={bellRef.current} onClose={() => setAlertsOpen(false)}
          alerts={bell.alerts} newIds={newAtOpen} passedIds={bell.passedIds} personal={bell.personal} anyInWindow={bell.anyInWindow} windowMeetsFactors={bell.windowMeetsFactors}
          labelOf={bell.labelOf} onGoTo={(id) => after(() => bell.onGoTo(id))} onNew={() => after(bell.onNew)} onEdit={(id) => after(() => bell.onEdit(id))} onUse={bell.onUse}
        />
      )}
      <Popover open={!!anchor} transitionDuration={0} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { p: 1.5, mt: 1, borderRadius: '16px', width: 'min(340px, calc(100vw - 32px))' } } }}>
        <RecruiterPicker recruiters={recruiters} value={selected} loading={loading} autoFocus listBelow onChange={(r) => { onChange(r); if (r) setAnchor(null); }} />
      </Popover>
    </Box>
  );
}
