import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { Lead, Section } from './Section';
import { NUM, day, daysBetween, lastDay, type Report } from './format';

function Tile({ value, label }: { value: number; label: string }) {
  return (
    <Box sx={{ flex: 1, minWidth: 0, border: '1px solid #DFE3E9', borderRadius: 1, px: 2, py: 1.5 }}>
      <Typography sx={{ fontSize: '1.25rem', fontWeight: 600, ...NUM }}>{value}</Typography>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
    </Box>
  );
}

export default function TestSetup({ report }: { report: Report }) {
  const { asOf, end, modelCutoff, roles, recruitersStrong, recruitersAny, k } = report.setup;
  const days = daysBetween(asOf, end);
  const last = lastDay(end);
  const seg = { display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', px: 1.5, height: 48, fontSize: '0.875rem', lineHeight: 1.2 } as const;
  return (
    <Section title="What we tested">
      <Lead>
        We hid everything from {day(asOf)} on, ranked the roles that existed then for each recruiter, and checked the
        ranking against what they went on to pick over the next {days} days.
      </Lead>

      <Box
        role="img"
        aria-label={`Timeline. History up to ${day(asOf)}, then a test window from ${day(asOf)} to ${day(last)}.`}
        sx={{ mb: 3 }}
      >
        <Box sx={{ position: 'relative', pt: '24px' }}>
          <Typography
            variant="body2"
            sx={{ position: 'absolute', left: '55%', top: 0, transform: 'translateX(-50%)', fontWeight: 600 }}
          >
            Cutoff
          </Typography>
          <Box sx={{ display: 'flex' }}>
            <Box sx={{ width: '55%', ...seg, background: 'linear-gradient(to right, #fff, #F1F3F6 30%)' }}>
              History the model could see
            </Box>
            <Box sx={{ width: '45%', ...seg, bgcolor: '#EEF1FC', border: '1px solid #3046C5' }}>
              Test window, {days} days
            </Box>
          </Box>
          <Box sx={{ position: 'absolute', left: '55%', top: '20px', bottom: 0, width: 2, bgcolor: '#161A22', ml: '-1px' }} />
        </Box>
        <Box sx={{ display: 'flex', mt: 0.5, color: 'text.secondary', fontSize: '0.875rem' }}>
          <Box sx={{ width: '55%', textAlign: 'right', pr: 1 }}>up to {day(asOf)}</Box>
          <Box sx={{ width: '45%', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 1, pl: 1 }}>
            <span>{day(asOf)}</span>
            <span>{day(last)}</span>
          </Box>
        </Box>
      </Box>
      {modelCutoff !== asOf && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          The tested model was trained on data up to {day(modelCutoff)}.
        </Typography>
      )}

      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2, mb: 2 }}>
        <Tile value={roles} label="roles ranked, all of them existed at the cutoff" />
        <Tile value={recruitersStrong} label="recruiters with at least one strong pick" />
        <Tile value={recruitersAny} label="recruiters with at least one pick of any kind" />
      </Box>

      <Typography variant="body2" sx={{ mb: 1 }}>
        Strong pick: the recruiter submitted a candidate through the dashboard, or saved the role. Any pick: strong picks
        plus applications made before Squad began recording their source.
      </Typography>
      <Typography variant="body2">
        Score: for each recruiter, the share of their later picks that were in the top {k} of the ranking, averaged over
        recruiters. Higher is better.
      </Typography>
    </Section>
  );
}
