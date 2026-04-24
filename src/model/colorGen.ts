// ── HSL ↔ RGB ─────────────────────────────────────────────────────────────────

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  s /= 100; l /= 100
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)]
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')
}

// ── WCAG luminance ────────────────────────────────────────────────────────────

function relativeLuminance(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/**
 * Find the highest HSL lightness (≤ maxL, stepping down by 1) where the
 * fill color achieves ≥ minContrast against white.  This ensures vivid
 * colors — it takes what the hue/saturation allow and only goes darker
 * when the hue is inherently bright (yellows, limes, etc.).
 */
function maxLightForWhite(h: number, s: number, maxL = 55, minContrast = 4.5): number {
  for (let l = maxL; l >= 15; l--) {
    const [r, g, b] = hslToRgb(h, s, l)
    if (1.05 / (relativeLuminance(r, g, b) + 0.05) >= minContrast) return l
  }
  return 15
}

// ── Hue sampling ──────────────────────────────────────────────────────────────

/**
 * Pick a random hue that is at least `minDist` degrees away from `prev`
 * (measured as the shorter arc on the circle).  Falls back to the opposite
 * hue after 20 failed attempts.
 */
function pickHue(prev: number | null, minDist = 60): number {
  if (prev === null) return Math.random() * 360
  for (let i = 0; i < 20; i++) {
    const h = Math.random() * 360
    const arc = Math.min(Math.abs(h - prev), 360 - Math.abs(h - prev))
    if (arc >= minDist) return h
  }
  return (prev + 180) % 360  // fallback: opposite hue
}

// ── Module state ──────────────────────────────────────────────────────────────

let _prevVividHue: number | null = null

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Generate a hex fill color for a new activity.
 *
 * Each vivid color is placed randomly on the wheel but at least 60° from
 * the previous vivid hue, so successive colors never share a hue family.
 * Lightness is pushed as high as possible while still guaranteeing ≥ 4.5:1
 * contrast with white text — this naturally produces darker values for
 * inherently bright hues (yellow, lime) and lighter ones for dark hues
 * (blue, indigo).
 *
 * ~15 % of calls produce a muted slate-gray or earthy brown instead,
 * broadening the patchwork palette.
 */
export function nextActivityColor(): string {
  if (Math.random() < 0.15) {
    return Math.random() < 0.5 ? generateGray() : generateBrown()
  }
  return generateVivid()
}

/** All generated colors guarantee ≥ 4.5:1 against white. */
export function textOnFill(_hex: string): string {
  return '#ffffff'
}

// ── Generators ────────────────────────────────────────────────────────────────

function generateVivid(): string {
  const h = pickHue(_prevVividHue, 60)
  _prevVividHue = h

  const s = 70 + Math.random() * 15         // 70–85 % — vivid, not neon
  const l = maxLightForWhite(h, s)           // as light as white-text contrast allows

  const [r, g, b] = hslToRgb(h, s, l)
  return rgbToHex(r, g, b)
}

function generateGray(): string {
  const h = 200 + Math.random() * 40        // 200–240°: cool slate tint
  const s = Math.random() * 8               // 0–8 %: near-achromatic
  const l = maxLightForWhite(h, s)

  const [r, g, b] = hslToRgb(h, s, l)
  return rgbToHex(r, g, b)
}

function generateBrown(): string {
  const h = 22 + Math.random() * 18         // 22–40°: warm earthy range
  const s = 45 + Math.random() * 20         // 45–65 %
  const l = maxLightForWhite(h, s)

  const [r, g, b] = hslToRgb(h, s, l)
  return rgbToHex(r, g, b)
}
