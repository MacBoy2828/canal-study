import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { getSettings, setArchiveAfterCorrect as saveArchiveAfterCorrect } from '@/src/db/settings';

/** @deprecated Prefer useDecks for display limit + active deck */
export function useSettings() {
  const db = useSQLiteContext();
  const [archiveAfterCorrect, setArchiveAfterCorrectState] = useState(10);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const settings = await getSettings(db);
      setArchiveAfterCorrectState(settings.archiveAfterCorrect);
    } finally {
      setLoading(false);
    }
  }, [db]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const setArchiveAfterCorrect = useCallback(
    async (value: number) => {
      await saveArchiveAfterCorrect(db, value);
      setArchiveAfterCorrectState(Math.max(1, Math.min(100, Math.round(value))));
    },
    [db]
  );

  return { archiveAfterCorrect, setArchiveAfterCorrect, loading, refresh };
}
