export const MARGIN = 42; // room for coordinate labels
export const VB = 600; // SVG viewBox is VB x VB

// Flip off to disable the placement pop-in animation entirely.
export const ENABLE_STONE_ANIMATION = true;

export const SGF_COLUMN_LETTERS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3.2;

// How far above the touchpoint the placement-preview ghost stone is drawn
// in real screen pixels, independent of zoom
export const PLACEMENT_OFFSET_PX = 46;

export const BOARD_SIZES = [9, 13, 19] as const;
