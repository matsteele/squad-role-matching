import type { ReactElement } from 'react';
import Tooltip from '@mui/material/Tooltip';

export interface PanelGeom {
  /** Left edge of the panel (title, mobile row labels). */
  x: number;
  /** Top of the panel. */
  y: number;
  /** Top of the first row. */
  rowsY: number;
  /** Left and width of the plot area, inside the panel. */
  plotX: number;
  plotW: number;
}

export interface Layout {
  mobile: boolean;
  labelW: number;
  rowH: number;
  panels: PanelGeom[];
  height: number;
}

const LABEL_W = 250;
const GAP = 24;
const RIGHT = 56; // room for a value label right of the plot
const PAD = 12; // room for the first tick label left of the plot
const HEAD = 28;
const FOOT = 48;

export function layoutPanels(W: number, rows: number, panels: number, rowDesktop: number, rowMobile: number): Layout {
  const mobile = W < 880; // also the width of the right-hand drawer, where two side-by-side panels collide
  const rowH = mobile ? rowMobile : rowDesktop;
  const panelH = HEAD + rows * rowH + FOOT;
  if (mobile) {
    return {
      mobile,
      labelW: 0,
      rowH,
      height: panels * panelH,
      panels: Array.from({ length: panels }, (_, i) => ({
        x: 0,
        y: i * panelH,
        rowsY: i * panelH + HEAD,
        plotX: PAD,
        plotW: Math.max(40, W - PAD - RIGHT),
      })),
    };
  }
  const pw = (W - LABEL_W - GAP * (panels - 1)) / panels;
  return {
    mobile,
    labelW: LABEL_W,
    rowH,
    height: panelH,
    panels: Array.from({ length: panels }, (_, i) => {
      const x = LABEL_W + i * (pw + GAP);
      return { x, y: 0, rowsY: HEAD, plotX: x + PAD, plotW: Math.max(40, pw - PAD - RIGHT) };
    }),
  };
}

/** Vertical centre of the mark in row i: beside the label on desktop, under it on mobile. */
export function rowCy(l: Layout, p: PanelGeom, i: number, mobileOffset: number) {
  const top = p.rowsY + i * l.rowH;
  return l.mobile ? top + mobileOffset : top + l.rowH / 2;
}

export function Tip({ title, children }: { title: string; children: ReactElement }) {
  return (
    <Tooltip title={title} placement="top" slotProps={{ tooltip: { sx: { fontSize: '0.875rem' } } }}>
      {children}
    </Tooltip>
  );
}

/** Bar from x0 to x1 with a rounded right end. */
export function barPath(x0: number, x1: number, cy: number, h = 16, r = 4) {
  const t = cy - h / 2;
  const e = Math.max(x1, x0 + r);
  return `M${x0},${t} H${e - r} a${r},${r} 0 0 1 ${r},${r} V${t + h - r} a${r},${r} 0 0 1 ${-r},${r} H${x0} Z`;
}
