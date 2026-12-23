// The knight: KnightArc's mark.
export const KNIGHT_PATH = 'M28 90h48v-7h-4c-1-12-4-20-8-27 7 1 13 4 17 9l6-6c-1-17-12-33-29-38l-3-9-6 8c-8 3-15 9-19 17l-9 14c-2 4 1 8 5 7l6-2 4-5c4 1 9-1 12-4-1 10-6 18-10 26-1 3-2 6-2 10H28z';

export const Knight = ({ size = 40, ink = '#ecebd2', eye = '#14301f', className = '' }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
    <path d={KNIGHT_PATH} fill={ink} />
    <circle cx="45" cy="34" r="2.6" fill={eye} />
  </svg>
);

