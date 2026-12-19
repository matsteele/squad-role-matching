'use client';
import Autocomplete, { createFilterOptions } from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { RecruiterSummary } from '@/app/_data/types';

const filter = createFilterOptions<RecruiterSummary>({ limit: 50 });

export default function RecruiterPicker({
  recruiters,
  value,
  loading,
  onChange,
  autoFocus,
  listBelow,
}: {
  recruiters: RecruiterSummary[];
  value: RecruiterSummary | null;
  loading: boolean;
  onChange: (r: RecruiterSummary | null) => void;
  autoFocus?: boolean;
  /** Always open the list below the input, above a popover that holds it. */
  listBelow?: boolean;
}) {
  return (
    <Autocomplete
      size="small"
      autoHighlight
      openOnFocus={autoFocus}
      options={recruiters}
      value={value}
      loading={loading}
      onChange={(_, v) => onChange(v)}
      getOptionLabel={(o) => o.name}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      filterOptions={filter}
      slotProps={{
        listbox: { sx: { maxHeight: 360 } },
        ...(listBelow ? { popper: { placement: 'bottom-start', modifiers: [{ name: 'flip', enabled: false }, { name: 'offset', options: { offset: [0, 6] } }], sx: { zIndex: 1500 } } } : {}),
      }}
      sx={{ width: { xs: '100%', md: 280 }, flexShrink: 0 }}
      renderOption={(props, option) => {
        const { key, ...rest } = props as typeof props & { key: string };
        return (
          <li key={option.id ?? key} {...rest}>
            <Box sx={{ display: 'flex', width: '100%', gap: 1, justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Typography variant="body2" noWrap sx={{ minWidth: 0 }}>{option.name}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                {option.historyRoles} worked · {option.savedRoles} saved
              </Typography>
            </Box>
          </li>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Recruiter"
          autoFocus={autoFocus}
          // Select the current name, so typing replaces it. Typed text added to the old name matches nobody.
          onFocus={(e) => e.target.select()}
          placeholder="Search by name"
          slotProps={{
            ...params.slotProps,
            inputLabel: { ...params.slotProps?.inputLabel, shrink: true },
            input: {
              ...params.slotProps?.input,
              endAdornment: (
                <>
                  {loading ? <CircularProgress size={16} /> : null}
                  {params.slotProps?.input?.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  );
}
