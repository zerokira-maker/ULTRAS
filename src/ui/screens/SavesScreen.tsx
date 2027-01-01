import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SaveSlotMeta } from '@/save/db';
import { isOldSave } from '@/save/version';
import { ScreenWord } from '../guide/Words';
import { gameStore, useGameActions, useGameStore } from '../store/gameStore';
import { uiStore } from '../uiStore';
import { FocusButton } from '../components/FocusButton';
import { Loading } from '../components/States';
import { ConfirmDialog } from '../components/Dialog';
import { formatDate, formatSeason, formatTimestamp } from '../format';
import { VersionRow } from '../shell/VersionRow';
import { useLanguage } from './shared';
import styles from './screens.module.css';

type Pending =
  | { kind: 'load'; slot: SaveSlotMeta }
  | { kind: 'overwrite'; slot: SaveSlotMeta }
  | { kind: 'delete'; slot: SaveSlotMeta }
  | { kind: 'import'; bytes: Uint8Array };

function downloadBytes(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/gzip' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Works in game (save, overwrite, export) and from the start menu (load, import). */
export function SavesScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const snapshot = useGameStore((s) => s.snapshot);
  const actions = useGameActions();
  const [slots, setSlots] = useState<SaveSlotMeta[] | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const inGame = snapshot !== null;

  const refresh = useCallback(async () => setSlots(await actions.listSaves()), [actions]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const enterGame = () => {
    uiStore.getState().setScreen('home');
    uiStore.getState().setStartView('menu');
  };

  const run = async (p: Pending) => {
    setPending(null);
    setNotice(null);
    if (p.kind === 'load') {
      await actions.load(p.slot.id);
      if (gameStore.getState().errorKey === null) enterGame();
    } else if (p.kind === 'overwrite') {
      if (await actions.save(p.slot.id, p.slot.name)) setNotice('saves.saved');
      await refresh();
    } else if (p.kind === 'delete') {
      if (await actions.deleteSave(p.slot.id)) setNotice('saves.deleted');
      await refresh();
    } else if (await actions.importSave(p.bytes)) {
      enterGame();
    }
  };

  const saveNew = async () => {
    if (!snapshot) return;
    setNotice(null);
    const name = t('saves.defaultName', {
      season: formatSeason(snapshot.season),
      date: formatDate(snapshot.date, language, false),
    });
    if (await actions.save(undefined, name)) setNotice('saves.saved');
    await refresh();
  };

  const exportFile = async () => {
    setNotice(null);
    const bytes = await actions.exportSave();
    if (bytes && snapshot) {
      downloadBytes(bytes, `ultras-${snapshot.date}.ultras.json.gz`);
      setNotice('saves.exported');
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      actions.setError('error.file');
      return;
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
    if (inGame) setPending({ kind: 'import', bytes });
    else await run({ kind: 'import', bytes });
  };

  const dialog = (() => {
    if (!pending) return null;
    const name = pending.kind === 'import' ? '' : pending.slot.name;
    const text = {
      load: ['saves.confirmLoadTitle', 'saves.confirmLoadBody'],
      overwrite: ['saves.confirmOverwriteTitle', 'saves.confirmOverwriteBody'],
      delete: ['saves.confirmDeleteTitle', 'saves.confirmDeleteBody'],
      import: ['saves.confirmImportTitle', 'saves.confirmImportBody'],
    }[pending.kind] as [string, string];
    return (
      <ConfirmDialog
        title={t(text[0])}
        body={t(text[1], { name })}
        danger
        onCancel={() => setPending(null)}
        onConfirm={() => void run(pending)}
      />
    );
  })();

  return (
    <section className={styles.screen} aria-labelledby="saves-title">
      <h1 id="saves-title"><ScreenWord screen="saves" label={t('saves.title')} /></h1>
      <div className={styles.actions}>
        {inGame && (
          <>
            <FocusButton variant="primary" onPress={() => void saveNew()}>
              {t('saves.saveNew')}
            </FocusButton>
            <FocusButton onPress={() => void exportFile()}>{t('saves.export')}</FocusButton>
          </>
        )}
        <FocusButton onPress={() => fileInput.current?.click()}>{t('saves.import')}</FocusButton>
        <input
          ref={fileInput}
          type="file"
          hidden
          data-testid="import-file"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>
      {notice && (
        <p className={styles.notice} role="status">
          {t(notice)}
        </p>
      )}
      {inGame && <VersionRow />}
      {slots === null ? (
        <Loading />
      ) : slots.length === 0 ? (
        <p className={styles.dim}>{t('saves.empty')}</p>
      ) : (
        <ul className={styles.list}>
          {slots.map((slot) => (
            <li key={slot.id} className={styles.row} data-testid="save-slot">
              <div>
                <strong>{slot.autosave ? t('saves.autosave') : slot.name}</strong>
                <div className={styles.dim}>
                  {t('saves.meta', { date: formatDate(slot.gameDate, language, false), season: formatSeason(slot.season) })}
                  {' · '}
                  {t('saves.savedAt', { time: formatTimestamp(slot.savedAt, language) })}
                </div>
                {isOldSave(slot) && <div data-testid="old-save">{t('saves.old')}</div>}
              </div>
              <div className={styles.actions}>
                {!isOldSave(slot) && (
                  <FocusButton onPress={() => (inGame ? setPending({ kind: 'load', slot }) : void run({ kind: 'load', slot }))}>
                    {t('saves.load')}
                  </FocusButton>
                )}
                {inGame && !slot.autosave && (
                  <FocusButton onPress={() => setPending({ kind: 'overwrite', slot })}>{t('saves.overwrite')}</FocusButton>
                )}
                <FocusButton variant="danger" onPress={() => setPending({ kind: 'delete', slot })}>
                  {t('saves.delete')}
                </FocusButton>
              </div>
            </li>
          ))}
        </ul>
      )}
      {dialog}
    </section>
  );
}
