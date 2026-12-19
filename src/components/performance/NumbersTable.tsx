import Box from '@mui/material/Box';

export function NumbersTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <Box component="details" sx={{ mt: 1, fontSize: '0.875rem' }}>
      <Box component="summary" sx={{ cursor: 'pointer', color: 'text.secondary', fontSize: '0.875rem' }}>
        Show the numbers
      </Box>
      <Box sx={{ overflowX: 'auto' }}>
        <Box
          component="table"
          sx={{
            borderCollapse: 'collapse',
            width: '100%',
            mt: 1,
            fontSize: '0.875rem',
            fontVariantNumeric: 'tabular-nums',
            '& th, & td': { textAlign: 'left', py: 0.5, pr: 2, verticalAlign: 'top', borderBottom: '1px solid #DFE3E9', fontWeight: 400 },
          }}
        >
          <thead>
            <tr>{head.map((h) => <th key={h} style={{ fontWeight: 600 }}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[0]}>{r.map((c, i) => (i === 0 ? <th key={i} scope="row">{c}</th> : <td key={i}>{c}</td>))}</tr>
            ))}
          </tbody>
        </Box>
      </Box>
    </Box>
  );
}
