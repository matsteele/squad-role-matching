import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import type { PerformanceResponse } from '@/app/_data/types';
import Comparison from './Comparison';
import Drivers from './Drivers';
import PerRecruiter from './PerRecruiter';
import { SectionSkeleton } from './Section';
import TestSetup from './TestSetup';

export interface PerformanceState {
  data: PerformanceResponse | null;
  loading: boolean;
  error: string | null;
}

export default function PerformanceTab({ state, onRetry }: { state: PerformanceState; onRetry: () => void }) {
  const { data, loading, error } = state;
  return (
    <Stack spacing={3} sx={{ maxWidth: 1120, mx: 'auto' }}>
      {error && (
        <Alert severity="error" action={<Button size="small" onClick={onRetry}>Retry</Button>}>
          Could not load the test results. {error}
        </Alert>
      )}
      {data ? (
        <>
          <TestSetup report={data.report} />
          <Comparison report={data.report} />
          <Drivers report={data.report} />
          <PerRecruiter data={data} />
        </>
      ) : (
        !error &&
        loading && (
          <>
            <SectionSkeleton title="What we tested" height={160} />
            <SectionSkeleton title="How it compares" height={560} />
            <SectionSkeleton title="What drives a match" height={320} />
            <SectionSkeleton title="Per recruiter" height={480} />
          </>
        )
      )}
    </Stack>
  );
}
