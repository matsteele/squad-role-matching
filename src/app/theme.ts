'use client';
import { createTheme } from '@mui/material/styles';

const floating = { border: '1px solid #DFE3E9', boxShadow: '0 4px 16px rgba(22,26,34,0.12)' };

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#6B3BF5', dark: '#5025D0', light: '#F1ECFE' },
    error: { main: '#B42318' },
    success: { main: '#1A7F4B' },
    background: { default: '#FFFFFF', paper: '#FFFFFF' },
    text: { primary: '#161A22', secondary: '#4E5665', disabled: '#636B79' },
    divider: '#DFE3E9',
    action: { hover: '#F1F3F6', selected: '#F1ECFE' },
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    h5: { fontSize: '1.25rem', lineHeight: 1.2, fontWeight: 600 },
    h6: { fontSize: '1rem', lineHeight: 1.375, fontWeight: 600 },
    subtitle1: { fontSize: '1rem', lineHeight: 1.375, fontWeight: 600 },
    subtitle2: { fontSize: '0.875rem', lineHeight: 1.43, fontWeight: 600 },
    body1: { fontSize: '0.875rem', lineHeight: 1.43 },
    body2: { fontSize: '0.875rem', lineHeight: 1.43 },
    caption: { fontSize: '0.75rem', lineHeight: 1.333 },
    overline: { fontSize: '0.75rem', lineHeight: 1.333, fontWeight: 600, letterSpacing: '0.04em' },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiButton: { styleOverrides: { root: { borderRadius: 999 } } },
    // ButtonBase resets outline, which would hide the global focus ring.
    MuiButtonBase: { styleOverrides: { root: { '&:focus-visible': { outline: '2px solid #6B3BF5', outlineOffset: 2 } } } },
    MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { outlined: { borderColor: '#DFE3E9' } } },
    MuiChip: {
      styleOverrides: {
        root: { height: 22, borderRadius: 999, fontSize: '0.75rem', fontWeight: 400, backgroundColor: '#F1F3F6', color: '#4E5665', border: 0 },
        label: { paddingLeft: 6, paddingRight: 6 },
        icon: { fontSize: 14, marginLeft: 4, marginRight: -2 },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: '#fff',
          fontSize: '0.875rem',
          '& .MuiOutlinedInput-notchedOutline': { borderColor: '#8A93A3' },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#161A22' },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: '#6B3BF5', borderWidth: 2 },
        },
      },
    },
    MuiInputLabel: { styleOverrides: { root: { fontSize: '0.875rem', color: '#4E5665' } } },
    MuiMenu: { styleOverrides: { paper: floating } },
    MuiAutocomplete: { styleOverrides: { paper: floating } },
    MuiMenuItem: {
      styleOverrides: { root: { fontSize: '0.875rem', minHeight: 36, '&.Mui-selected': { backgroundColor: '#F1ECFE', fontWeight: 600 } } },
    },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600, fontSize: '0.875rem', minHeight: 40, color: '#4E5665' } } },
    MuiTabs: { styleOverrides: { root: { minHeight: 40, borderBottom: '1px solid #DFE3E9' }, indicator: { height: 2 } } },
    MuiTooltip: {
      defaultProps: { arrow: true },
      styleOverrides: { tooltip: { backgroundColor: '#161A22', fontSize: '0.75rem' }, arrow: { color: '#161A22' } },
    },
    MuiSkeleton: { defaultProps: { animation: 'wave' }, styleOverrides: { root: { backgroundColor: '#E8EBF0' } } },
    MuiAlert: {
      styleOverrides: {
        root: {
          fontSize: '0.875rem',
          borderRadius: 8,
          '&.MuiAlert-standardError': { backgroundColor: '#FEECEA', color: '#7A1810', border: '1px solid #F3C2BD' },
        },
      },
    },
  },
});

export default theme;
