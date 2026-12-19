import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { api, clearStoreId, clearToken, getStoreId, hasToken, loadStoreId, loadToken, setUnauthorizedHandler } from './src/api';
import {
  CategoriesScreen, FunnelsScreen, GREEN, StoreContentScreen, StoreSettingsScreen, HomeScreen, LoginScreen, OrderDetailScreen, OrdersScreen, ProductFormScreen,
  ProductsScreen, SettingsScreen, BulkEditScreen, BulkEditsScreen, ShippingScreen, StorePickerScreen, UpdateModal,
} from './src/screens';
import { enableOrderNotifications, pollNewOrders } from './src/notify';
import { Ionicons } from '@expo/vector-icons';
import { checkUpdate, CURRENT_VERSION, UpdateInfo } from './src/update';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

type TabIcon = React.ComponentProps<typeof Ionicons>['name'];
const icon = (on: TabIcon, off: TabIcon) => ({ focused, color }: { focused: boolean; color: string }) => (
  <Ionicons name={focused ? on : off} size={24} color={color} />
);

export default function App() {
  const [ready, setReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [hasStore, setHasStore] = useState(false);
  const [update, setUpdate] = useState<UpdateInfo | null>(null);

  const manualCheck = async () => {
    const info = await checkUpdate();
    if (info) setUpdate(info); else Alert.alert('À jour', `Vous utilisez la dernière version (${CURRENT_VERSION}).`);
  };

  const logout = async () => {
    await api('/logout', { method: 'POST' }).catch(() => {});
    await clearToken();
    setLoggedIn(false);
    setHasStore(false);
  };

  const switchStore = async () => { await clearStoreId(); setHasStore(false); };

  useEffect(() => {
    setUnauthorizedHandler(() => { clearToken(); setLoggedIn(false); setHasStore(false); });
    Promise.all([loadToken(), loadStoreId()]).finally(() => {
      setLoggedIn(hasToken());
      setHasStore(!!getStoreId());
      setReady(true);
    });
    checkUpdate().then(setUpdate);
  }, []);

  // Foreground: check every 30 s while a store is open; background task covers the rest.
  useEffect(() => {
    if (!loggedIn || !hasStore) return;
    enableOrderNotifications();
    pollNewOrders().catch(() => {});
    const t = setInterval(() => pollNewOrders().catch(() => {}), 30000);
    return () => clearInterval(t);
  }, [loggedIn, hasStore]);

  if (!ready) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={GREEN} /></View>;

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <NavigationContainer>
        {!loggedIn ? (
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Login">{() => <LoginScreen onLogin={() => setLoggedIn(true)} />}</Stack.Screen>
          </Stack.Navigator>
        ) : !hasStore ? (
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="StorePicker">{() => <StorePickerScreen onPick={() => setHasStore(true)} onLogout={logout} />}</Stack.Screen>
          </Stack.Navigator>
        ) : (
          <Stack.Navigator screenOptions={{ headerTintColor: "#fff", headerStyle: { backgroundColor: GREEN }, headerTitleStyle: { fontWeight: "800" } }}>
            <Stack.Screen name="Tabs" options={{ headerShown: false }}>
              {() => (
                <Tab.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: GREEN, tabBarLabelStyle: { fontWeight: "700", fontSize: 11 }, tabBarStyle: { height: 64, paddingTop: 6, paddingBottom: 8, borderTopWidth: 0, elevation: 12 } }}>
                  <Tab.Screen name="Accueil" options={{ tabBarIcon: icon('home', 'home-outline') }}>
                    {(p) => <HomeScreen {...p} onSwitchStore={switchStore} />}
                  </Tab.Screen>
                  <Tab.Screen name="Commandes" component={OrdersScreen} options={{ tabBarIcon: icon('cube', 'cube-outline') }} />
                  <Tab.Screen name="Produits" component={ProductsScreen} options={{ tabBarIcon: icon('pricetags', 'pricetags-outline') }} />
                  <Tab.Screen name="Tunnels" component={FunnelsScreen} options={{ tabBarIcon: icon('funnel', 'funnel-outline') }} />
                  <Tab.Screen name="Réglages" options={{ tabBarIcon: icon('settings', 'settings-outline') }}>
                    {(p) => <SettingsScreen {...p} onSwitchStore={switchStore} onLogout={logout} onCheckUpdate={manualCheck} />}
                  </Tab.Screen>
                </Tab.Navigator>
              )}
            </Stack.Screen>
            <Stack.Screen name="OrderDetail" component={OrderDetailScreen} options={{ title: 'Commande' }} />
            <Stack.Screen name="ProductForm" component={ProductFormScreen} />
            <Stack.Screen name="BulkEdit" component={BulkEditScreen} options={{ title: 'Modification groupée' }} />
            <Stack.Screen name="BulkEdits" component={BulkEditsScreen} options={{ title: 'Historique des modifications' }} />
            <Stack.Screen name="Shipping" component={ShippingScreen} options={{ title: 'Livraison' }} />
            <Stack.Screen name="StoreSettings" component={StoreSettingsScreen} options={{ title: 'Paramètres de la boutique' }} />
            <Stack.Screen name="StoreContent" component={StoreContentScreen} options={{ title: 'Contenu de la boutique' }} />
            <Stack.Screen name="Categories" component={CategoriesScreen} options={{ title: 'Catégories' }} />
          </Stack.Navigator>
        )}
      </NavigationContainer>
      {update && <UpdateModal info={update} onClose={() => setUpdate(null)} />}
    </SafeAreaProvider>
  );
}
