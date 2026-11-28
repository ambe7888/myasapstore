import * as Application from 'expo-application';
import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { API_URL } from './api';

export interface UpdateInfo { version_code: number; version_name: string; notes?: string[]; apk_url: string; force?: boolean }

export const CURRENT_VERSION = Application.nativeApplicationVersion || '1.0.0';
const CURRENT_CODE = Number(Application.nativeBuildVersion) || 1;

/** Returns the published update if it is newer than the installed build, else null (silent on network errors). */
export async function checkUpdate(): Promise<UpdateInfo | null> {
  try {
    const res = await fetch(`${API_URL}/app-version`, { headers: { Accept: 'application/json' } });
    const info = await res.json();
    return info.version_code > CURRENT_CODE ? info : null;
  } catch {
    return null;
  }
}

/** Downloads the APK then opens Android's installer (user confirms once). */
export async function installUpdate(info: UpdateInfo, onProgress: (pct: number) => void) {
  const target = `${FileSystem.cacheDirectory}update-${info.version_code}.apk`;
  const dl = FileSystem.createDownloadResumable(info.apk_url, target, {}, p =>
    onProgress(p.totalBytesExpectedToWrite ? p.totalBytesWritten / p.totalBytesExpectedToWrite : 0));
  const res = await dl.downloadAsync();
  if (!res || res.status !== 200) throw new Error('Téléchargement impossible. Réessayez.');
  const uri = await FileSystem.getContentUriAsync(res.uri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: uri, flags: 1, type: 'application/vnd.android.package-archive',
  });
}
