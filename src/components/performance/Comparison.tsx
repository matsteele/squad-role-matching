import Box from '@mui/material/Box';
import { Caption, Lead, Section } from './Section';
import DifferencePlot from './DifferencePlot';
import RecallBars from './RecallBars';
import VerdictBox from './VerdictBox';
import type { Report } from './format';

export default function Comparison({ report }: { report: Report }) {
  return (
    <Section title="How it compares">
      <Lead>The hybrid model against simpler ways of ordering the same roles.</Lead>
      <VerdictBox report={report} />
      <RecallBars report={report} />
      <Caption>
        Lines show 95% intervals. Do not judge a gap by whether two lines overlap: these bars are separate averages. The
        chart below compares the rankers recruiter by recruiter, and that is the test we use.
      </Caption>
      <Box sx={{ mt: 3 }}>
        <DifferencePlot report={report} />
      </Box>
    </Section>
  );
}
