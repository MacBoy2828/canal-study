import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';

export type DownloadProgress = {
  progress: number;
  totalBytes: number | null;
  writtenBytes: number;
};

const DOWNLOAD_NAME = 'Canal-Study-update.apk';

function downloadTarget(): string | null {
  return FileSystem.documentDirectory
    ? `${FileSystem.documentDirectory}${DOWNLOAD_NAME}`
    : null;
}

/**
 * Deletes a previously downloaded update (about 120 MB). Called before a
 * new download and on every app start: the Android installer still reads
 * the file after we hand it over, so it cannot be deleted right then.
 */
export async function deleteDownloadedApk(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const target = downloadTarget();
  if (!target) return;
  try {
    await FileSystem.deleteAsync(target, { idempotent: true });
  } catch {
    // Best effort: a leftover file is retried on the next start.
  }
}

export async function downloadAndInstallApk(
  apkUrl: string,
  onProgress?: (progress: DownloadProgress) => void
): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error('In-app APK install is only supported on Android.');
  }
  const target = downloadTarget();
  if (!target) {
    throw new Error('Document directory is unavailable.');
  }
  // Never install a stale or half-downloaded file from an earlier attempt.
  await deleteDownloadedApk();

  const callback = (data: {
    totalBytesWritten: number;
    totalBytesExpectedToWrite: number;
  }) => {
    const total = data.totalBytesExpectedToWrite;
    const written = data.totalBytesWritten;
    onProgress?.({
      writtenBytes: written,
      totalBytes: total > 0 ? total : null,
      progress: total > 0 ? written / total : 0,
    });
  };

  const task = FileSystem.createDownloadResumable(apkUrl, target, {}, callback);
  const result = await task.downloadAsync().catch(async (err: unknown) => {
    await deleteDownloadedApk();
    throw err;
  });
  if (!result?.uri || result.status < 200 || result.status >= 300) {
    await deleteDownloadedApk();
    throw new Error(`Download failed${result ? ` (${result.status})` : ''}.`);
  }

  const contentUri = await FileSystem.getContentUriAsync(result.uri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    flags: 1,
    type: 'application/vnd.android.package-archive',
  });
}
