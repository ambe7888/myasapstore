import * as BackgroundFetch from 'expo-background-fetch';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { api, getStoreId, hasToken, loadStoreId, loadToken, money } from './api';

const TASK = 'poll-new-orders';
const LAST_KEY = 'last_order_id';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/** Asks the server for orders newer than the last one seen and raises a notification for each. */
export async function pollNewOrders(): Promise<number> {
  if (!hasToken()) await loadToken();
  if (!getStoreId()) await loadStoreId();
  if (!hasToken() || !getStoreId()) return 0;

  const stored = await SecureStore.getItemAsync(`${LAST_KEY}_${getStoreId()}`);
  const res = await api<{ last_id: number; new: { id: number; number: string; customer: string; total: number }[] }>(
    `/orders-since?after_id=${stored || 0}`);
  await SecureStore.setItemAsync(`${LAST_KEY}_${getStoreId()}`, String(res.last_id));

  for (const o of res.new) {
    await Notifications.scheduleNotificationAsync({
      content: { title: '🛍️ Nouvelle commande !', body: `${o.customer} · ${money(o.total)} (#${o.number})`, sound: true },
      trigger: Platform.OS === 'android' ? { channelId: 'orders' } : null,
    });
  }
  return res.new.length;
}

// shortcut: no FCM push, so background checks run every ~15 min at best and Android battery savers can delay them; add Firebase push for instant alerts.
TaskManager.defineTask(TASK, async () => {
  try {
    await pollNewOrders();
    return BackgroundFetch.BackgroundFetchResult.NewData;
  } catch {
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
});

export async function enableOrderNotifications() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'Nouvelles commandes', importance: Notifications.AndroidImportance.HIGH, sound: 'default', vibrationPattern: [0, 250, 250, 250],
    });
  }
  const perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return;
  await BackgroundFetch.registerTaskAsync(TASK, { minimumInterval: 15 * 60, stopOnTerminate: false, startOnBoot: true }).catch(() => {});
}
