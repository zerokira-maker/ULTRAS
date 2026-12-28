import { bandOf, type BandScale } from './bands';
import styles from './ui.module.css';

/** A value on the colour of its band. The number is always there: the colour is a second cue. */
export function Tone({ value, scale = 'percent', text }: { value: number; scale?: BandScale; text?: string }) {
  return <span className={`${styles.tone} ${styles[`band-${bandOf(value, scale)}`]}`}>{text ?? value}</span>;
}
