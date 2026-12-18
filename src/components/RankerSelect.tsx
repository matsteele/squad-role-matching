'use client';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import type { RankerInfo } from '@/app/_data/types';

const label = (r: RankerInfo) => (r.stub ? `${r.label} (stub)` : r.label);

export function RankerSelect({
  rankers,
  value,
  onChange,
}: {
  rankers: RankerInfo[];
  value: string;
  onChange: (name: string) => void;
}) {
  return (
    <TextField
      select
      size="small"
      label="Ranker"
      value={rankers.some((r) => r.name === value) ? value : ''}
      onChange={(e) => onChange(e.target.value)}
      sx={{ width: { xs: '100%', md: 200 } }}
    >
      {rankers.map((r) => (
        <MenuItem key={r.name} value={r.name}>{label(r)}</MenuItem>
      ))}
    </TextField>
  );
}

export function CompareSelect({
  rankers,
  primary,
  value,
  onChange,
}: {
  rankers: RankerInfo[];
  primary: string;
  value: string;
  onChange: (name: string) => void;
}) {
  const options = rankers.filter((r) => r.name !== primary);
  return (
    <TextField
      select
      size="small"
      label="Compare with"
      value={options.some((r) => r.name === value) ? value : ''}
      onChange={(e) => onChange(e.target.value)}
      sx={{ width: { xs: '100%', md: 200 } }}
    >
      <MenuItem value="">None</MenuItem>
      {options.map((r) => (
        <MenuItem key={r.name} value={r.name}>{label(r)}</MenuItem>
      ))}
    </TextField>
  );
}
