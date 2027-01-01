import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { PRESENTATION } from '@/data/presentation';
import mstyles from './match.module.css';

const [WIDTH, HEIGHT] = [192, 108];
/** Greys of the static: close to each other, so that the screen never flashes. */
const [DARK, SPREAD] = [34, 90];

/** No signal: static all over the television, a discharge that runs down it and the words in the middle. */
export function TvStatic({ still }: { still: boolean }) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const image = ctx.createImageData(WIDTH, HEIGHT);
    const pixels = new Uint32Array(image.data.buffer);
    let noise = 0x2545f491;
    const draw = () => {
      for (let i = 0; i < pixels.length; i++) {
        noise ^= noise << 13;
        noise ^= noise >>> 17;
        noise ^= noise << 5;
        const grey = DARK + ((noise >>> 8) % SPREAD);
        pixels[i] = 0xff000000 | (grey << 16) | (grey << 8) | grey;
      }
      ctx.putImageData(image, 0, 0);
    };
    draw();
    if (still) return;
    const timer = window.setInterval(draw, 1000 / PRESENTATION.interface.tv.framesPerSecond);
    return () => window.clearInterval(timer);
  }, [still]);
  return (
    <div className={mstyles.static} data-testid="tv-static">
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-hidden="true" />
      <i className={mstyles.discharge} aria-hidden="true" />
      <strong className={mstyles.noSignal} role="status">
        {t('liveMatch.tv.noSignal')}
      </strong>
    </div>
  );
}
