import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getCurrentFocusKey, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { PRESENTATION } from '@/data/presentation';
import type { Side } from '@/sim/football/liveTypes';
import type { ClubRef } from '@/sim/football/views';
import { attackingRight, looksLike, ringOf, shirts } from '@/render/pitch';
import { ShotPainter, type Look } from '@/render/shotCanvas';
import { keeperShirts, PitchPainter, type Colours } from '@/render/pitchCanvas';
import { governorOf } from '@/render/quality';
import type { StagePerson } from '@/sim/football/stageView';
import { headOf } from '../../art/head';
import { FocusButton } from '../../components/FocusButton';
import { usePrefs } from '../../prefs';
import { clockOf, signOf } from './logic';
import type { MatchPlayback } from './useMatchPlayback';
import { TvStatic } from './TvStatic';
import mstyles from './match.module.css';

/** The word over the pitch for what has just happened: what a sound says is always written too. */
interface Sign {
  id: number;
  name: string;
  side: Side;
  until: number;
}

/** Skin and hair as in his face; somebody the game does not know has one of his own all the same. */
function lookOf(body: { side: Side; number: number; id: string | null }, person: StagePerson | undefined): Look {
  const { skin, hair, cut, bald } = headOf({
    id: body.id ?? `${body.side}:${body.number}`,
    age: person?.age ?? 25,
    gender: 'm',
    nationality: person?.nationality,
  });
  return { skin, hair, long: cut === 'long', bald: bald > 0.75 };
}

const SKIP = 'skip-shot';
/** Straight to the end of the shot. The focus is on it while it is there, then it goes back to where it was. */
function SkipButton({ paused, onPress }: { paused: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const before = getCurrentFocusKey();
    return () => {
      const now = getCurrentFocusKey();
      if (before && before !== SKIP && (!now || now === SKIP)) window.setTimeout(() => void setFocus(before));
    };
  }, []);
  useEffect(() => {
    if (!paused) void setFocus(SKIP);
  }, [paused]);
  return (
    <FocusButton focusKey={SKIP} className={mstyles.skip} onPress={onPress} data-testid="skip-shot">
      {t('liveMatch.skipShot')}
    </FocusButton>
  );
}

/** The match on the 2D pitch, with the two stands beside it. */
export function PitchView({ playback, home, away, followedSide, tv, lost, jolts }: {
  playback: MatchPlayback;
  home: ClubRef;
  away: ClubRef;
  followedSide: Side;
  /** He is not at the stadium: the same picture, on a television. */
  tv: boolean;
  /** The television has no signal: the match goes on under the static. */
  lost: boolean;
  /** Times he took it out on the television: it shakes at each. */
  jolts: number;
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
    const shots = new ShotPainter(el, colours, lookOf);
    let seen = false;
    let blend = 1;
    /** Still pictures: the word belongs to the picture about to be drawn. */
    let fresh = false;
    const say = (next: Sign | null) => {
      if (next !== shown.current) setSign((shown.current = next));
    };
    const draw = () => (show.frozen ? shots.draw(show, governor.level) : painter.draw(show, blend, show.right, governor.level));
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
        // A new picture: what was written on the one before does not belong to it.
        if (show.frozen && !seen) say(null);
        seen = show.frozen;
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
    <div className={`${mstyles.pitch} ${tv ? mstyles.tv : ''}`} data-testid="pitch" data-tv={tv || undefined}>
      <div className={`${mstyles.stage} ${tv && jolts > 0 ? mstyles[`jolt${jolts % 2}`] : ''}`}>
        <canvas ref={canvas} role="img" aria-label={t('liveMatch.pitchLabel', { right: toRight.name, left: toLeft.name })} />
        {sign && (
          // The chronicle says it to who does not see the pitch.
          <p
            key={sign.id}
            className={`${mstyles.sign} ${sign.name === 'goal' ? mstyles.signGoal : ''} ${still ? '' : mstyles.signIn} ${playback.shooting ? mstyles.signAside : ''}`}
            aria-hidden="true"
            data-testid="sign"
          >
            {t(`liveMatch.sign.${sign.name}`)} · {(sign.side === 'home' ? home : away).shortName}
          </p>
        )}
        {lost && <TvStatic still={still} />}
        {playback.shooting && !lost && <SkipButton paused={state.paused} onPress={playback.skipShot} />}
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
