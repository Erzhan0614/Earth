/**
 * LabelFilterPanel — Performance control for globe labels.
 * Bottom-left, horizontal, lightweight. Toggle which label layers render.
 */

import styles from './LabelFilterPanel.module.css';

interface LabelFilterPanelProps {
  showContinents: boolean;
  showCountries: boolean;
  showCities: boolean;
  onContinentsChange: (v: boolean) => void;
  onCountriesChange: (v: boolean) => void;
  onCitiesChange: (v: boolean) => void;
}

export function LabelFilterPanel({
  showContinents,
  showCountries,
  showCities,
  onContinentsChange,
  onCountriesChange,
  onCitiesChange,
}: LabelFilterPanelProps) {
  return (
    <aside className={styles.row}>
      <label className={styles.checkbox}>
        <input
          type="checkbox"
          checked={showContinents}
          onChange={(e) => onContinentsChange(e.target.checked)}
          tabIndex={0}
          aria-label="Toggle Continents labels"
        />
        <span className={styles.box} />
        <span>Continents</span>
      </label>
      <label className={styles.checkbox}>
        <input
          type="checkbox"
          checked={showCountries}
          onChange={(e) => onCountriesChange(e.target.checked)}
          aria-label="Toggle Countries labels"
        />
        <span className={styles.box} />
        <span>Countries</span>
      </label>
      <label className={styles.checkbox}>
        <input
          type="checkbox"
          checked={showCities}
          onChange={(e) => onCitiesChange(e.target.checked)}
          aria-label="Toggle Cities labels"
        />
        <span className={styles.box} />
        <span>Cities</span>
      </label>
    </aside>
  );
}
