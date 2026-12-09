// Copyright © 2026 Rutgers, the State University of New Jersey. All rights reserved except as defined by the Rutgers Non-Commercial License, included with this software.
import type { CSSProperties } from 'react';

/** Tinted tags whose text clears WCAG AA. antd's preset "green", "orange" and "processing" tags sit at 3.0–3.4:1. */
export const GREEN_TAG: CSSProperties = { color: '#0d7354', background: '#f0fff6', borderColor: '#9ce6c3' };
export const BLUE_TAG: CSSProperties = { color: '#0958d9', background: '#e6f4ff', borderColor: '#91caff' };
export const ORANGE_TAG: CSSProperties = { color: '#ad4e00', background: '#fff7e6', borderColor: '#ffd591' };
export const RED_TAG: CSSProperties = { color: '#a8071a', background: '#fff1f0', borderColor: '#ffa39e' };

/** The same four on the dark console, where antd's light tints read as bright chips. */
export const DARK_GREEN_TAG: CSSProperties = {
  color: '#7fdcb8',
  background: 'rgba(34, 190, 132, 0.16)',
  borderColor: 'rgba(34, 190, 132, 0.45)',
};
export const DARK_BLUE_TAG: CSSProperties = {
  color: '#91caff',
  background: 'rgba(22, 119, 255, 0.18)',
  borderColor: 'rgba(22, 119, 255, 0.5)',
};
export const DARK_ORANGE_TAG: CSSProperties = {
  color: '#ffc069',
  background: 'rgba(250, 140, 22, 0.16)',
  borderColor: 'rgba(250, 140, 22, 0.45)',
};
export const DARK_RED_TAG: CSSProperties = {
  color: '#ffa39e',
  background: 'rgba(255, 77, 79, 0.16)',
  borderColor: 'rgba(255, 77, 79, 0.45)',
};
