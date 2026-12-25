import { useTranslation } from 'react-i18next';
import { doesFocusableExist, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import type { MediaView } from '@/sim/media/views';
import { FocusButton } from '../../components/FocusButton';
import { uiStore } from '../../uiStore';
import { crisisAnswer, subjectFocusKey } from './logic';
import { useBlockText } from './Parts';
import cstyles from '../curva/curva.module.css';
import mstyles from './media.module.css';

function openStatement(): void {
  uiStore.setState((s) => ({ media: { ...s.media, tab: 'statements', subject: 'crisis' } }));
  // Once the tab is on the screen.
  window.setTimeout(() => {
    const key = subjectFocusKey('crisis');
    if (doesFocusableExist(key)) void setFocus(key);
  }, 0);
}

/** A communications crisis, above every tab as long as it lasts. */
export function CrisisBanner({ view }: { view: MediaView }) {
  const { t } = useTranslation();
  const blockText = useBlockText();
  if (!view.crisis) return null;
  const { since, until, fromPost } = view.crisis;
  const answer = crisisAnswer(view.statements);
  return (
    <div className={mstyles.crisis} role="status" data-testid="media-crisis">
      <div className={mstyles.crisisText}>
        <p>
          <strong>{t('mediaUi.crisis.title', { date: since })}</strong>{' '}
          {t(fromPost ? 'mediaUi.crisis.fromPost' : 'mediaUi.crisis.fromOutside')}
        </p>
        <p className={cstyles.small}>{t('mediaUi.crisis.until', { date: until })}</p>
        {answer.blockedKey && <p className={cstyles.sub}>{blockText(answer.blockedKey, answer.opensOn)}</p>}
      </div>
      {answer.open && (
        <FocusButton focusKey="media-crisis-answer" variant="primary" onPress={openStatement}>
          {t('mediaUi.crisis.answer')}
        </FocusButton>
      )}
    </div>
  );
}
