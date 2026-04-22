/**
 * CountryScaleSlider — Horizontal slider to adjust book still size and spacing per region.
 * Left = smaller, right = larger. Semi-transparent when visible.
 */

import styles from './CountryScaleSlider.module.css';

const SLIDER_MIN = 0;
const SLIDER_MAX = 100;
// Value 55 ≈ scale mult 0.99; 0 → 0.25, 100 → 1.6
export function valueToScaleMult(val: number): number {
  const t = (val - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN);
  return 0.25 + 1.35 * t;
}

export function scaleMultToValue(mult: number): number {
  const t = (mult - 0.25) / 1.35;
  return Math.round(SLIDER_MIN + t * (SLIDER_MAX - SLIDER_MIN));
}

interface CountryScaleSliderProps {
  value: number;
  onChange: (value: number) => void;
  opacity: number;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

export function CountryScaleSlider({
  value,
  onChange,
  opacity,
  onMouseEnter,
  onMouseLeave,
}: CountryScaleSliderProps) {
  return (
    <div
      className={styles.wrapper}
      style={{ opacity }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <input
        type="range"
        className={styles.slider}
        min={SLIDER_MIN}
        max={SLIDER_MAX}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}
