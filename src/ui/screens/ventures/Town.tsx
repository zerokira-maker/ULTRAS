import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { doesFocusableExist, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { ActiveVentureView, VentureMoveView, VenturePersonView } from '@/sim/ventures/views';
import { Icon, type IconName } from '../../art/icons';
import { PersonFace } from '../../art/PersonFace';
import { FocusButton } from '../../components/FocusButton';
import { FocusRegion } from '../../components/FocusRegion';
import { formatCurrency, formatList } from '../../format';
import { useLanguage } from '../shared';
import { MODE_ICON, movesAt, targetOf, type Target } from './logic';
import { MapArt } from './MapArt';
import { Needs, Risk, Told, useSay, type Play } from './Parts';
import styles from '../screens.module.css';
import vstyles from './ventures.module.css';

const facePerson = (p: VenturePersonView) => ({ id: `venture:${p.id}`, name: p.name, age: p.age, gender: p.gender });
const moveKey = (id: string) => `venture-move-${id}`;

function Move({ move: m, people, onPress }: { move: VentureMoveView; people: readonly VenturePersonView[]; onPress: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const say = useSay();
  const who = people.find((p) => p.id === m.person);
  return (
    <li>
      <FocusButton
        focusKey={moveKey(m.id)}
        className={vstyles.move}
        data-testid="venture-move"
        data-move={m.id}
        aria-disabled={m.blocked !== null || undefined}
        onPress={() => {
          if (!m.blocked) onPress();
        }}
      >
        <strong>{say(m.title)}</strong>
        <span className={vstyles.chips}>
          <span>
            <Icon name={MODE_ICON[m.mode]} size={16} />
            {t(`ventureUi.mode.${m.mode}`)}
          </span>
          <Risk risk={m.risk} />
          <span>{t('ventureUi.cost', { count: m.evenings })}</span>
          {m.money > 0 && <span>{formatCurrency(m.money, language)}</span>}
          {who && <span>{t('ventureUi.withPerson', { name: who.name })}</span>}
        </span>
        <Needs needs={m.needs} label={t('ventureUi.needs')} />
        {m.failed && <span className={vstyles.small}>{t('ventureUi.failed')}</span>}
        {m.blocked && <span className={vstyles.why}>{t(`error.venture.${m.blocked}`)}</span>}
      </FocusButton>
    </li>
  );
}

function Person({ person: p, selected, onPress }: { person: VenturePersonView; selected: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const say = useSay();
  return (
    <li>
      <FocusButton
        focusKey={`venture-person-${p.id}`}
        className={vstyles.person}
        selected={selected}
        aria-pressed={selected}
        data-testid="venture-person"
        data-foe={p.foe || undefined}
        data-open={p.open}
        onPress={onPress}
      >
        <PersonFace person={facePerson(p)} size={44} clubId={p.clubId} />
        <span className={vstyles.lines}>
          <strong>{p.name}</strong>
          <small>{p.foe ? `${t('ventureUi.foe')}. ${say(p.role)}` : say(p.role)}</small>
        </span>
        {p.open > 0 && (
          <span className={vstyles.count} aria-label={t('ventureUi.open', { count: p.open })}>
            {p.open}
          </span>
        )}
      </FocusButton>
    </li>
  );
}

/** What he sees of the place or of the person chosen. */
function About({ v, at }: { v: ActiveVentureView; at: Target }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const say = useSay();
  const person = at.kind === 'person' ? v.people.find((p) => p.id === at.id) : undefined;
  const place = v.places.find((p) => p.id === (person?.place ?? at.id));
  if (person) {
    return (
      <>
        <div className={vstyles.who}>
          <PersonFace person={facePerson(person)} size={72} clubId={person.clubId} />
          <div>
            <h2>{person.name}</h2>
            <span className={styles.dim}>{say(person.role)}</span>
            <br />
            {place && <span className={vstyles.small}>{t('ventureUi.findAt', { place: say(place.name) })}</span>}
          </div>
        </div>
        <p>{say(person.about)}</p>
        <h3>{t('ventureUi.knownFacts')}</h3>
        {person.facts.length === 0 ? (
          <p className={styles.dim}>{t('ventureUi.noFacts')}</p>
        ) : (
          <ul>
            {person.facts.map((f) => (
              <li key={f.key}>{say(f)}</li>
            ))}
          </ul>
        )}
      </>
    );
  }
  if (!place) return null;
  const here = v.people.filter((p) => p.place === place.id).map((p) => p.name);
  return (
    <>
      <h2>
        <Icon name={place.icon as IconName} inline /> {say(place.name)}
      </h2>
      <p>{say(place.about)}</p>
      {here.length > 0 && <p className={styles.dim}>{t('ventureUi.here', { names: formatList(here, language) })}</p>}
    </>
  );
}

/** Around town: the map, the people, and what can be done with the evenings of the week. */
export function Town({ v, play }: { v: ActiveVentureView; play: Play }) {
  const { t } = useTranslation();
  const say = useSay();
  const [chosen, setChosen] = useState<Target | null>(null);
  const at = targetOf(v, chosen);
  const moves = at ? movesAt(v.moves, at) : [];
  const last = v.log[0];
  const is = (kind: Target['kind'], id: string) => at?.kind === kind && at.id === id;
  // Pressed once more, it leads to its first move: a controller need not cross the map.
  const choose = (next: Target) => {
    const first = moves[0] && moveKey(moves[0].id);
    if (is(next.kind, next.id) && first && doesFocusableExist(first)) void setFocus(first);
    else setChosen(next);
  };
  return (
    <div className={vstyles.columns}>
      <FocusRegion focusKey="venture-town" className={vstyles.wide}>
        <div className={vstyles.map} role="group" aria-label={t('ventureUi.map')}>
          <MapArt seed={v.id} className={vstyles.mapArt} />
          {v.places.map((p) => (
            <FocusButton
              key={p.id}
              focusKey={`venture-place-${p.id}`}
              className={vstyles.place}
              style={{ '--x': `${p.x}%`, '--y': `${p.y}%` } as CSSProperties}
              aria-pressed={is('place', p.id)}
              data-testid="venture-place"
              data-open={p.open}
              onPress={() => choose({ kind: 'place', id: p.id })}
            >
              <Icon name={p.icon as IconName} size={18} />
              {say(p.name)}
              {p.open > 0 && (
                <span className={vstyles.count} aria-label={t('ventureUi.open', { count: p.open })}>
                  {p.open}
                </span>
              )}
            </FocusButton>
          ))}
        </div>
        <section className={styles.panel} aria-labelledby="venture-people">
          <h2 id="venture-people">{t('ventureUi.people')}</h2>
          <ul className={vstyles.people}>
            {v.people.map((p) => (
              <Person key={p.id} person={p} selected={is('person', p.id)} onPress={() => choose({ kind: 'person', id: p.id })} />
            ))}
          </ul>
        </section>
      </FocusRegion>
      <FocusRegion focusKey="venture-detail" className={vstyles.side}>
        {last && (
          <Told good={last.kind === 'plan' ? false : last.good} testId="venture-told">
            <strong>{t(`ventureUi.told.${last.kind}`)}</strong>
            {last.title && <span className={vstyles.small}>{say(last.title)}</span>}
            <p>{say(last.text)}</p>
          </Told>
        )}
        {at && (
          <section className={styles.panel}>
            <About v={v} at={at} />
            <h3>{t('ventureUi.moves')}</h3>
            {v.evenings.left === 0 && <p className={styles.notice}>{t('ventureUi.eveningsOver')}</p>}
            {moves.length === 0 ? (
              <p className={styles.dim}>{t('ventureUi.noMoves')}</p>
            ) : (
              <ul className={vstyles.moves}>
                {moves.map((m) => (
                  <Move key={m.id} move={m} people={v.people} onPress={() => play({ type: 'ventureMove', moveId: m.id })} />
                ))}
              </ul>
            )}
          </section>
        )}
      </FocusRegion>
    </div>
  );
}
