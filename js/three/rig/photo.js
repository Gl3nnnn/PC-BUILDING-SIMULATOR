// Photo mode looks and export sizes.
//
// Photo mode used to be a single switch: the desk disappeared and the
// background went flat grey. That is one look, and it is the wrong one for a
// dark build and a white build alike. These presets are the three shots a
// product page actually uses, plus the sizes a person can post.

export const PHOTO_PRESETS = [
  {
    id: 'clean',
    label: 'Clean',
    description: 'Flat studio backdrop, desk hidden',
    background: 0x101418,
    // A backdrop this dark would swallow a black case, so the exposure is
    // lifted a little and the floor fades out instead of ending in a hard line.
    exposure: 1.24,
    platform: false,
  },
  {
    id: 'studio',
    label: 'Studio',
    description: 'Light sweep with the desk kept for a grounded look',
    background: 0x2a3240,
    exposure: 1.12,
    platform: true,
  },
  {
    id: 'dark',
    label: 'Dark',
    description: 'Deep backdrop for RGB builds, desk hidden',
    background: 0x05070a,
    exposure: 1.34,
    platform: false,
  },
];

const BY_ID = new Map(PHOTO_PRESETS.map((preset) => [preset.id, preset]));

// Unknown or missing names fall back to the first preset rather than throwing:
// an old saved setting must never stop the 3D view from opening.
export function resolvePhotoPreset(name) {
  return BY_ID.get(name) || PHOTO_PRESETS[0];
}

// The next look after this one, wrapping back to the start.
export function nextPhotoPreset(name) {
  const index = PHOTO_PRESETS.findIndex((preset) => preset.id === resolvePhotoPreset(name).id);
  return PHOTO_PRESETS[(index + 1) % PHOTO_PRESETS.length];
}

// Export sizes. The width is what the person asked for; the height follows the
// canvas so the shot is never stretched, which a fixed 3840x2160 would do to a
// tall panel.
export const PHOTO_SIZES = [
  { id: 'screen', label: 'Screen size', width: 0 },
  { id: 'hd', label: 'Full HD', width: 1920 },
  { id: 'uhd', label: '4K', width: 3840 },
];

// Work out the real pixel size of an export: the requested width, capped at
// what a canvas can hold, with the height scaled to keep the aspect ratio.
export function photoSize(sizeId, aspect, fallbackWidth) {
  const size = PHOTO_SIZES.find((entry) => entry.id === sizeId) || PHOTO_SIZES[0];
  const ratio = Number(aspect) > 0 ? Number(aspect) : 16 / 9;
  const requested = size.width > 0 ? size.width : Math.round(Number(fallbackWidth) || 1280);
  // Browsers refuse a canvas wider or taller than roughly this, and a very wide
  // request on a short panel could overflow the height instead.
  const MAX = 4096;
  let width = Math.min(MAX, Math.max(320, Math.round(requested)));
  let height = Math.round(width / ratio);
  if (height > MAX) {
    height = MAX;
    width = Math.round(height * ratio);
  }
  return { width, height, label: size.label };
}
