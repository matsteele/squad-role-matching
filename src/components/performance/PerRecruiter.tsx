import { useMemo, useState } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { PerformanceResponse } from '@/app/_data/types';
import PickRow from './PickRow';
import { Lead, Section } from './Section';
import { day } from './format';

type Entry = PerformanceResponse['report']['recruiters'][number];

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
  const [selectedId, setSelectedId] = useState(report.examples.good);
  const [showAll, setShowAll] = useState(false);

  if (list.length === 0) {
    return (
      <Section title="Per recruiter">
        <Typography variant="body2">No recruiters in this test run.</Typography>
      </Section>
    );
  }

  const n = list.length;
  const zero = list.filter((r) => r.hits === 0).length;
  const good = byId.get(report.examples.good);
  const bad = byId.get(report.examples.bad);
  const strongShare = (e: Entry) => e.picks.filter((p) => p.strong).length / e.picks.length;
  const phrase = (e: Entry) => {
    const m = e.picks.length;
    const s = e.picks.filter((p) => p.strong).length;
    const nm = name(e.recruiterId);
    if (s === 0) return `none of ${nm}'s ${m} picks is a strong pick`;
    if (s === m) return `all ${m} of ${nm}'s picks are strong picks`;
    return `${s} of ${nm}'s ${m} picks are strong picks`;
  };
  const likeForLike = good && bad && strongShare(good) !== strongShare(bad);
  const note = good && bad ? (() => { const t = `${phrase(good)}, while ${phrase(bad)}.`; return `They are not like for like. ${t[0].toUpperCase()}${t.slice(1)}`; })() : '';

  const r = byId.get(selectedId) ?? options[0];
  const picks = new Map(r.picks.map((p) => [p.roleId, p]));
  const missed = r.picks.filter((p) => p.rank > k);
  const shown = showAll ? missed : missed.slice(0, k);

  const select = (id: string) => {
    setSelectedId(id);
    setShowAll(false);
  };

  return (
    <Section title="Per recruiter">
      <Lead>
        Pick a recruiter to see the top {k} the tested model gave them at the cutoff, and where the roles they later
        picked landed.
      </Lead>

      <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
        <Autocomplete
          size="small"
          sx={{ width: { xs: '100%', sm: 280 } }}
          options={options}
          value={r}
          disableClearable
          getOptionLabel={(o) => name(o.recruiterId)}
          isOptionEqualToValue={(a, b) => a.recruiterId === b.recruiterId}
          onChange={(_, v) => select(v.recruiterId)}
          renderInput={(params) => <TextField {...params} label="Recruiter" />}
        />
        <Button variant={r.recruiterId === report.examples.good ? 'contained' : 'outlined'} size="small" onClick={() => select(report.examples.good)}>
          Where it worked
        </Button>
        <Button variant={r.recruiterId === report.examples.bad ? 'contained' : 'outlined'} size="small" onClick={() => select(report.examples.bad)}>
          Where it missed
        </Button>
      </Stack>

      <Stack spacing={0.5} sx={{ mb: 2 }}>
        <Typography sx={secondary}>
          Both examples are chosen by rule, not by hand. Where it worked: the recruiter with the most later picks in the top {k}.
          Where it missed: the recruiter with the most later picks and none in the top {k}.
        </Typography>
        {likeForLike && <Typography sx={secondary}>{note}</Typography>}
        <Typography sx={secondary}>{zero} of {n} recruiters had none of their later picks in the top {k}.</Typography>
      </Stack>

      <Typography sx={{ fontSize: '1rem', mb: 2 }}>
        {name(r.recruiterId)}: {r.hits} of {r.picks.length} later picks were in the top {k}, out of {r.candidates} roles
        ranked.
      </Typography>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1fr) minmax(0,1fr)' }, gap: 3 }}>
        <Box>
          <Typography variant="h6" component="h3" sx={{ fontSize: '0.875rem', mb: 1 }}>Top {k} at the cutoff</Typography>
          {r.top.map((id, i) => {
            const p = picks.get(id);
            const ro = role(id);
            return <PickRow key={id} rank={i + 1} title={ro.title} company={ro.company} hit={!!p} pick={p} />;
          })}
        </Box>
        <Box>
          <Typography variant="h6" component="h3" sx={{ fontSize: '0.875rem', mb: 1 }}>
            Later picks the top {k} missed ({missed.length})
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
          This is the list from the model we tested, which saw nothing from {day(asOf)} on. The Recommendations tab uses a
          model trained on later data as well, so a recruiter&apos;s list there will differ.
        </Typography>
        <Typography sx={secondary}>
          The number of roles ranked differs by recruiter because roles they had already submitted to before the cutoff
          are removed.
        </Typography>
      </Stack>
    </Section>
  );
}
