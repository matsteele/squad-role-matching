import { useMemo, useState } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { PerformanceResponse } from '@/app/_data/types';
import PickRow from './PickRow';
import RankPicture from './RankPicture';
import { Lead, Section } from './Section';
import { COLORS, NUM, day } from './format';

type Entry = PerformanceResponse['report']['recruiters'][number];

const FIRST = 'fdd1a6ab-ce9c-44cf-8299-c990a6be03e0';
const secondary = { color: 'text.secondary', fontSize: '0.875rem' } as const;

export default function PerRecruiter({ data }: { data: PerformanceResponse }) {
  const { report, recruiters, roles } = data;
  const { k, asOf } = report.setup;
  const list = report.recruiters;
  const name = (id: string) => recruiters[id] ?? 'Unknown recruiter';
  const role = (id: string) => roles[id] ?? { title: 'Unknown role', company: '' };
  const byId = useMemo(() => new Map(list.map((r) => [r.recruiterId, r])), [list]);
  const options = useMemo(
    () => [...list].sort((a, b) => name(a.recruiterId).localeCompare(name(b.recruiterId))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list, recruiters],
  );
  const [selectedId, setSelectedId] = useState(byId.has(FIRST) ? FIRST : report.examples.good);
  const [showAll, setShowAll] = useState(false);

  if (list.length === 0) {
    return (
      <Section title="Per recruiter">
        <Typography variant="body2">No recruiters in this test run.</Typography>
      </Section>
    );
  }

  const n = list.length;
  const zero = list.filter((e) => e.hits === 0).length;
  const single = list.filter((e) => e.picks.length === 1).length;
  const maxHits = Math.max(...list.map((e) => e.hits));
  const counts = Array.from({ length: maxHits + 1 }, (_, h) => list.filter((e) => e.hits === h).length);
  const good = byId.get(report.examples.good);
  const bad = byId.get(report.examples.bad);
  const label = (e: Entry) => `${e.hits} of ${e.picks.length} in top ${k}`;

  const r = byId.get(selectedId) ?? options[0];
  const nm = name(r.recruiterId);
  const picks = new Map(r.picks.map((p) => [p.roleId, p]));
  const missed = r.picks.filter((p) => p.rank > k);
  const shown = showAll ? missed : missed.slice(0, k);
  const m = r.picks.length;
  const h = r.hits;
  const ranks = missed.map((p) => p.rank).sort((a, b) => a - b);
  const top = `the model's top ${k}`;
  const rest = (txt: string) => <> {txt}</>;
  let summary;
  if (m === 1) {
    summary = h === 1
      ? <>{rest(`It was in ${top}, at rank ${r.picks[0].rank}.`)}</>
      : <>{rest(`It was not in ${top}. It was ranked ${ranks[0]} of ${r.candidates}.`)}</>;
    summary = <><b>{nm}</b> made one later pick.{summary}</>;
  } else if (h === m) {
    summary = <><b>{nm}</b>: all {m} later picks were in {top}.</>;
  } else if (h === 0) {
    summary = <><b>{nm}</b>: none of {m} later picks were in {top}. The closest was ranked {ranks[0]} of {r.candidates}.</>;
  } else if (m - h === 1) {
    summary = <><b>{nm}</b>: {h} of {m} later picks were in {top}. The other one was ranked {ranks[0]} of {r.candidates}.</>;
  } else {
    summary = <><b>{nm}</b>: {h} of {m} later picks were in {top}. The other {m - h} were ranked {ranks[0]} to {ranks[ranks.length - 1]} of {r.candidates}.</>;
  }

  const select = (id: string) => {
    setSelectedId(id);
    setShowAll(false);
  };

  return (
    <Section title="Per recruiter">
      <Lead>Pick a recruiter to see where the roles they later picked landed in the model&apos;s ranking.</Lead>

      <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
        <Autocomplete
          size="small"
          sx={{ width: { xs: '100%', sm: 320 } }}
          options={options}
          value={r}
          disableClearable
          getOptionLabel={(o) => name(o.recruiterId)}
          isOptionEqualToValue={(a, b) => a.recruiterId === b.recruiterId}
          onChange={(_, v) => select(v.recruiterId)}
          renderOption={({ key, ...props }, o) => (
            <li key={key} {...props}>
              {name(o.recruiterId)}
              <Typography component="span" sx={{ ...secondary, ml: 1 }}>{label(o)}</Typography>
            </li>
          )}
          renderInput={(params) => <TextField {...params} label="Recruiter" />}
        />
        <Typography sx={secondary}>or jump to:</Typography>
        {[good, bad].map((e) =>
          e ? (
            <Button key={e.recruiterId} variant="outlined" size="small" sx={{ textTransform: 'none' }} onClick={() => select(e.recruiterId)}>
              {name(e.recruiterId)} &middot; {label(e)}
            </Button>
          ) : null,
        )}
      </Stack>

      <Typography sx={{ fontSize: '1rem', mb: 1 }}>{summary}</Typography>

      <RankPicture
        name={nm}
        k={k}
        candidates={r.candidates}
        dots={r.picks.map((p) => ({ rank: p.rank, strong: p.strong, title: role(p.roleId).title, company: role(p.roleId).company }))}
      />

      <Typography variant="h6" component="h3" sx={{ fontSize: '0.875rem', mb: 1 }}>
        How {nm} compares with all {n} recruiters
      </Typography>
      <Box sx={{ display: 'flex', gap: { xs: 0.5, sm: 1 } }}>
        {counts.map((c, hh) => {
          const here = hh === h;
          return (
            <Box
              key={hh}
              sx={{
                flex: 1,
                minWidth: 0,
                textAlign: 'center',
                py: 1,
                px: { xs: 0, sm: 0.5 },
                borderRadius: 1,
                border: '1px solid',
                borderColor: here ? COLORS.hybrid : COLORS.grid,
                boxShadow: here ? `inset 0 0 0 1px ${COLORS.hybrid}` : 'none',
              }}
            >
              <Typography sx={{ fontSize: '1.5rem', fontWeight: 600, lineHeight: 1.2, ...NUM }}>{hh}</Typography>
              <Typography sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>in top {k}</Typography>
              <Typography sx={{ ...secondary, fontSize: { xs: '0.75rem', sm: '0.875rem' }, ...NUM }}>{c === 1 ? '1 recruiter' : `${c} recruiters`}</Typography>
            </Box>
          );
        })}
      </Box>
      <Typography sx={{ fontSize: '0.875rem', fontWeight: 700, mt: 0.5 }}>{nm} is here</Typography>
      <Typography sx={{ ...secondary, mt: 1, mb: 3 }}>
        {zero} of {n} recruiters had none of their later picks in the top {k}. {single} made only one pick, so one is the
        most they could score.
      </Typography>

      {/* Two columns only when this box holds two of 340px; the settings window is narrower, whatever the screen. */}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 3 }}>
        <Box>
          <Typography variant="h6" component="h3" sx={{ fontSize: '0.875rem', mb: 1 }}>The model&apos;s top {k} for {nm}</Typography>
          {r.top.map((id, i) => {
            const p = picks.get(id);
            const ro = role(id);
            return <PickRow key={id} rank={i + 1} title={ro.title} company={ro.company} hit={!!p} pick={p} />;
          })}
        </Box>
        <Box>
          <Typography variant="h6" component="h3" sx={{ fontSize: '0.875rem', mb: 1 }}>
            Later picks outside the top {k} ({missed.length})
          </Typography>
          {missed.length === 0 ? (
            <Typography sx={secondary}>Every later pick was in the top {k}.</Typography>
          ) : (
            <>
              {shown.map((p) => {
                const ro = role(p.roleId);
                return (
                  <PickRow key={p.roleId} rank={p.rank} title={ro.title} company={ro.company} note={`ranked ${p.rank} of ${r.candidates}`} pick={p} />
                );
              })}
              {missed.length > shown.length && (
                <Button size="small" onClick={() => setShowAll(true)}>Show all {missed.length}</Button>
              )}
            </>
          )}
        </Box>
      </Box>

      <Stack spacing={0.5} sx={{ mt: 2 }}>
        <Typography sx={secondary}>
          This is the tested model, frozen on {day(asOf)}. The Recommendations tab uses a newer model, so lists there
          differ.
        </Typography>
        <Typography sx={secondary}>
          The number of roles ranked differs by recruiter, because roles they had submitted to before the cutoff are
          removed.
        </Typography>
      </Stack>
    </Section>
  );
}
