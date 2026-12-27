// The ten decks. Each has its own paper, inks, lettering and suit shapes.
import { bat, dot, line, path, star } from './svg.ts';
import type { DeckId } from '../../shared/types.ts';
import { ANGLED, BLOCK, PIXEL, ROUND, type SuitShapes } from './suits.ts';

interface Theme {
  name: string;
  paper: string;
  ink: string;
  red: string;
  font: string;
  shapes: SuitShapes;
}

export const THEMES: Record<DeckId, Theme> = {
  classic: {
    name: 'Classic',
    paper: '#fffdf8',
    ink: '#17171a',
    red: '#c4161f',
    font: 'Playfair Display',
    shapes: ROUND,
  },
  deco: {
    name: 'Art deco',
    paper: '#f8efda',
    ink: '#14120f',
    red: '#b3121d',
    font: 'Limelight',
    shapes: ANGLED,
  },
  pixel: {
    name: 'Pixel',
    paper: '#f1f2ee',
    ink: '#111114',
    red: '#e0202b',
    font: 'Silkscreen',
    shapes: PIXEL,
  },
  frontier: {
    name: 'Frontier',
    paper: '#ecd8ae',
    ink: '#231509',
    red: '#a81c12',
    font: 'Rye',
    shapes: ROUND,
  },
  cathedral: {
    name: 'Cathedral',
    paper: '#f4ead3',
    ink: '#121016',
    red: '#a50f22',
    font: 'Metamorphous',
    shapes: ROUND,
  },
  modern: {
    name: 'Modern',
    paper: '#ffffff',
    ink: '#0b0b0c',
    red: '#ee1c25',
    font: 'Josefin Sans',
    shapes: BLOCK,
  },
  nautical: {
    name: 'Nautical',
    paper: '#f4f7f5',
    ink: '#10181d',
    red: '#cc2229',
    font: 'Stardos Stencil',
    shapes: ROUND,
  },
  celestial: {
    name: 'Celestial',
    paper: '#efedf4',
    ink: '#131120',
    red: '#bb1738',
    font: 'Cormorant Upright',
    shapes: ROUND,
  },
  botanical: {
    name: 'Botanical',
    paper: '#fbf5e6',
    ink: '#1a1c17',
    red: '#b8202c',
    font: 'Almendra',
    shapes: ROUND,
  },
  haunted: {
    name: 'Haunted',
    paper: '#e4e0d6',
    ink: '#16131a',
    red: '#b01018',
    font: 'Creepster',
    shapes: ROUND,
  },
};

// Details cut out of the suit shapes, in the colour of the paper.
export const CUTS: Partial<Record<DeckId, (paper: string) => string>> = {
  deco: (p) => line('M0 -5L0 4', p, 1.5) + line('M-3.4 -3L0 1.5L3.4 -3', p, 1.1),
  frontier: (p) => path(star(0, -0.4, 3.4), p),
  cathedral: (p) => line('M0 -6L0 5M-4.5 -.5L4.5 -.5', p, 1.2) + dot(0, -0.5, 1.7, p),
  nautical: (p) =>
    line('M-6 -1.4Q-4 -3.4 -2 -1.4T2 -1.4T6 -1.4M-4.6 2.2Q-3 .4 -1.4 2.2T1.8 2.2T4.6 2.2', p, 1.2),
  celestial: (p) => path('M2.6 -4.4A4.4 4.4 0 1 0 2.6 4A3.6 3.6 0 1 1 2.6 -4.4Z', p),
  botanical: (p) =>
    line('M0 -6L0 6M0 -2.5L-3.4 -4.6M0 -2.5L3.4 -4.6M0 1.4L-3.6 -.8M0 1.4L3.6 -.8', p, 0.95),
  haunted: (p) => bat(0, 0, 0.42, p),
};
