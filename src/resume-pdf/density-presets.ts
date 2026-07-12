export interface DensityPreset {
  margin: number;
  nameSize: number;
  contactSize: number;
  sectionSize: number;
  entryTitleSize: number;
  metaSize: number;
  bodySize: number;
  sectionGap: number; // moveDown() before a section heading
  entryGap: number; // moveDown() after an entry's bullets
  bulletGap: number; // moveDown() between bullets
}

// Tried in order (spacious -> compact) until the render fits on 2 pages.
// The last preset is the readability floor for font/margin (~7.5pt is about
// as small as a resume gets while still being legibly printable). If even
// that doesn't fit, line spacing is squeezed further — see
// SPACING_SQUEEZE_FACTORS below — since that's explicitly the last lever to
// pull, tried only once font/margin options are exhausted.
export const DENSITY_PRESETS: DensityPreset[] = [
  { margin: 50, nameSize: 20, contactSize: 9.5, sectionSize: 11.5, entryTitleSize: 10.5, metaSize: 9, bodySize: 9.5, sectionGap: 1, entryGap: 0.35, bulletGap: 0.15 },
  { margin: 42, nameSize: 18, contactSize: 9, sectionSize: 10.5, entryTitleSize: 10, metaSize: 8.5, bodySize: 9, sectionGap: 0.75, entryGap: 0.3, bulletGap: 0.12 },
  { margin: 36, nameSize: 16, contactSize: 8.5, sectionSize: 10, entryTitleSize: 9.5, metaSize: 8, bodySize: 8.5, sectionGap: 0.6, entryGap: 0.25, bulletGap: 0.08 },
  { margin: 28, nameSize: 15, contactSize: 8, sectionSize: 9.5, entryTitleSize: 9, metaSize: 8, bodySize: 8, sectionGap: 0.45, entryGap: 0.18, bulletGap: 0.05 },
  { margin: 24, nameSize: 14, contactSize: 7.5, sectionSize: 9, entryTitleSize: 8.5, metaSize: 7.5, bodySize: 7.5, sectionGap: 0.35, entryGap: 0.15, bulletGap: 0.04 },
];

// Last-resort squeeze applied to the densest preset's line-spacing values
// (not font size or margins, which stay at their readability floor).
export const SPACING_SQUEEZE_FACTORS = [0.7, 0.5, 0.35, 0.2];

export function scaleSpacing(preset: DensityPreset, factor: number): DensityPreset {
  return {
    ...preset,
    sectionGap: preset.sectionGap * factor,
    entryGap: preset.entryGap * factor,
    bulletGap: preset.bulletGap * factor,
  };
}
