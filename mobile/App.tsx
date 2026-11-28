import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { api, clearStoreId, clearToken, getStoreId, hasToken, loadStoreId, loadToken, setUnauthorizedHandler } from './src/api';
import {
  CategoriesScreen, GREEN, HomeScreen, LoginScreen, OrderDetailScreen, OrdersScreen, ProductFormScreen,
  ProductsScreen, SettingsScreen, ShippingScreen, StorePickerScreen,
} from './src/screens';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const icon = (glyph: string) => ({ focused }: { focused: boolean }) => (
  <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.45 }}>{glyph}</Text>
);

export default function App() {
  const [ready, setReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [hasStore, setHasStore] = useState(false);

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
  }, []);

  if (!ready) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={GREEN} /></View>;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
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
          <Stack.Navigator screenOptions={{ headerTintColor: GREEN }}>
            <Stack.Screen name="Tabs" options={{ headerShown: false }}>
              {() => (
                <Tab.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: GREEN }}>
                  <Tab.Screen name="Accueil" component={HomeScreen} options={{ tabBarIcon: icon('📊') }} />
                  <Tab.Screen name="Commandes" component={OrdersScreen} options={{ tabBarIcon: icon('📦') }} />
                  <Tab.Screen name="Produits" component={ProductsScreen} options={{ tabBarIcon: icon('🏷️') }} />
                  <Tab.Screen name="Réglages" options={{ tabBarIcon: icon('⚙️') }}>
                    {(p) => <SettingsScreen {...p} onSwitchStore={switchStore} onLogout={logout} />}
                  </Tab.Screen>
                </Tab.Navigator>
              )}
            </Stack.Screen>
            <Stack.Screen name="OrderDetail" component={OrderDetailScreen} options={{ title: 'Commande' }} />
            <Stack.Screen name="ProductForm" component={ProductFormScreen} />
            <Stack.Screen name="Shipping" component={ShippingScreen} options={{ title: 'Livraison' }} />
            <Stack.Screen name="Categories" component={CategoriesScreen} options={{ title: 'Catégories' }} />
          </Stack.Navigator>
        )}
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
