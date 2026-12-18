import type { ReactNode } from 'react';
import Paper from '@mui/material/Paper';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Typography variant="h5" component="h2" sx={{ mb: 1.5 }}>{title}</Typography>
      {children}
    </Paper>
  );
}

export function SectionSkeleton({ title, height }: { title: string; height: number }) {
  return (
    <Section title={title}>
      <Skeleton variant="rounded" height={height} />
    </Section>
  );
}

export const Lead = ({ children }: { children: ReactNode }) => (
  <Typography sx={{ fontSize: '1rem', mb: 2 }}>{children}</Typography>
);

export const Caption = ({ children }: { children: ReactNode }) => (
  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{children}</Typography>
);
