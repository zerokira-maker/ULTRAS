import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PRESENTATION } from '@/data/presentation';
import type { Side } from '@/sim/football/liveTypes';
import type { ClubRef } from '@/sim/football/views';
import { attackingRight, looksLike, ringOf, shirts } from '@/render/pitch';
import { keeperShirts, PitchPainter, type Colours } from '@/render/pitchCanvas';
import { governorOf } from '@/render/quality';
import { usePrefs } from '../../prefs';
import { clockOf, signOf } from './logic';
import type { MatchPlayback } from './useMatchPlayback';
import mstyles from './match.module.css';

/** The word over the pitch for what has just happened: what a sound says is always written too. */
interface Sign {
  id: number;
  name: string;
  side: Side;
  until: number;
}

/** The match on the 2D pitch, with the two stands beside it. */
export function PitchView({ playback, home, away, followedSide }: {
  playback: MatchPlayback;
  home: ClubRef;
  away: ClubRef;
  followedSide: Side;
}) {
  const { t } = useTranslation();
  const { show, state, listener, still } = playback;
  const quality = usePrefs((s) => s.quality);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [sign, setSign] = useState<Sign | null>(null);
  const shown = useRef<Sign | null>(null);
  // By value: every answer of the worker brings new arrays, and new colours mean drawing everything again.
  const [home1, home2] = home.colors;
  const [away1, away2] = away.colors;
  const colours = useMemo(() => {
    const clubs: Colours['clubs'] = { home: [home1, home2], away: [away1, away2] };
    const kit = shirts(clubs.home, clubs.away);
    return { shirts: kit, keepers: keeperShirts(kit, looksLike), clubs };
  }, [home1, home2, away1, away2]);
  const { matchId } = playback.centre;
  const governor = useMemo(() => governorOf(matchId, PRESENTATION.quality, quality), [matchId, quality]);

  // The ends change when the picture does, a moment before the text says it.
  const [cut, setCut] = useState(0);
  const right = useMemo(
    () => show?.right ?? attackingRight(clockOf(state.shown).period, followedSide),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [show, cut, followedSide],
  );
  const [toRight, toLeft] = right === 'home' ? [home, away] : [away, home];
  const left: Side = right === 'home' ? 'away' : 'home';

  useEffect(() => {
    const el = canvas.current;
    if (!el || !show) return;
    const painter = new PitchPainter(el, colours);
    let blend = 1;
    /** Still pictures: the word belongs to the picture about to be drawn. */
    let fresh = false;
    const say = (next: Sign | null) => {
      if (next !== shown.current) setSign((shown.current = next));
    };
    const draw = () => painter.draw(show, blend, show.right, governor.level);
    painter.resize();
    draw();
    const observer = new ResizeObserver(() => {
      if (painter.resize()) draw();
    });
    observer.observe(el);
    listener.current = {
      frame(at, gap, idle) {
        if (idle) return governor.calibrate(gap);
        if (!still) governor.frame(gap);
        blend = at;
        draw();
        if (still ? !fresh : shown.current && show.stage.now > shown.current.until) say(null);
        fresh = false;
      },
      cue(cue) {
        if (cue.kind === 'cut') {
          setCut((n) => n + 1);
          say(null);
        }
        const what = signOf(cue);
        if (!what) return;
        fresh = true;
        say({ ...what, id: show.stage.now, until: show.stage.now + show.stage.cfg.ticks.label });
      },
    };
    return () => {
      listener.current = null;
      observer.disconnect();
    };
  }, [show, colours, governor, listener, still]);

  return (
    <div className={mstyles.pitch} data-testid="pitch">
      <div className={mstyles.stage}>
        <canvas ref={canvas} role="img" aria-label={t('liveMatch.pitchLabel', { right: toRight.name, left: toLeft.name })} />
        {sign && (
          // The chronicle says it to who does not see the pitch.
          <p
            key={sign.id}
            className={`${mstyles.sign} ${sign.name === 'goal' ? mstyles.signGoal : ''} ${still ? '' : mstyles.signIn}`}
            aria-hidden="true"
            data-testid="sign"
          >
            {t(`liveMatch.sign.${sign.name}`)} · {(sign.side === 'home' ? home : away).shortName}
          </p>
        )}
      </div>
      <div className={mstyles.pitchLegend} aria-hidden="true">
        <span>
          <i style={{ background: colours.shirts[right], borderColor: ringOf(colours.shirts[right]) }} /> {toRight.shortName} →
        </span>
        <span>
          ← {toLeft.shortName} <i style={{ background: colours.shirts[left], borderColor: ringOf(colours.shirts[left]) }} />
        </span>
      </div>
    </div>
  );
}
