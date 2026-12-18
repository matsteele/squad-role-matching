'use client';
// Static frame for context: a stand-in for Squad's role table. Rows are real open roles; the controls do nothing.
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import SearchIcon from '@mui/icons-material/Search';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import type { BrowseRow } from '@/app/api/browse/route';
import Inert from './Inert';

const LINE = '#E3E6EC';
const INK2 = '#4E5665';

export interface BrowseState {
  rows: BrowseRow[] | null;
  error: string | null;
}

const pill = { display: 'inline-flex', alignItems: 'center', gap: 1, height: 40, px: 2, border: `1px solid ${LINE}`, borderRadius: '999px', fontSize: 14, fontWeight: 500, bgcolor: '#fff', whiteSpace: 'nowrap' } as const;
const quick = { ...pill, height: 30, px: 1.5, fontSize: 12 } as const;

function Th({ children }: { children?: React.ReactNode }) {
  return <Box component="th" scope="col" sx={{ textAlign: 'left', fontSize: 13, fontWeight: 500, color: INK2, px: 1.5, py: 1.5, whiteSpace: 'nowrap' }}>{children}</Box>;
}

export default function AllRoles({ state }: { state: BrowseState }) {
  return (
    <Box component="section" aria-labelledby="all-h" sx={{ mt: 6 }}>
      <Box component="h2" id="all-h" sx={{ fontSize: 20, lineHeight: 1.2, fontWeight: 600, m: 0, mb: 2 }}>All roles</Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 1.5 }}>
        <Inert sx={pill}><LayersOutlinedIcon sx={{ fontSize: 18 }} />Views<KeyboardArrowDownIcon sx={{ fontSize: 18 }} /></Inert>
        <Inert component="div" sx={{ ...pill, flex: '1 1 260px', color: INK2, fontWeight: 400, justifyContent: 'flex-start' }}><SearchIcon sx={{ fontSize: 18 }} />Search roles, companies, skills, or indicators…</Inert>
        <Inert sx={pill}><SwapVertIcon sx={{ fontSize: 18 }} />Role ID<KeyboardArrowDownIcon sx={{ fontSize: 18 }} /></Inert>
        <Inert sx={pill}>Latest First</Inert>
        <Inert sx={pill}>List view<KeyboardArrowDownIcon sx={{ fontSize: 18 }} /></Inert>
      </Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, mb: 2 }}>
        <Box component="span" sx={{ fontSize: 12, color: INK2, mr: 0.5 }}>Quick filters:</Box>
        {['High Priority', 'New This Week', 'Accepting Submissions', 'Remote'].map((f) => <Inert key={f} sx={quick}>{f}</Inert>)}
        <Inert sx={quick}><FilterAltOutlinedIcon sx={{ fontSize: 16 }} />Filter</Inert>
      </Box>
      {state.error ? (
        <Alert severity="error">{state.error}</Alert>
      ) : (
        <Box sx={{ border: `1px solid ${LINE}`, borderRadius: '16px', overflowX: 'auto', bgcolor: '#fff' }}>
          <Box component="table" sx={{ borderCollapse: 'collapse', width: '100%', minWidth: 900, fontSize: 13 }}>
            <thead>
              <tr><Th><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>Star</span></Th><Th>ID</Th><Th>Company</Th><Th>Role</Th><Th>Location</Th><Th>Salary Range</Th><Th>Tech Stack</Th></tr>
            </thead>
            <tbody>
              {!state.rows
                ? [0, 1, 2].map((i) => <tr key={i}><Box component="td" colSpan={7} sx={{ p: 1.5 }}><Skeleton height={40} /></Box></tr>)
                : state.rows.map((r) => (
                    <Box component="tr" key={r.roleId} sx={{ borderTop: `1px solid ${LINE}`, verticalAlign: 'top' }}>
                      <Box component="td" sx={{ px: 1.5, py: 1.5 }}><Inert label={`Star ${r.title}`}><StarBorderIcon sx={{ fontSize: 20, color: '#B7791F' }} /></Inert></Box>
                      <Box component="td" sx={{ px: 1.5, py: 1.5, color: INK2 }}>{r.internalId ?? ''}</Box>
                      <Box component="td" sx={{ px: 1.5, py: 1.5, fontWeight: 600 }}>{r.company}</Box>
                      <Box component="td" sx={{ px: 1.5, py: 1.5, fontWeight: 600, maxWidth: 220 }}>{r.title}</Box>
                      <Box component="td" sx={{ px: 1.5, py: 1.5, maxWidth: 220 }}>
                        <Box sx={{ color: INK2 }}>{r.location ?? 'Not listed'}</Box>
                        {r.workArrangement && <Box component="span" sx={{ display: 'inline-block', mt: 0.5, fontSize: 11, fontWeight: 500, px: 1, py: '1px', borderRadius: '999px', bgcolor: '#FFF1DC', color: '#8A4B00' }}>{r.workArrangement}</Box>}
                      </Box>
                      <Box component="td" sx={{ px: 1.5, py: 1.5, maxWidth: 240 }}>{r.comp ?? ''}</Box>
                      <Box component="td" sx={{ px: 1.5, py: 1.5 }}>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, maxWidth: 200 }}>
                          {r.skills.slice(0, 3).map((s) => <Box key={s} component="span" sx={{ fontSize: 12, px: 1, py: '2px', borderRadius: '999px', bgcolor: '#F1F3F6', color: '#2B313D' }}>{s}</Box>)}
                          {r.skills.length > 3 && <Box component="span" sx={{ fontSize: 12, px: 1, py: '2px', borderRadius: '999px', border: `1px solid ${LINE}` }}>+{r.skills.length - 3}</Box>}
                        </Box>
                      </Box>
                    </Box>
                  ))}
            </tbody>
          </Box>
        </Box>
      )}
    </Box>
  );
}
