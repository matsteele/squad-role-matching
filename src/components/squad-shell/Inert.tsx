'use client';
// Static frame for context: part of the mock Squad page around the recommendations, not functional.
import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Tooltip from '@mui/material/Tooltip';
import type { SxProps, Theme } from '@mui/material/styles';

/** Looks like the app, does nothing. */
export default function Inert({ children, sx, label, component = 'button' }: { children: ReactNode; sx?: SxProps<Theme>; label?: string; component?: 'button' | 'span' | 'div' }) {
  return (
    <Tooltip title="Not part of this demo" enterTouchDelay={0}>
      <Box
        component={component}
        {...(component === 'button' ? { type: 'button' } : { tabIndex: 0 })}
        aria-disabled="true"
        aria-label={label}
        onClick={(e: React.MouseEvent) => e.preventDefault()}
        sx={{ font: 'inherit', color: 'inherit', background: 'none', border: 0, p: 0, cursor: 'default', ...(sx as object) }}
      >
        {children}
      </Box>
    </Tooltip>
  );
}
