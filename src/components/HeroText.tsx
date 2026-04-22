/**
 * HeroText — "Here is your Books" opening phrase.
 * Cinematic, tranquil. Fades or minimizes as user interacts (optional).
 */

import { useState, useEffect } from 'react';
import styles from './HeroText.module.css';

export function HeroText() {
  const [visible, setVisible] = useState(true);

  // Fade out after a delay or on first interaction
  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), 4000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className={`${styles.hero} ${visible ? styles.visible : styles.hidden}`}>
      <p className={styles.phrase}>Here is your Books</p>
    </div>
  );
}
