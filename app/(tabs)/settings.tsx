import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Switch, Text, TextInput, View } from 'react-native';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { useSQLiteContext } from 'expo-sqlite';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import {
  exportCsv,
  exportJson,
  importText,
  pickImportFile,
  type ImportResult,
} from '@/src/backup/backup';
import { deckKey } from '@/src/backup/format';
import { BrandHeader } from '@/src/components/BrandHeader';
import { PairRow } from '@/src/components/PairRow';
import { PressableScale } from '@/src/components/PressableScale';
import { useTabBarSpace } from '@/src/components/FloatingTabBar';
import { ScreenBackground } from '@/src/components/ScreenBackground';
import { Surface } from '@/src/components/Surface';
import { Toast, useToast } from '@/src/components/Toast';
import { deckLabel } from '@/src/db/decks';
import type { NewDeck } from '@/src/db/types';
import {
  ARCHIVE_AFTER_CORRECT_MAX,
  ARCHIVE_AFTER_CORRECT_MIN,
  parseArchiveAfterCorrectInput,
} from '@/src/db/settings';
import { useDecks } from '@/src/hooks/useDecks';
import { useStudyReminder } from '@/src/hooks/useStudyReminder';
import { openExactAlarmSettings } from '@/src/reminders/studyReminder';
import { DAILY_GOAL_MAX, DAILY_GOAL_MIN, DAILY_GOAL_STEP } from '@/src/study/dailyGoal';
import { GROUP_PERCENT_OPTIONS, MIN_GROUP_SIZE } from '@/src/study/learningQueue';
import { fonts, radius, shadows, spacing, themedStyles, useTheme, THEME_MODES, type ThemeMode } from '@/src/theme';
import {
  clampModeWeight,
  modeShares,
  MODE_WEIGHT_MAX,
  STUDY_FORMATS,
  type StudyFormat,
} from '@/src/study/studyFormat';
import { useUpdate } from '@/src/updates/UpdateProvider';

/** Space kept between the focused field and the top of the keyboard. */
const KEYBOARD_GAP = 24;

const MODE_LABELS: Record<StudyFormat, string> = {
  flashcard: 'Flashcard',
  choice: 'Multiple choice',
  typed: 'Type the answer',
};

const THEME_LABELS: Record<ThemeMode, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

const GITHUB_REPO_URL = 'https://github.com/MacBoy2828/canal-study';

export default function SettingsScreen() {
  const styles = useStyles();
  const tabSpace = useTabBarSpace();
  const { colors } = useTheme();
  const {
    decks,
    activeDeck,
    archiveAfterCorrect,
    create,
    update,
    remove,
    select,
    setArchiveAfterCorrect,
    refresh: refreshDecks,
    modeWeights,
    setModeWeights,
    dailyGoal,
    setDailyGoal,
    learningGroupPercent,
    setLearningGroupPercent,
  } = useDecks();
  const theme = useTheme();
  const shares = modeShares(modeWeights);
  const enabledModes = STUDY_FORMATS.filter((f) => modeWeights[f] > 0).length;
  const changeModeWeight = (format: StudyFormat, delta: number) => {
    void setModeWeights({
      ...modeWeights,
      [format]: clampModeWeight(modeWeights[format] + delta),
    });
  };
  const db = useSQLiteContext();
  const [backupBusy, setBackupBusy] = useState(false);
  const { checkForUpdate, localVersion, status } = useUpdate();
  const reminder = useStudyReminder();
  const [limitValue, setLimitValue] = useState(String(archiveAfterCorrect));
  const [sourceLanguage, setSourceLanguage] = useState('');
  const [destinationLanguage, setDestinationLanguage] = useState('');
  const toast = useToast();
  const setToast = toast.show;
  const [limitSaved, setLimitSaved] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [draftTime, setDraftTime] = useState<Date | null>(null);

  const buildNumber =
    Application.nativeBuildVersion ??
    String(Constants.expoConfig?.android?.versionCode ?? '');

  useEffect(() => {
    setLimitValue(String(archiveAfterCorrect));
  }, [archiveAfterCorrect]);

  const onSaveLimit = async () => {
    const parsed = parseArchiveAfterCorrectInput(limitValue);
    if (parsed === null) {
      setToast(
        `Enter a whole number from ${ARCHIVE_AFTER_CORRECT_MIN} to ${ARCHIVE_AFTER_CORRECT_MAX}`
      );
      return;
    }
    try {
      await setArchiveAfterCorrect(parsed);
    } catch (err) {
      toast.showError('Couldn’t save the setting. Please try again.', err);
      return;
    }
    setLimitSaved(true);
    setTimeout(() => setLimitSaved(false), 1600);
  };

  const onCreateDeck = async () => {
    if (!sourceLanguage.trim() || !destinationLanguage.trim()) {
      setToast('Enter both source and destination languages');
      return;
    }
    try {
      const deck = await create({ sourceLanguage, destinationLanguage });
      setSourceLanguage('');
      setDestinationLanguage('');
      setToast(`Created ${deckLabel(deck)}`);
    } catch (err) {
      toast.showError('Couldn’t create the language pair. Please try again.', err);
    }
  };

  /** Returns a message to show in the editor, or null when saved. */
  const renamePair = async (id: string, input: NewDeck): Promise<string | null> => {
    const key = deckKey(input.sourceLanguage, input.destinationLanguage);
    const clash = decks.find(
      (d) => d.id !== id && deckKey(d.sourceLanguage, d.destinationLanguage) === key
    );
    if (clash) return `You already have a pair called ${deckLabel(clash)}.`;
    try {
      await update(id, input);
      setToast(`Renamed to ${input.sourceLanguage.trim()} → ${input.destinationLanguage.trim()}`);
      return null;
    } catch (err) {
      toast.showError('Couldn’t rename the language pair. Please try again.', err);
      return 'Not saved. Please try again.';
    }
  };

  const confirmDelete = (id: string, label: string) => {
    Alert.alert(
      'Delete language pair?',
      `"${label}" and all of its cards will be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            remove(id).catch((err) =>
              toast.showError('Couldn’t delete the language pair. Please try again.', err)
            );
          },
        },
      ]
    );
  };

  const openGitHub = () => {
    void Linking.openURL(GITHUB_REPO_URL);
  };

  const showPermissionHelp = () => {
    Alert.alert(
      'Notifications needed',
      'Allow notifications for Canal Study in system settings to get daily study reminders.',
      [
        { text: 'Not now', style: 'cancel' },
        {
          text: 'Open settings',
          onPress: () => void Linking.openSettings(),
        },
      ]
    );
  };

  const onToggleReminder = async (next: boolean) => {
    const result = await reminder.setEnabled(next);
    if (!result.ok) {
      if (result.reason === 'permission') {
        showPermissionHelp();
      }
      return;
    }
    if (next && Platform.OS === 'android' && Platform.Version >= 31) {
      Alert.alert(
        'Allow exact alarms',
        'Android may delay reminders until you open the app unless Canal Study can use exact alarms. Allow alarms & reminders for this app.',
        [
          { text: 'Later', style: 'cancel' },
          {
            text: 'Open alarm settings',
            onPress: () => void openExactAlarmSettings(),
          },
        ]
      );
    }
    setToast(
      next
        ? `Daily reminder set for ${reminder.timeLabel}`
        : 'Daily reminder turned off'
    );
  };

  const onReminderTimeChange = (
    event: DateTimePickerEvent,
    date?: Date
  ) => {
    if (Platform.OS === 'android') {
      setShowTimePicker(false);
      if (event.type !== 'set' || !date) return;
      void applyReminderTime(date);
      return;
    }
    if (date) setDraftTime(date);
  };

  const applyReminderTime = async (date: Date) => {
    const result = await reminder.setTime(date.getHours(), date.getMinutes());
    if (!result.ok && result.reason === 'permission') {
      showPermissionHelp();
      return;
    }
    const label = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    setToast(`Reminder time set to ${label}`);
  };

  const openTimePicker = () => {
    const date = new Date();
    date.setHours(reminder.hour, reminder.minute, 0, 0);
    setDraftTime(date);
    setShowTimePicker(true);
  };

  const confirmIosTime = async () => {
    setShowTimePicker(false);
    if (draftTime) {
      await applyReminderTime(draftTime);
    }
  };

  const reminderPickerDate =
    draftTime ??
    (() => {
      const date = new Date();
      date.setHours(reminder.hour, reminder.minute, 0, 0);
      return date;
    })();

  const runExport = async (kind: 'all' | 'pair-json' | 'pair-csv') => {
    if (backupBusy) return;
    if (kind !== 'all' && !activeDeck) return;
    setBackupBusy(true);
    try {
      const result =
        kind === 'all'
          ? await exportJson(db)
          : kind === 'pair-json'
            ? await exportJson(db, activeDeck!)
            : await exportCsv(db, activeDeck!);
      setToast(
        `Exported ${result.cardCount} card${result.cardCount === 1 ? '' : 's'}`
      );
    } catch (err) {
      Alert.alert(
        'Export failed',
        err instanceof Error ? err.message : 'Could not export your cards.'
      );
    } finally {
      setBackupBusy(false);
    }
  };

  const describeImport = (result: ImportResult): string => {
    const lines = [
      `Added: ${result.added}`,
      `Skipped (already there): ${result.skipped}`,
    ];
    if (result.invalid > 0) {
      lines.push(`Ignored (missing word or translation): ${result.invalid}`);
    }
    if (result.createdDecks.length > 0) {
      lines.push(`New language pairs: ${result.createdDecks.join(', ')}`);
    }
    if (result.historyAdded > 0 || result.historySkipped > 0) {
      lines.push(
        `Study history: ${result.historyAdded} answers added` +
          (result.historySkipped > 0 ? `, ${result.historySkipped} already there` : '')
      );
    }
    if (result.format === 'csv' && activeDeck) {
      lines.unshift(`Into ${deckLabel(activeDeck)}`);
    }
    return lines.join('\n');
  };

  const runImport = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const file = await pickImportFile();
      if (!file) return;
      const result = await importText(db, file.name, file.text, activeDeck);
      await refreshDecks();
      Alert.alert('Import finished', describeImport(result));
    } catch (err) {
      Alert.alert(
        'Import failed',
        err instanceof Error ? err.message : 'Could not read that file.'
      );
    } finally {
      setBackupBusy(false);
    }
  };

  const checking = status === 'checking' || status === 'downloading';

  return (
    <ScreenBackground>
      <BrandHeader subtitle="Languages & preferences" />
      {/*
        Keyboard-aware (edge-to-edge Android no longer shrinks the screen for
        the keyboard) and a plain scroll view: there are only a few pairs.
      */}
      <KeyboardAwareScrollView
        contentContainerStyle={[styles.list, { paddingBottom: tabSpace }]}
        bottomOffset={KEYBOARD_GAP}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Surface delay={40}>
            <Text style={styles.title}>About</Text>
            <Text style={styles.versionLine}>
              Canal Study {localVersion}
              {buildNumber ? ` · build ${buildNumber}` : ''}
            </Text>
            <Text style={styles.copy}>
              Open-source flashcards for any language pair. Source code and
              releases are on GitHub.
            </Text>
            <PressableScale onPress={openGitHub} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>
                github.com/MacBoy2828/canal-study
              </Text>
            </PressableScale>
            <PressableScale
              onPress={() => void checkForUpdate({ interactive: true })}
              disabled={checking}
              style={[styles.button, checking && styles.buttonDisabled]}
            >
              <Text style={styles.buttonText}>
                {status === 'checking'
                  ? 'Checking…'
                  : status === 'downloading'
                    ? 'Downloading…'
                    : 'Check for updates'}
              </Text>
            </PressableScale>
          </Surface>

          <Surface delay={100}>
            <Text style={styles.title}>New language pair</Text>
            <Text style={styles.copy}>
              Source is what you are learning. Destination is how you
              translate or define it. Study mixes both directions.
            </Text>
            <Text style={styles.label}>Source language</Text>
            <TextInput
              value={sourceLanguage}
              onChangeText={setSourceLanguage}
              placeholder="e.g. Spanish"
              placeholderTextColor={colors.faint}
              style={styles.input}
              autoCapitalize="words"
            />
            <Text style={styles.label}>Destination language</Text>
            <TextInput
              value={destinationLanguage}
              onChangeText={setDestinationLanguage}
              placeholder="e.g. English"
              placeholderTextColor={colors.faint}
              style={styles.input}
              autoCapitalize="words"
            />
            <PressableScale
              onPress={() => void onCreateDeck()}
              style={styles.button}
            >
              <Text style={styles.buttonText}>Add language pair</Text>
            </PressableScale>
          </Surface>

          <Surface delay={160}>
            <Text style={styles.title}>Archive after correct answers</Text>
            <Text style={styles.copy}>
              A card moves to the archive once you have answered it
              correctly this many times. Cards you keep getting wrong stay
              in Study. This applies to all language pairs. Raising the
              number brings archived cards back to Study if they are below
              it; lowering it archives cards that already reach it.
            </Text>
            <TextInput
              value={limitValue}
              onChangeText={setLimitValue}
              keyboardType="number-pad"
              style={styles.input}
            />
            <PressableScale
              onPress={() => void onSaveLimit()}
              style={styles.button}
            >
              <Text style={styles.buttonText}>
                {limitSaved ? 'Saved' : 'Save limit'}
              </Text>
            </PressableScale>
          </Surface>

          <Surface delay={170}>
            <Text style={styles.title}>Daily goal</Text>
            <Text style={styles.copy}>
              Cards to answer each day, over all pairs. The ring on the
              Study screen fills up as you go.
            </Text>
            <View style={styles.modeRow}>
              <View style={styles.modeText}>
                <Text style={styles.modeLabel}>{dailyGoal} cards a day</Text>
              </View>
              <PressableScale
                onPress={() =>
                  setDailyGoal(dailyGoal - DAILY_GOAL_STEP).catch((err) =>
                    toast.showError('Couldn’t save the daily goal.', err)
                  )
                }
                disabled={dailyGoal <= DAILY_GOAL_MIN}
                style={[styles.stepper, dailyGoal <= DAILY_GOAL_MIN && styles.buttonDisabled]}
                accessibilityLabel="Lower daily goal"
              >
                <Text style={styles.stepperText}>−</Text>
              </PressableScale>
              <PressableScale
                onPress={() =>
                  setDailyGoal(dailyGoal + DAILY_GOAL_STEP).catch((err) =>
                    toast.showError('Couldn’t save the daily goal.', err)
                  )
                }
                disabled={dailyGoal >= DAILY_GOAL_MAX}
                style={[styles.stepper, dailyGoal >= DAILY_GOAL_MAX && styles.buttonDisabled]}
                accessibilityLabel="Raise daily goal"
              >
                <Text style={styles.stepperText}>+</Text>
              </PressableScale>
            </View>
          </Surface>

          <Surface delay={172}>
            <Text style={styles.title}>Appearance</Text>
            <Text style={styles.copy}>
              System follows your phone’s light or dark setting.
            </Text>
            <View style={styles.backupRow}>
              {THEME_MODES.map((mode) => {
                const selected = theme.mode === mode;
                return (
                  <PressableScale
                    key={mode}
                    onPress={() =>
                      theme.setMode(mode).catch((err) =>
                        toast.showError('Couldn’t save the appearance.', err)
                      )
                    }
                    style={[selected ? styles.button : styles.secondaryButton, styles.backupHalf]}
                    accessibilityLabel={`${THEME_LABELS[mode]} appearance${selected ? ', selected' : ''}`}
                  >
                    <Text style={selected ? styles.buttonText : styles.secondaryButtonText}>
                      {THEME_LABELS[mode]}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </Surface>

          <Surface delay={175}>
            <Text style={styles.title}>Learning group</Text>
            <Text style={styles.copy}>
              Study works on a group of cards from each pair: this share of
              its cards in Study (at least {MIN_GROUP_SIZE}). A card you get
              wrong comes back a few cards later. After 3 right answers in a
              row it is learned and returns for review after about 3, 7, 16,
              then 35 days, and the next waiting card joins the group.
            </Text>
            <View style={styles.backupRow}>
              {GROUP_PERCENT_OPTIONS.map((percent) => {
                const selected = learningGroupPercent === percent;
                return (
                  <PressableScale
                    key={percent}
                    onPress={() =>
                      setLearningGroupPercent(percent).catch((err) =>
                        toast.showError('Couldn’t save the learning group size.', err)
                      )
                    }
                    style={[selected ? styles.button : styles.secondaryButton, styles.backupHalf]}
                    accessibilityLabel={`Learning group ${percent}%${selected ? ', selected' : ''}`}
                  >
                    <Text style={selected ? styles.buttonText : styles.secondaryButtonText}>
                      {percent}%
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </Surface>

          <Surface delay={180}>
            <Text style={styles.title}>Study modes</Text>
            <Text style={styles.copy}>
              How often each kind of question appears. Set one to 0 to turn
              it off. Multiple choice needs at least 4 cards in a pair;
              until then its share goes to the other modes.
            </Text>
            {STUDY_FORMATS.map((format) => {
              const weight = modeWeights[format];
              const canLower = weight > 0 && !(weight === 1 && enabledModes === 1);
              const canRaise = weight < MODE_WEIGHT_MAX;
              return (
                <View key={format} style={styles.modeRow}>
                  <View style={styles.modeText}>
                    <Text style={styles.modeLabel}>{MODE_LABELS[format]}</Text>
                    <Text style={styles.modeShare}>
                      {weight === 0 ? 'Off' : `About ${shares[format]}%`}
                    </Text>
                  </View>
                  <PressableScale
                    onPress={() => changeModeWeight(format, -1)}
                    disabled={!canLower}
                    style={[styles.stepper, !canLower && styles.buttonDisabled]}
                    accessibilityLabel={`Less ${MODE_LABELS[format]}`}
                  >
                    <Text style={styles.stepperText}>−</Text>
                  </PressableScale>
                  <Text style={styles.modeWeight}>{weight}</Text>
                  <PressableScale
                    onPress={() => changeModeWeight(format, 1)}
                    disabled={!canRaise}
                    style={[styles.stepper, !canRaise && styles.buttonDisabled]}
                    accessibilityLabel={`More ${MODE_LABELS[format]}`}
                  >
                    <Text style={styles.stepperText}>+</Text>
                  </PressableScale>
                </View>
              );
            })}
          </Surface>
          {Platform.OS !== 'web' ? (
            <Surface delay={200}>
              <Text style={styles.title}>Backup & import</Text>
              <Text style={styles.copy}>
                JSON is a full backup: every card, including archived ones
                and their counters, plus your study history (streaks and
                charts). CSV holds one pair as source,
                translation, example. Importing skips cards you already
                have (same word and translation).
              </Text>
              <PressableScale
                onPress={() => void runExport('all')}
                disabled={backupBusy || decks.length === 0}
                style={[
                  styles.button,
                  (backupBusy || decks.length === 0) && styles.buttonDisabled,
                ]}
              >
                <Text style={styles.buttonText}>Export all pairs (JSON)</Text>
              </PressableScale>
              {activeDeck ? (
                <View style={styles.backupRow}>
                  <PressableScale
                    onPress={() => void runExport('pair-json')}
                    disabled={backupBusy}
                    style={[styles.secondaryButton, styles.backupHalf]}
                  >
                    <Text style={styles.secondaryButtonText}>
                      This pair · JSON
                    </Text>
                  </PressableScale>
                  <PressableScale
                    onPress={() => void runExport('pair-csv')}
                    disabled={backupBusy}
                    style={[styles.secondaryButton, styles.backupHalf]}
                  >
                    <Text style={styles.secondaryButtonText}>
                      This pair · CSV
                    </Text>
                  </PressableScale>
                </View>
              ) : null}
              <PressableScale
                onPress={() => void runImport()}
                disabled={backupBusy}
                style={[styles.secondaryButton, backupBusy && styles.buttonDisabled]}
              >
                <Text style={styles.secondaryButtonText}>
                  {backupBusy ? 'Working…' : 'Import JSON or CSV file'}
                </Text>
              </PressableScale>
              {activeDeck ? (
                <Text style={styles.hintSmall}>
                  CSV files are imported into {deckLabel(activeDeck)}.
                </Text>
              ) : null}
            </Surface>
          ) : null}
          {Platform.OS !== 'web' ? (
            <Surface delay={220}>
              <Text style={styles.title}>Daily reminder</Text>
              <Text style={styles.copy}>
                {reminder.available
                  ? 'Get a local notification each day at the time you choose, even when the app is closed. On newer Android phones, allow Alarms & reminders for Canal Study so it is not delayed.'
                  : 'Daily reminders are not available in Expo Go. Install the Canal Study APK (or a development build) to schedule them.'}
              </Text>
              <View style={styles.reminderRow}>
                <Text style={styles.reminderLabel}>Remind me to study</Text>
                <Switch
                  value={reminder.enabled}
                  onValueChange={(value) => void onToggleReminder(value)}
                  disabled={
                    !reminder.available ||
                    reminder.loading ||
                    reminder.busy
                  }
                  trackColor={{
                    false: colors.line,
                    true: colors.accentSoft,
                  }}
                  thumbColor={
                    reminder.enabled ? colors.accent : '#F2F5F4'
                  }
                />
              </View>
              <PressableScale
                onPress={openTimePicker}
                disabled={
                  !reminder.available || reminder.loading || reminder.busy
                }
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>
                  Reminder time · {reminder.timeLabel}
                </Text>
              </PressableScale>
              {showTimePicker ? (
                <DateTimePicker
                  value={reminderPickerDate}
                  mode="time"
                  is24Hour
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={onReminderTimeChange}
                />
              ) : null}
              {Platform.OS === 'ios' && showTimePicker ? (
                <PressableScale
                  onPress={() => void confirmIosTime()}
                  style={styles.button}
                >
                  <Text style={styles.buttonText}>Done</Text>
                </PressableScale>
              ) : null}
            </Surface>
          ) : null}

          <Text style={styles.sectionTitle}>Your language pairs</Text>
          {decks.length === 0 ? (
            <Text style={styles.emptyPairs}>
              No pairs yet. Create one above to start adding cards.
            </Text>
          ) : null}
        </View>
        {decks.map((item) => (
          <PairRow
            key={item.id}
            deck={item}
            active={item.id === activeDeck?.id}
            onSelect={() => void select(item.id)}
            onDelete={() => confirmDelete(item.id, deckLabel(item))}
            onRename={(input) => renamePair(item.id, input)}
          />
        ))}
        <Text style={styles.about}>
          Canal Study stores everything on this device. Cards belong to a
          language pair, and study prompts go both ways.
        </Text>
      </KeyboardAwareScrollView>
      <Toast {...toast.props} />
    </ScreenBackground>
  );
}

const useStyles = themedStyles((colors) => ({
  list: {
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  headerBlock: {
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 24,
    letterSpacing: -0.3,
    color: colors.text,
  },
  versionLine: {
    fontFamily: fonts.bodySemi,
    fontSize: 17,
    color: colors.accent,
  },
  copy: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.muted,
    marginBottom: spacing.sm,
  },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: 14,
    color: colors.muted,
    marginTop: spacing.xs,
  },
  input: {
    backgroundColor: colors.field,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.text,
  },
  button: {
    marginTop: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    ...shadows.soft,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    fontFamily: fonts.bodySemi,
    fontSize: 17,
    color: colors.onAccent,
  },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  modeText: {
    flex: 1,
  },
  modeLabel: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    color: colors.text,
  },
  modeShare: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
  },
  stepper: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperText: {
    fontFamily: fonts.bodySemi,
    fontSize: 20,
    color: colors.text,
  },
  modeWeight: {
    width: 24,
    textAlign: 'center',
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    color: colors.text,
  },
  backupRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  backupHalf: {
    flex: 1,
  },
  hintSmall: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    marginTop: spacing.xs,
  },
  secondaryButton: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSoft,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontFamily: fonts.bodySemi,
    fontSize: 15,
    color: colors.text,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  reminderLabel: {
    flex: 1,
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    color: colors.text,
  },
  sectionTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    letterSpacing: -0.2,
    color: colors.text,
    marginTop: spacing.sm,
  },
  emptyPairs: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.muted,
  },
  about: {
    marginTop: spacing.xl,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 20,
  },
}));
