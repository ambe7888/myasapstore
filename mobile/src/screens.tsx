import React, { useCallback, useEffect, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable,
  RefreshControl, ScrollView, Share, StyleSheet, Switch, Text, TextInput, ToastAndroid, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useFocusEffect } from '@react-navigation/native';
import { api, getStoreId, imageUrl, money, Order, saveStoreId, saveToken, SITE_URL, STATUSES } from './api';
import { CURRENT_VERSION, installUpdate, UpdateInfo } from './update';

export const GREEN = '#0b4d36';
const MID = '#12805a';
const ACCENT = '#22c55e';
const INK = '#0f1f18';
const BG = '#f3f6f4';
const GRADIENT = [GREEN, MID] as const;

// shortcut: no currency from the API, FCFA is hard-coded in money(); add a currency field to /me when non-FCFA stores join.

const fail = (e: any) => Alert.alert('Erreur', e.message);

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  if (m < 1440) return `il y a ${Math.floor(m / 60)} h`;
  if (m < 2880) return 'hier';
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

// Descriptions are stored as HTML by the web editor; edit them as plain text in the app.
const htmlToText = (h: string) => (h || '')
  .replace(/<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/\n{3,}/g, '\n\n').trim();
const textToHtml = (t: string) => t.split('\n').map(l => l.trim()).filter(Boolean)
  .map(l => '<p>' + l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</p>').join('');

// ─── Shared pieces ──────────────────────────────────────────────────────

type IconName = keyof typeof Ionicons.glyphMap;
const Ico = ({ n, size = 20, color = INK }: { n: IconName; size?: number; color?: string }) => <Ionicons name={n} size={size} color={color} />;

function Hero({ title, subtitle, right, children }: { title: string; subtitle?: string; right?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={s.heroTitle}>{title}</Text>
          {subtitle ? <Text style={s.heroSub}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </LinearGradient>
  );
}

function Badge({ status }: { status: string }) {
  const st = STATUSES[status] || { label: status, color: '#64748b' };
  return (
    <View style={[s.badge, { backgroundColor: st.color + '22' }]}>
      <View style={[s.dot, { backgroundColor: st.color }]} />
      <Text style={[s.badgeText, { color: st.color }]}>{st.label}</Text>
    </View>
  );
}

const Avatar = ({ name, size = 42, color = MID }: { name: string; size?: number; color?: string }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color + '1f', alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color, fontWeight: '800', fontSize: size * 0.42 }}>{(name || '?').trim().slice(0, 1).toUpperCase()}</Text>
  </View>
);

const Empty = ({ icon, text }: { icon: IconName; text: string }) => (
  <View style={{ alignItems: 'center', marginTop: 48 }}>
    <Ico n={icon} size={52} color="#a7b8b0" />
    <Text style={[s.muted, { marginTop: 8 }]}>{text}</Text>
  </View>
);

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput style={s.input} placeholderTextColor="#94a3b8" {...props} />
    </View>
  );
}

function PrimaryButton({ label, onPress, disabled, color = ACCENT }: { label: string; onPress: () => void; disabled?: boolean; color?: string }) {
  return (
    <Pressable style={({ pressed }) => [s.button, { backgroundColor: color }, (disabled || pressed) && { opacity: 0.7 }]} disabled={disabled} onPress={onPress}>
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}

// ─── Update modal ───────────────────────────────────────────────────────

export function UpdateModal({ info, onClose }: { info: UpdateInfo; onClose: () => void }) {
  const [pct, setPct] = useState<number | null>(null);

  const run = async () => {
    setPct(0);
    try { await installUpdate(info, setPct); onClose(); }
    catch (e: any) { setPct(null); Alert.alert('Mise à jour', e.message || "Impossible d'installer la mise à jour."); }
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => !info.force && onClose()}>
      <View style={s.overlay}>
        <View style={s.sheet}>
          <LinearGradient colors={GRADIENT} style={s.updateIcon}><Ico n="rocket" size={34} color="#fff" /></LinearGradient>
          <Text style={[s.title, { textAlign: 'center', marginTop: 12 }]}>Nouvelle version disponible</Text>
          <Text style={[s.muted, { textAlign: 'center' }]}>Version {info.version_name} · vous avez la {CURRENT_VERSION}</Text>
          {info.notes?.length ? (
            <View style={{ marginTop: 14, gap: 6, alignSelf: 'stretch' }}>
              <Text style={s.label}>Nouveautés</Text>
              {info.notes.map((n, i) => <Text key={i} style={{ color: INK }}>• {n}</Text>)}
            </View>
          ) : null}
          {pct !== null ? (
            <View style={{ alignSelf: 'stretch', marginTop: 18 }}>
              <View style={s.progressTrack}><View style={[s.progressFill, { width: `${Math.round(pct * 100)}%` }]} /></View>
              <Text style={[s.muted, { textAlign: 'center', marginTop: 6 }]}>Téléchargement {Math.round(pct * 100)} %</Text>
            </View>
          ) : (
            <View style={{ alignSelf: 'stretch' }}>
              <PrimaryButton label="Installer maintenant" onPress={run} />
              {!info.force && <Pressable onPress={onClose}><Text style={[s.link, { textAlign: 'center', marginTop: 14 }]}>Plus tard</Text></Pressable>}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

// ─── Auth & store selection ─────────────────────────────────────────────

export function LoginScreen({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    try {
      const res = await api<{ token: string }>('/login', { method: 'POST', body: { email, password, device_name: 'mobile' } });
      await saveToken(res.token);
      onLogin();
    } catch (e: any) {
      Alert.alert('Connexion impossible', e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={[GREEN, MID, '#1aa374']} style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'center', padding: 24 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ alignItems: 'center', marginBottom: 28 }}>
          <Image source={require('../assets/icon.png')} style={[s.logo, { backgroundColor: 'transparent' }]} />
          <Text style={{ fontSize: 28, fontWeight: '900', color: '#fff' }}>MyStoreAsap</Text>
          <Text style={{ color: '#bbf7d0', marginTop: 4 }}>Gérez votre boutique, où que vous soyez</Text>
        </View>
        <View style={s.loginCard}>
          <Text style={[s.title, { fontSize: 20 }]}>Connexion vendeur</Text>
          <Field label="Email" placeholder="vous@exemple.com" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <Field label="Mot de passe" placeholder="••••••••" secureTextEntry value={password} onChangeText={setPassword} />
          <PrimaryButton label={loading ? 'Connexion…' : 'Se connecter'} disabled={loading} onPress={submit} />
        </View>
        <Text style={{ color: '#bbf7d0', textAlign: 'center', marginTop: 20, fontSize: 12 }}>Version {CURRENT_VERSION}</Text>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

export function StorePickerScreen({ onPick, onLogout }: { onPick: () => void; onLogout: () => void }) {
  const [stores, setStores] = useState<any[] | null>(null);

  useEffect(() => { api('/stores').then(setStores).catch(fail); }, []);

  const pick = async (id: number) => { await saveStoreId(id); onPick(); };

  if (!stores) return <View style={s.center}><ActivityIndicator color={GREEN} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Hero title="Vos boutiques" subtitle="Choisissez celle que vous voulez gérer" />
      <FlatList
        contentContainerStyle={{ padding: 16 }}
        data={stores}
        keyExtractor={x => String(x.id)}
        ListEmptyComponent={<Empty icon="storefront-outline" text="Aucune boutique. Créez-en une depuis le site." />}
        renderItem={({ item }) => (
          <Pressable style={({ pressed }) => [s.card, s.rowGap, pressed && { opacity: 0.8 }]} onPress={() => pick(item.id)}>
            <Avatar name={item.name} size={50} />
            <View style={{ flex: 1 }}>
              <Text style={s.bold}>{item.name}</Text>
              <Text style={s.muted}>{item.url}</Text>
            </View>
            <Ico n="chevron-forward" size={22} color={MID} />
          </Pressable>
        )}
        ListFooterComponent={<Pressable onPress={onLogout}><Text style={[s.link, { textAlign: 'center', marginTop: 16, color: '#ef4444' }]}>Se déconnecter</Text></Pressable>}
      />
    </View>
  );
}

// ─── Dashboard ──────────────────────────────────────────────────────────

function StatCard({ icon, label, value, colors, onPress }: { icon: IconName; label: string; value: string | number; colors: readonly [string, string]; onPress?: () => void }) {
  return (
    <Pressable style={{ width: '48%' }} onPress={onPress}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.stat}>
        <Ico n={icon} size={26} color="#fff" />
        <View>
          <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
          <Text style={s.statLabel}>{label}</Text>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

function WeekChart({ week }: { week: { day: string; orders: number; revenue: number }[] }) {
  const max = Math.max(1, ...week.map(d => d.revenue));
  const total = week.reduce((a, d) => a + d.revenue, 0);
  return (
    <View style={s.card}>
      <View style={s.row}><Text style={s.bold}>Ventes des 7 derniers jours</Text><Text style={[s.bold, { color: MID }]}>{money(total)}</Text></View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 120, marginTop: 14 }}>
        {week.map((d, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            {d.orders > 0 && <Text style={{ fontSize: 10, color: '#64748b', marginBottom: 2 }}>{d.orders}</Text>}
            <LinearGradient colors={[ACCENT, MID]} style={{ width: 22, borderRadius: 6, height: Math.max(4, (d.revenue / max) * 84) }} />
            <Text style={[s.muted, { fontSize: 11, marginTop: 4, fontWeight: i === week.length - 1 ? '800' : '400' }]}>{d.day}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function HomeScreen({ navigation, onSwitchStore }: any) {
  const [data, setData] = useState<any>(null);
  const [recent, setRecent] = useState<Order[]>([]);
  const [store, setStore] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [d, me, o] = await Promise.all([api('/dashboard'), api('/me'), api<{ data: Order[] }>('/orders')]);
      setData(d); setStore(me.store); setRecent(o.data.slice(0, 5));
    } catch (e) { fail(e); } finally { setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const hour = new Date().getHours();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: BG }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
      <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, { paddingBottom: 70 }]}>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.heroSub}>{hour < 18 ? 'Bonjour' : 'Bonsoir'}</Text>
            <Text style={s.heroTitle} numberOfLines={1}>{store?.name || '…'}</Text>
          </View>
          <Pressable style={s.viewBtn} onPress={() => navigation.navigate('StoreSettings')} accessibilityLabel="Paramètres de la boutique">
            <Ico n="settings-outline" size={22} color="#fff" />
          </Pressable>
        </View>
        <View style={[s.rowGap, { marginTop: 12, gap: 8 }]}>
          <Pressable style={s.pill} onPress={onSwitchStore}><Ico n="swap-horizontal" size={15} color="#fff" /><Text style={s.pillText}>Changer</Text></Pressable>
          <Pressable style={s.pill} disabled={!store} onPress={() => Share.share({ message: `Découvrez ma boutique ${store.name} : ${store.url}` }).catch(() => {})}><Ico n="share-social-outline" size={15} color="#fff" /><Text style={s.pillText}>Partager</Text></Pressable>
        </View>
        <Text style={[s.heroSub, { marginTop: 22 }]}>Ventes aujourd'hui</Text>
        <Text style={s.heroBig}>{data ? money(data.today_revenue) : '—'}</Text>
        <Text style={s.heroSub}>{data ? `${data.today} commande(s) aujourd'hui` : ' '}</Text>
      </LinearGradient>

      <View style={{ padding: 16, marginTop: -56 }}>
        {data && (
          <View style={s.grid}>
            <StatCard icon="time-outline" label="À traiter" value={data.pending} colors={['#fb923c', '#f97316']} onPress={() => navigation.navigate('Commandes', { status: 'pending' })} />
            <StatCard icon="cash-outline" label="Encaissé" value={money(data.paid_revenue)} colors={['#34d399', '#059669']} />
            <StatCard icon="pricetags-outline" label="Produits" value={data.products} colors={['#60a5fa', '#2563eb']} onPress={() => navigation.navigate('Produits')} />
            <StatCard icon="alert-circle-outline" label="En rupture" value={data.out_of_stock ?? 0} colors={['#f87171', '#dc2626']} onPress={() => navigation.navigate('Produits')} />
          </View>
        )}
        {data?.week && <View style={{ marginTop: 12 }}><WeekChart week={data.week} /></View>}
        <View style={[s.row, { marginTop: 16, marginBottom: 8 }]}>
          <Text style={s.section}>Commandes récentes</Text>
          <Text style={s.link} onPress={() => navigation.navigate('Commandes', {})}>Tout voir</Text>
        </View>
        {recent.length === 0 && data && <Empty icon="file-tray-outline" text="Aucune commande pour le moment" />}
        {recent.map(o => <OrderRow key={o.id} order={o} onPress={() => navigation.navigate('OrderDetail', { id: o.id })} />)}
      </View>
    </ScrollView>
  );
}

// ─── Orders ─────────────────────────────────────────────────────────────

function OrderRow({ order, onPress }: { order: Order; onPress: () => void }) {
  const color = (STATUSES[order.status] || { color: '#64748b' }).color;
  return (
    <Pressable style={({ pressed }) => [s.card, { flexDirection: 'row', padding: 0, overflow: 'hidden' }, pressed && { opacity: 0.85 }]} onPress={onPress}>
      <View style={{ width: 5, backgroundColor: color }} />
      <View style={{ flex: 1, padding: 14, gap: 6 }}>
        <View style={s.row}>
          <View style={s.rowGap}><Avatar name={order.customer} size={36} color={color} /><View><Text style={s.bold}>{order.customer}</Text><Text style={s.muted}>#{order.number} · {ago(order.created_at)}</Text></View></View>
          <Text style={[s.bold, { fontSize: 16 }]}>{money(order.total)}</Text>
        </View>
        <View style={s.row}><Badge status={order.status} /><Text style={s.muted}>{order.items_count} article(s)</Text></View>
      </View>
    </Pressable>
  );
}

const FILTERS = ['all', 'pending', 'processing', 'shipped', 'completed', 'cancelled'];

export function OrdersScreen({ navigation, route }: any) {
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState(''); // search text actually sent (on submit)
  const [orders, setOrders] = useState<Order[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => { if (route.params?.status) setStatus(route.params.status); }, [route.params?.status]);

  const fetchPage = useCallback(async (p: number) => {
    setLoading(true);
    try {
      const res = await api<{ data: Order[]; current_page: number; last_page: number; total: number }>(
        `/orders?status=${status}&search=${encodeURIComponent(applied)}&page=${p}`);
      setOrders(prev => (p === 1 ? res.data : [...prev, ...res.data]));
      setPage(res.current_page); setLastPage(res.last_page); setTotal(res.total);
    } catch (e) { fail(e); } finally { setLoading(false); }
  }, [status, applied]);

  const reload = useCallback(() => fetchPage(1), [fetchPage]);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Hero title="Commandes" subtitle={`${total} commande(s)`}>
        <View style={s.searchBox}>
          <Ico n="search" size={18} color="#94a3b8" />
          <TextInput style={{ flex: 1, color: INK, padding: 0 }} placeholder="Nom, téléphone ou numéro" placeholderTextColor="#94a3b8" value={search} onChangeText={setSearch}
            onSubmitEditing={() => setApplied(search.trim())} returnKeyType="search" />
          {search !== '' && <Pressable onPress={() => { setSearch(''); setApplied(''); }} hitSlop={8}><Ico n="close-circle" size={18} color="#94a3b8" /></Pressable>}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
          {FILTERS.map(f => (
            <Pressable key={f} onPress={() => setStatus(f)} style={[s.chipHero, status === f && { backgroundColor: '#fff' }]}>
              <Text style={[s.chipHeroText, status === f && { color: GREEN }]}>{f === 'all' ? 'Toutes' : STATUSES[f].label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </Hero>
      <FlatList
        contentContainerStyle={{ padding: 16 }}
        data={orders}
        keyExtractor={o => String(o.id)}
        refreshControl={<RefreshControl refreshing={loading && page === 1} onRefresh={reload} />}
        onEndReachedThreshold={0.4}
        onEndReached={() => { if (!loading && page < lastPage) fetchPage(page + 1); }}
        ListFooterComponent={loading && page > 1 ? <ActivityIndicator color={GREEN} /> : null}
        ListEmptyComponent={!loading ? <Empty icon="file-tray-outline" text="Aucune commande" /> : null}
        renderItem={({ item }) => <OrderRow order={item} onPress={() => navigation.navigate('OrderDetail', { id: item.id })} />}
      />
    </View>
  );
}

// Ready-made messages so the seller never types the same thing twice.
const customerMessage = (o: Order) => {
  const hello = `Bonjour ${o.customer}, au sujet de votre commande ${o.number} (${money(o.total)}) : `;
  const byStatus: Record<string, string> = {
    pending: 'pouvez-vous la confirmer ainsi que votre adresse de livraison ?',
    processing: 'elle est en cours de préparation.',
    shipped: 'elle est en route. Merci de rester joignable.',
    completed: 'merci pour votre achat ! À bientôt.',
    cancelled: 'elle a été annulée. Contactez-nous pour toute question.',
  };
  return hello + (byStatus[o.status] || '');
};

const courierText = (o: Order) => [
  `LIVRAISON - Commande ${o.number}`,
  `Client : ${o.customer}`,
  `Téléphone : ${o.phone || '-'}`,
  `Adresse : ${o.address || '-'}`,
  '',
  ...(o.items || []).map(i => `${i.quantity} x ${i.name}`),
  '',
  o.payment_status === 'paid' ? 'Déjà payée : rien à encaisser.' : `À encaisser : ${money(o.total)}`,
  o.notes ? `Note : ${o.notes}` : '',
].filter((l, i, arr) => l !== '' || arr[i - 1] !== '').join('\n').trim();

const STEPS = ['pending', 'processing', 'shipped', 'completed'];
const STEP_LABEL: Record<string, string> = { pending: 'Attente', processing: 'Prépa.', shipped: 'Expédiée', completed: 'Livrée' };

// Variants may arrive as an object or (older orders) as a JSON string; never spread a string into characters.
const variantText = (v: unknown): string => {
  let o: any = v;
  if (typeof o === 'string') { try { o = JSON.parse(o); } catch { return o; } }
  return o && typeof o === 'object' ? Object.entries(o).map(([k, x]) => `${k}: ${x}`).join(' · ') : '';
};

export function OrderDetailScreen({ route }: any) {
  const [order, setOrder] = useState<Order | null>(null);

  useEffect(() => { api<Order>(`/orders/${route.params.id}`).then(setOrder).catch(fail); }, [route.params.id]);

  const setStatus = (status: string) =>
    api<Order>(`/orders/${route.params.id}/status`, { method: 'POST', body: { status } }).then(setOrder).catch(fail);

  const setPaid = (paid: boolean) =>
    api<Order>(`/orders/${route.params.id}/payment`, { method: 'POST', body: { paid } }).then(setOrder).catch(fail);

  if (!order) return <View style={s.center}><ActivityIndicator color={GREEN} /></View>;
  const paid = order.payment_status === 'paid';
  const wa = (order.whatsapp || order.phone || '').replace(/\D/g, '');
  const stepIdx = STEPS.indexOf(order.status);
  const next = stepIdx >= 0 && stepIdx < STEPS.length - 1 ? STEPS[stepIdx + 1] : null;

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
        <View style={s.card}>
          <View style={s.row}><Text style={s.title}>#{order.number}</Text><Badge status={order.status} /></View>
          {order.status === 'cancelled' ? (
            <Text style={{ color: '#ef4444', fontWeight: '700', marginTop: 6 }}>Cette commande est annulée</Text>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14 }}>
              {STEPS.map((k, i) => (
                <React.Fragment key={k}>
                  <View style={{ alignItems: 'center' }}>
                    <View style={[s.step, i <= stepIdx && { backgroundColor: ACCENT, borderColor: ACCENT }]}>{i <= stepIdx ? <Ico n="checkmark" size={16} color="#fff" /> : <Text style={{ color: '#94a3b8', fontWeight: '800', fontSize: 12 }}>{i + 1}</Text>}</View>
                    <Text style={{ fontSize: 10, color: i <= stepIdx ? MID : '#94a3b8', marginTop: 4, fontWeight: '600' }}>{STEP_LABEL[k]}</Text>
                  </View>
                  {i < STEPS.length - 1 && <View style={{ flex: 1, height: 3, backgroundColor: i < stepIdx ? ACCENT : '#e2e8f0', marginBottom: 14 }} />}
                </React.Fragment>
              ))}
            </View>
          )}
        </View>

        <View style={s.card}>
          <View style={s.rowGap}>
            <Avatar name={order.customer} size={48} />
            <View style={{ flex: 1 }}>
              <Text style={s.bold}>{order.customer}</Text>
              <Text style={s.muted}>{order.phone}</Text>
            </View>
          </View>
          {order.address ? <View style={[s.rowGap, { marginTop: 6, gap: 6 }]}><Ico n="location-outline" size={18} color={MID} /><Text style={{ color: INK, flex: 1 }}>{order.address}</Text></View> : null}
          <View style={[s.row, { marginTop: 10 }]}>
            {order.phone && <Pressable style={[s.action, { backgroundColor: '#2563eb' }]} onPress={() => Linking.openURL(`tel:${order.phone}`)}><View style={s.btnIn}><Ico n="call" size={17} color="#fff" /><Text style={s.buttonText}>Appeler</Text></View></Pressable>}
            {wa !== '' && <Pressable style={[s.action, { backgroundColor: '#16a34a' }]} onPress={() => Linking.openURL(`https://wa.me/${wa}?text=${encodeURIComponent(customerMessage(order))}`)}><View style={s.btnIn}><Ico n="logo-whatsapp" size={17} color="#fff" /><Text style={s.buttonText}>WhatsApp</Text></View></Pressable>}
          </View>
        </View>

        <View style={s.card}>
          <Text style={s.section}>Articles</Text>
          {order.items?.map((i, idx) => (
            <View key={idx} style={[s.rowGap, { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eef2f0', alignItems: 'flex-start' }]}>
              {imageUrl(i.image) ? <Image source={{ uri: imageUrl(i.image)! }} style={s.itemImg} /> : <View style={[s.itemImg, { backgroundColor: '#e5ebe8', alignItems: 'center', justifyContent: 'center' }]}><Ico n="image-outline" size={22} color="#94a3b8" /></View>}
              <View style={{ flex: 1 }}>
                <View style={s.row}><Text style={{ flex: 1, color: INK, fontWeight: '600' }}>{i.name}</Text><Text style={s.bold}>{money(i.price * i.quantity)}</Text></View>
                <Text style={s.muted}>Quantité : {i.quantity}</Text>
                {variantText(i.variants) ? <Text style={s.muted}>{variantText(i.variants)}</Text> : null}
              </View>
            </View>
          ))}
          <View style={[s.row, { marginTop: 8 }]}><Text style={s.muted}>Livraison</Text><Text style={{ color: INK }}>{money(order.shipping || 0)}</Text></View>
          {order.discount ? <View style={s.row}><Text style={s.muted}>Remise</Text><Text style={{ color: '#16a34a' }}>- {money(order.discount)}</Text></View> : null}
          <View style={[s.row, { marginTop: 4 }]}><Text style={[s.bold, { fontSize: 17 }]}>Total</Text><Text style={[s.bold, { fontSize: 20, color: MID }]}>{money(order.total)}</Text></View>
          <Text style={s.muted}>Paiement : {order.payment_method === 'cod' ? 'à la livraison' : order.payment_method} · {paid ? 'payée' : 'non payée'}</Text>
          {order.notes ? <Text style={s.muted}>Note : {order.notes}</Text> : null}
        </View>

        <Pressable style={[s.action, { flex: 0, marginBottom: 10, backgroundColor: paid ? '#94a3b8' : '#059669' }]}
          onPress={() => Alert.alert(paid ? 'Annuler le paiement ?' : 'Confirmer le paiement ?', money(order.total), [{ text: 'Non', style: 'cancel' }, { text: 'Oui', onPress: () => setPaid(!paid) }])}>
          <View style={s.btnIn}><Ico n={paid ? 'arrow-undo-outline' : 'cash-outline'} size={18} color="#fff" /><Text style={s.buttonText}>{paid ? 'Marquer non payée' : 'Marquer comme payée'}</Text></View>
        </Pressable>
        <Pressable style={[s.action, { flex: 0, marginBottom: 14, backgroundColor: INK }]} onPress={() => Share.share({ message: courierText(order) }).catch(() => {})}>
          <View style={s.btnIn}><Ico n="bicycle-outline" size={18} color="#fff" /><Text style={s.buttonText}>Envoyer au livreur</Text></View>
        </Pressable>

        <Text style={[s.section, { marginTop: 4 }]}>Changer le statut</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {Object.entries(STATUSES).map(([key, st]) => (
            <Pressable key={key} disabled={key === order.status} onPress={() => setStatus(key)}
              style={[s.chip, { backgroundColor: key === order.status ? st.color : '#e5ebe8' }]}>
              <Text style={[s.chipText, key === order.status && { color: '#fff' }]}>{st.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      {next && (
        <View style={s.bottomBar}>
          <PrimaryButton label={`Passer à « ${STATUSES[next].label} »`} color={STATUSES[next].color} onPress={() => setStatus(next)} />
        </View>
      )}
    </View>
  );
}

// ─── Products ───────────────────────────────────────────────────────────

export function ProductsScreen({ navigation }: any) {
  const [products, setProducts] = useState<any[]>([]);
  const [cats, setCats] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState(''); // search text actually sent (on submit)
  const [cat, setCat] = useState<number | null>(null);
  const [filter, setFilter] = useState<'all' | 'out' | 'hidden'>('all');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  // Bulk selection: ticked ids, or every product matching the filters (allMatching)
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [allMatching, setAllMatching] = useState(false);

  const clearSelection = () => { setSelecting(false); setSelected([]); setAllMatching(false); };
  useEffect(() => { setSelected([]); setAllMatching(false); }, [applied, cat, filter]);

  const selectedCount = allMatching ? total : selected.length;
  const selection = allMatching
    ? { select_all: true, search: applied || null, filter, filter_category_id: cat }
    : { ids: selected };
  const toggle = (id: number) => {
    if (allMatching) { setAllMatching(false); setSelected(products.map(p => p.id).filter(i => i !== id)); return; }
    setSelected(prev => (prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]));
  };
  const openBulkEdit = () => navigation.navigate('BulkEdit', { selection, count: selectedCount });
  const bulkDelete = () =>
    Alert.alert(`Supprimer ${selectedCount} produit(s) ?`, 'Cette action est définitive.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => api('/products/bulk', { method: 'POST', body: { action: 'delete', ...selection } })
        .then((r: any) => { ToastAndroid.show(r.message, ToastAndroid.LONG); clearSelection(); reload(); }).catch(fail) },
    ]);

  useEffect(() => { SecureStore.getItemAsync('products_view').then(v => v === 'list' && setView('list')).catch(() => {}); }, []);

  const changeView = (v: 'grid' | 'list') => { setView(v); SecureStore.setItemAsync('products_view', v).catch(() => {}); };

  const fetchPage = useCallback(async (p: number) => {
    setLoading(true);
    try {
      const q = `search=${encodeURIComponent(applied)}&page=${p}&filter=${filter}${cat ? `&category_id=${cat}` : ''}`;
      const res = await api<{ data: any[]; current_page: number; last_page: number; total: number }>(`/products?${q}`);
      setProducts(prev => (p === 1 ? res.data : [...prev, ...res.data]));
      setPage(res.current_page); setLastPage(res.last_page); setTotal(res.total);
    } catch (e) { fail(e); } finally { setLoading(false); }
  }, [applied, cat, filter]);

  const reload = useCallback(() => fetchPage(1), [fetchPage]);

  useFocusEffect(useCallback(() => { reload(); api('/categories').then(setCats).catch(() => {}); }, [reload]));

  const patch = (p: any, body: object) =>
    api(`/products/${p.id}`, { method: 'POST', body }).then(reload).catch(fail);

  const remove = (p: any) =>
    Alert.alert('Supprimer ce produit ?', p.name, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => api(`/products/${p.id}`, { method: 'DELETE' }).then(reload).catch(fail) },
    ]);

  const Actions = ({ item }: { item: any }) => (
    <View style={s.pactions}>
      <Pressable onPress={() => patch(item, { is_active: !item.is_active })} hitSlop={6}><Ico n={item.is_active ? 'eye-outline' : 'eye-off-outline'} size={22} color={MID} /></Pressable>
      {item.stock !== 0 && <Pressable onPress={() => patch(item, { stock: 0 })} hitSlop={6}><Ico n="ban-outline" size={22} color="#f59e0b" /></Pressable>}
      <Pressable onPress={() => navigation.navigate('ProductForm', { id: item.id })} hitSlop={6}><Ico n="create-outline" size={22} color="#2563eb" /></Pressable>
      <Pressable onPress={() => remove(item)} hitSlop={6}><Ico n="trash-outline" size={22} color="#ef4444" /></Pressable>
    </View>
  );

  const Thumb = ({ item, style }: { item: any; style: any }) => {
    const img = imageUrl(item.cover_image);
    return img ? <Image source={{ uri: img }} style={style} /> : <View style={[style, { backgroundColor: '#e5ebe8', alignItems: 'center', justifyContent: 'center' }]}><Ico n="image-outline" size={28} color="#94a3b8" /></View>;
  };

  const FilterChip = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => (
    <Pressable onPress={onPress} style={[s.chipHero, on && { backgroundColor: '#fff' }]}><Text style={[s.chipHeroText, on && { color: GREEN }]}>{label}</Text></Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Hero title="Produits" subtitle={`${total} produit(s)`}
        right={
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable onPress={() => navigation.navigate('BulkEdits')} style={s.viewBtn}><Ico n="time-outline" size={20} color="#fff" /></Pressable>
            <Pressable onPress={() => (selecting ? clearSelection() : setSelecting(true))} style={[s.viewBtn, selecting && { backgroundColor: '#fff' }]}>
              <Ico n="checkbox-outline" size={20} color={selecting ? GREEN : '#fff'} />
            </Pressable>
            {(['grid', 'list'] as const).map(v => (
              <Pressable key={v} onPress={() => changeView(v)} style={[s.viewBtn, view === v && { backgroundColor: '#fff' }]}>
                <Ico n={v === 'grid' ? 'grid-outline' : 'list-outline'} size={20} color={view === v ? GREEN : '#fff'} />
              </Pressable>
            ))}
          </View>
        }>
        <View style={s.searchBox}>
          <Ico n="search" size={18} color="#94a3b8" />
          <TextInput style={{ flex: 1, color: INK, padding: 0 }} placeholder="Rechercher un produit" placeholderTextColor="#94a3b8" value={search} onChangeText={setSearch}
            onSubmitEditing={() => setApplied(search.trim())} returnKeyType="search" />
          {search !== '' && <Pressable onPress={() => { setSearch(''); setApplied(''); }} hitSlop={8}><Ico n="close-circle" size={18} color="#94a3b8" /></Pressable>}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
          <FilterChip label="Tous" on={filter === 'all' && cat === null} onPress={() => { setFilter('all'); setCat(null); }} />
          <FilterChip label="En rupture" on={filter === 'out'} onPress={() => setFilter(filter === 'out' ? 'all' : 'out')} />
          <FilterChip label="Masqués" on={filter === 'hidden'} onPress={() => setFilter(filter === 'hidden' ? 'all' : 'hidden')} />
          {cats.map(c => <FilterChip key={c.id} label={c.name} on={cat === c.id} onPress={() => setCat(cat === c.id ? null : c.id)} />)}
        </ScrollView>
      </Hero>
      <FlatList
        key={view}
        numColumns={view === 'grid' ? 2 : 1}
        columnWrapperStyle={view === 'grid' ? { gap: 12 } : undefined}
        contentContainerStyle={{ padding: 16, paddingBottom: 100, gap: 12 }}
        data={products}
        keyExtractor={p => String(p.id)}
        refreshControl={<RefreshControl refreshing={loading && page === 1} onRefresh={reload} />}
        onEndReachedThreshold={0.4}
        onEndReached={() => { if (!loading && page < lastPage) fetchPage(page + 1); }}
        ListFooterComponent={loading && page > 1 ? <ActivityIndicator color={GREEN} /> : null}
        ListEmptyComponent={!loading ? <Empty icon="pricetags-outline" text="Aucun produit trouvé." /> : null}
        renderItem={({ item }) => {
          const out = item.stock === 0;
          const catName = cats.find(c => c.id === item.category_id)?.name;
          const isSel = selecting && (allMatching || selected.includes(item.id));
          if (view === 'list') {
            return (
              <View style={[s.card, { marginBottom: 0, opacity: item.is_active ? 1 : 0.6 }, isSel && s.selCard]}>
                <Pressable style={s.rowGap} onPress={() => (selecting ? toggle(item.id) : navigation.navigate('ProductForm', { id: item.id }))}>
                  {selecting && <Ico n={isSel ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={isSel ? ACCENT : '#94a3b8'} />}
                  <Thumb item={item} style={s.listImg} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.bold} numberOfLines={2}>{item.name}</Text>
                    <View style={s.rowGap}>
                      <Text style={[s.bold, { color: MID }]}>{money(Number(item.sale_price || item.price))}</Text>
                      {item.sale_price ? <Text style={[s.muted, { textDecorationLine: 'line-through' }]}>{money(Number(item.price))}</Text> : null}
                    </View>
                    <Text style={[s.muted, out && { color: '#ef4444', fontWeight: '700' }]}>{out ? 'Rupture de stock' : `Stock : ${item.stock}`}{catName ? ` · ${catName}` : ''}{!item.is_active ? ' · Masqué' : ''}</Text>
                  </View>
                </Pressable>
                {!selecting && <View style={{ borderTopWidth: 1, borderTopColor: '#eef2f0', marginTop: 8 }}><Actions item={item} /></View>}
              </View>
            );
          }
          return (
            <View style={[s.pcard, !item.is_active && { opacity: 0.6 }, isSel && s.selCard]}>
              <Pressable onPress={() => (selecting ? toggle(item.id) : navigation.navigate('ProductForm', { id: item.id }))}>
                <Thumb item={item} style={s.pimg} />
                {selecting && <View style={s.selMark}><Ico n={isSel ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={isSel ? ACCENT : '#fff'} /></View>}
                {out && <View style={[s.ribbon, { backgroundColor: '#ef4444' }]}><Text style={s.ribbonText}>RUPTURE</Text></View>}
                {!item.is_active && <View style={[s.ribbon, { backgroundColor: '#64748b' }]}><Text style={s.ribbonText}>MASQUÉ</Text></View>}
                <View style={{ padding: 10 }}>
                  <Text style={s.bold} numberOfLines={2}>{item.name}</Text>
                  <Text style={[s.bold, { color: MID, marginTop: 2 }]}>{money(Number(item.sale_price || item.price))}</Text>
                  {item.sale_price ? <Text style={[s.muted, { textDecorationLine: 'line-through' }]}>{money(Number(item.price))}</Text> : null}
                  <Text style={s.muted}>Stock : {item.stock}</Text>
                </View>
              </Pressable>
              {!selecting && <Actions item={item} />}
            </View>
          );
        }}
      />
      {selecting ? (
        <View style={s.selBar}>
          <View style={s.row}>
            <Text style={[s.bold, { color: '#fff' }]}>
              {allMatching ? `Les ${total} produits${cat ? ' de la catégorie' : ''} sont sélectionnés` : `${selected.length} sélectionné(s)`}
            </Text>
            <Pressable onPress={clearSelection} hitSlop={8}><Ico n="close" size={22} color="#fff" /></Pressable>
          </View>
          <View style={[s.rowGap, { marginTop: 10, gap: 8 }]}>
            <Pressable style={s.selBtn} onPress={() => { if (allMatching) { setAllMatching(false); setSelected([]); } else setAllMatching(true); }}>
              <Text style={s.selBtnText}>{allMatching ? 'Aucun' : `Tout (${total})`}</Text>
            </Pressable>
            <Pressable style={[s.selBtn, { backgroundColor: ACCENT, flex: 1 }, selectedCount === 0 && { opacity: 0.5 }]} disabled={selectedCount === 0} onPress={openBulkEdit}>
              <Text style={[s.selBtnText, { color: '#fff' }]}>Modifier (prix, promo…)</Text>
            </Pressable>
            <Pressable style={[s.selBtn, { backgroundColor: '#ef4444' }, selectedCount === 0 && { opacity: 0.5 }]} disabled={selectedCount === 0} onPress={bulkDelete}>
              <Ico n="trash-outline" size={18} color="#fff" />
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable style={s.fab} onPress={() => navigation.navigate('ProductForm', {})}>
          <LinearGradient colors={[ACCENT, MID]} style={s.fabInner}><Ico n="add" size={32} color="#fff" /></LinearGradient>
        </Pressable>
      )}
    </View>
  );
}

export function ProductFormScreen({ route, navigation }: any) {
  const id = route.params?.id;
  const [f, setF] = useState({ name: '', description: '', price: '', sale_price: '', stock: '10', category_id: null as number | null, is_active: true });
  const [cats, setCats] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null); // local uri of a newly picked photo
  const [currentImage, setCurrentImage] = useState<string | null>(null);
  const [origDesc, setOrigDesc] = useState('');

  const pickPhoto = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('Permission refusée', "Autorisez l'accès dans les réglages du téléphone.");
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled) setPhoto(res.assets[0].uri);
  };

  useEffect(() => {
    api('/categories').then(setCats).catch(fail);
    if (id) {
      api(`/products/${id}`).then(p => {
        setF({
          name: p.name, description: htmlToText(p.description), price: String(p.price), sale_price: p.sale_price ? String(p.sale_price) : '',
          stock: String(p.stock), category_id: p.category_id, is_active: !!p.is_active,
        });
        setCurrentImage(p.cover_image);
        setOrigDesc(htmlToText(p.description));
      }).catch(fail);
    }
    navigation.setOptions({ title: id ? 'Modifier le produit' : 'Nouveau produit' });
  }, [id]);

  const save = async () => {
    setSaving(true);
    try {
      const body = new FormData();
      body.append('name', f.name);
      // Untouched descriptions are not sent, so the web editor's formatting survives.
      if (!id || f.description !== origDesc) body.append('description', textToHtml(f.description));
      body.append('price', f.price);
      body.append('stock', f.stock);
      if (f.sale_price !== '') body.append('sale_price', f.sale_price);
      if (f.category_id) body.append('category_id', String(f.category_id));
      body.append('is_active', f.is_active ? '1' : '0');
      if (photo) body.append('image', { uri: photo, name: 'photo.jpg', type: 'image/jpeg' } as any);
      await api(id ? `/products/${id}` : '/products', { method: 'POST', body });
      navigation.goBack();
    } catch (e) { fail(e); } finally { setSaving(false); }
  };

  const shareProduct = async () => {
    try {
      const { store } = await api('/me');
      await Share.share({ message: `${f.name} - ${money(Number(f.sale_price || f.price))}\n${store.url}/product/${id}` });
    } catch (e) { fail(e); }
  };

  const shown = photo || imageUrl(currentImage);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: BG }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={[s.card, { alignItems: 'center' }]}>
        <Pressable onPress={() => pickPhoto(false)}>
          {shown ? <Image source={{ uri: shown }} style={s.photo} /> : <View style={[s.photo, s.photoEmpty]}><Ico n="camera-outline" size={38} color="#94a3b8" /><Text style={s.muted}>Ajouter une photo</Text></View>}
        </Pressable>
        <View style={[s.rowGap, { marginTop: 10 }]}>
          <Pressable style={s.chip} onPress={() => pickPhoto(false)}><View style={s.btnIn}><Ico n="images-outline" size={16} color="#334155" /><Text style={s.chipText}>Galerie</Text></View></Pressable>
          <Pressable style={s.chip} onPress={() => pickPhoto(true)}><View style={s.btnIn}><Ico n="camera-outline" size={16} color="#334155" /><Text style={s.chipText}>Appareil photo</Text></View></Pressable>
        </View>
      </View>
      <View style={s.card}>
        <Field label="Nom du produit *" value={f.name} onChangeText={v => setF({ ...f, name: v })} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><Field label="Prix *" keyboardType="numeric" value={f.price} onChangeText={v => setF({ ...f, price: v })} /></View>
          <View style={{ flex: 1 }}><Field label="Prix promo" keyboardType="numeric" value={f.sale_price} onChangeText={v => setF({ ...f, sale_price: v })} /></View>
        </View>
        <Field label="Stock *" keyboardType="numeric" value={f.stock} onChangeText={v => setF({ ...f, stock: v })} />
        <Field label="Description" multiline style={[s.input, { minHeight: 90, textAlignVertical: 'top' }]} value={f.description} onChangeText={v => setF({ ...f, description: v })} />
      </View>
      <View style={s.card}>
        <Text style={s.section}>Catégorie</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {cats.map(c => (
            <Pressable key={c.id} style={[s.chip, f.category_id === c.id && { backgroundColor: ACCENT }]}
              onPress={() => setF({ ...f, category_id: f.category_id === c.id ? null : c.id })}>
              <Text style={[s.chipText, f.category_id === c.id && { color: '#fff' }]}>{c.name}</Text>
            </Pressable>
          ))}
        </View>
        <View style={[s.row, { marginTop: 16 }]}>
          <Text style={s.bold}>Visible dans la boutique</Text>
          <Switch value={f.is_active} onValueChange={v => setF({ ...f, is_active: v })} trackColor={{ true: ACCENT }} />
        </View>
      </View>
      <PrimaryButton label={saving ? 'Enregistrement…' : 'Enregistrer'} disabled={saving} onPress={save} />
      {id ? <PrimaryButton label="Partager ce produit" color={INK} onPress={shareProduct} /> : null}
    </ScrollView>
  );
}

// ─── Bulk edits: several products at once, with history, restore and schedule ─

const pad = (n: number) => String(n).padStart(2, '0');
const fmtDate = (d?: string | Date | null) => {
  if (!d) return '';
  const x = new Date(d);
  return `${pad(x.getDate())}/${pad(x.getMonth() + 1)}/${x.getFullYear()} ${pad(x.getHours())}:${pad(x.getMinutes())}`;
};
/** "25/12/2026 18:00" (or without the time: midnight) → Date, in the phone's time. */
const parseDate = (t: string): Date | null => {
  const m = t.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2})[:hH](\d{2}))?$/);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0));
  return isNaN(d.getTime()) ? null : d;
};
const END_PRESETS = [['', 'Pas de fin'], ['tonight', 'Ce soir 23:59'], ['3', '3 jours'], ['7', '7 jours'], ['30', '30 jours'], ['custom', 'Date précise']];
const endFromPreset = (preset: string, custom: string): Date | null | 'invalid' => {
  if (!preset) return null;
  if (preset === 'custom') return parseDate(custom) || 'invalid';
  const d = new Date();
  if (preset === 'tonight') { d.setHours(23, 59, 0, 0); return d; }
  d.setDate(d.getDate() + Number(preset));
  return d;
};

export function BulkEditScreen({ route, navigation }: any) {
  const { selection, count } = route.params || {};
  const [cats, setCats] = useState<any[]>([]);
  const [label, setLabel] = useState('');
  const [saleMode, setSaleMode] = useState('none');
  const [saleValue, setSaleValue] = useState('');
  const [priceMode, setPriceMode] = useState('none');
  const [priceValue, setPriceValue] = useState('');
  const [catMode, setCatMode] = useState('none');
  const [catIds, setCatIds] = useState<number[]>([]);
  const [descMode, setDescMode] = useState('none');
  const [descValue, setDescValue] = useState('');
  const [stockMode, setStockMode] = useState('none');
  const [stockValue, setStockValue] = useState('');
  const [statusMode, setStatusMode] = useState('none');
  const [startMode, setStartMode] = useState('now');
  const [startText, setStartText] = useState('');
  const [endPreset, setEndPreset] = useState('');
  const [endText, setEndText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: `Modifier ${count} produit(s)` });
    api('/categories').then(setCats).catch(fail);
  }, []);

  const submit = async () => {
    const changes: Record<string, unknown> = {};
    if (saleMode === 'remove') changes.sale_price = { mode: 'remove' };
    else if (saleMode !== 'none' && saleValue !== '') changes.sale_price = { mode: saleMode, value: saleValue };
    if (priceMode !== 'none' && priceValue !== '') changes.price = { mode: priceMode, value: priceValue };
    if (catMode !== 'none' && catIds.length) changes.categories = { mode: catMode, ids: catIds };
    if (descMode !== 'none' && (descMode === 'replace' || descValue.trim() !== '')) changes.description = { mode: descMode, value: textToHtml(descValue) };
    if (stockMode !== 'none' && stockValue !== '') changes.stock = { mode: stockMode, value: stockValue };
    if (statusMode !== 'none') changes.is_active = { mode: 'set', value: statusMode === 'active' };
    if (!Object.keys(changes).length) return Alert.alert('Rien à modifier', 'Choisissez au moins un champ à modifier.');

    let startsAt: Date | null = null;
    if (startMode === 'later') {
      startsAt = parseDate(startText);
      if (!startsAt) return Alert.alert('Date de début', 'Écrivez la date au format JJ/MM/AAAA HH:MM, par exemple 24/12/2026 08:00.');
    }
    const end = endFromPreset(endPreset, endText);
    if (end === 'invalid') return Alert.alert('Date de fin', 'Écrivez la date au format JJ/MM/AAAA HH:MM, par exemple 31/12/2026 23:59.');

    setSaving(true);
    try {
      const r = await api('/products/bulk', {
        method: 'POST',
        body: { action: 'edit', ...selection, label: label || null, changes, starts_at: startsAt?.toISOString() ?? null, ends_at: end ? end.toISOString() : null },
      });
      Alert.alert('C’est fait', r.message);
      navigation.goBack();
    } catch (e) { fail(e); } finally { setSaving(false); }
  };

  const ValueField = ({ mode, value, onChange, placeholder }: { mode: string; value: string; onChange: (v: string) => void; placeholder: string }) =>
    mode === 'none' || mode === 'remove' ? null : (
      <TextInput style={[s.input, { marginTop: 8 }]} keyboardType="numeric" value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor="#94a3b8" />
    );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: BG }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <Text style={s.muted}>Seuls les champs choisis sont modifiés. Les anciennes valeurs sont gardées : vous pourrez tout restaurer depuis l’historique.</Text>
        <Field label="Nom de la modification (facultatif)" value={label} onChangeText={setLabel} placeholder="Ex. : Promo Noël" />
      </View>

      <View style={s.card}>
        <Text style={s.section}>Prix promo</Text>
        <Chips label="" value={saleMode} onChange={setSaleMode}
          options={[['none', 'Ne pas modifier'], ['set', 'Même prix promo'], ['percent_off', '% de réduction'], ['remove', 'Retirer (fin de promo)']]} />
        {ValueField({ mode: saleMode, value: saleValue, onChange: setSaleValue, placeholder: saleMode === 'percent_off' ? 'Ex. : 20 (pour -20 %)' : 'Nouveau prix promo' })}
        {saleMode !== 'none' && <Text style={[s.muted, { marginTop: 6 }]}>{saleMode === 'remove' ? 'Les produits reviennent à leur prix normal.' : 'Le prix normal ne change pas et reste affiché barré.'}</Text>}
      </View>

      <View style={s.card}>
        <Text style={s.section}>Prix normal</Text>
        <Chips label="" value={priceMode} onChange={setPriceMode}
          options={[['none', 'Ne pas modifier'], ['set', 'Même prix'], ['increase_percent', '+ %'], ['decrease_percent', '- %'], ['increase_amount', '+ montant'], ['decrease_amount', '- montant']]} />
        {ValueField({ mode: priceMode, value: priceValue, onChange: setPriceValue, placeholder: priceMode.endsWith('percent') ? 'Pourcentage' : 'Montant' })}
      </View>

      <View style={s.card}>
        <Text style={s.section}>Catégories</Text>
        <Chips label="" value={catMode} onChange={setCatMode} options={[['none', 'Ne pas modifier'], ['replace', 'Remplacer par'], ['add', 'Ajouter'], ['remove', 'Retirer']]} />
        {catMode !== 'none' && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {cats.map(c => {
              const on = catIds.includes(c.id);
              return (
                <Pressable key={c.id} style={[s.chip, on && { backgroundColor: ACCENT }]} onPress={() => setCatIds(on ? catIds.filter(i => i !== c.id) : [...catIds, c.id])}>
                  <Text style={[s.chipText, on && { color: '#fff' }]}>{c.name}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      <View style={s.card}>
        <Text style={s.section}>Description</Text>
        <Chips label="" value={descMode} onChange={setDescMode} options={[['none', 'Ne pas modifier'], ['replace', 'Remplacer'], ['prepend', 'Ajouter au début'], ['append', 'Ajouter à la fin']]} />
        {descMode !== 'none' && (
          <TextInput style={[s.input, { minHeight: 90, textAlignVertical: 'top', marginTop: 8 }]} multiline value={descValue} onChangeText={setDescValue} placeholder="Texte…" placeholderTextColor="#94a3b8" />
        )}
      </View>

      <View style={s.card}>
        <Text style={s.section}>Stock</Text>
        <Chips label="" value={stockMode} onChange={setStockMode} options={[['none', 'Ne pas modifier'], ['set', 'Mettre à'], ['increase', 'Ajouter'], ['decrease', 'Retirer']]} />
        {ValueField({ mode: stockMode, value: stockValue, onChange: setStockValue, placeholder: 'Quantité' })}
      </View>

      <View style={s.card}>
        <Text style={s.section}>Visibilité</Text>
        <Chips label="" value={statusMode} onChange={setStatusMode} options={[['none', 'Ne pas modifier'], ['active', 'Visible'], ['inactive', 'Masqué']]} />
      </View>

      <View style={s.card}>
        <Text style={s.section}>Programmation</Text>
        <Chips label="Début" value={startMode} onChange={setStartMode} options={[['now', 'Maintenant'], ['later', 'Plus tard']]} />
        {startMode === 'later' && (
          <TextInput style={[s.input, { marginTop: 8 }]} value={startText} onChangeText={setStartText} placeholder="JJ/MM/AAAA HH:MM" placeholderTextColor="#94a3b8" />
        )}
        <Chips label="Fin : retour automatique aux anciennes valeurs" value={endPreset} onChange={setEndPreset} options={END_PRESETS} />
        {endPreset === 'custom' && (
          <TextInput style={[s.input, { marginTop: 8 }]} value={endText} onChangeText={setEndText} placeholder="JJ/MM/AAAA HH:MM" placeholderTextColor="#94a3b8" />
        )}
        {endPreset !== '' && endPreset !== 'custom' && (() => { const d = endFromPreset(endPreset, ''); return d && d !== 'invalid' ? <Text style={[s.muted, { marginTop: 6 }]}>Fin le {fmtDate(d)}</Text> : null; })()}
      </View>

      <PrimaryButton label={saving ? 'Enregistrement…' : startMode === 'later' ? `Programmer pour ${count} produit(s)` : `Appliquer à ${count} produit(s)`} disabled={saving} onPress={submit} />
    </ScrollView>
  );
}

const EDIT_STATUS: Record<string, { label: string; color: string }> = {
  applied: { label: 'Appliquée', color: '#10b981' },
  scheduled: { label: 'Programmée', color: '#3b82f6' },
  reverted: { label: 'Restaurée', color: '#64748b' },
  cancelled: { label: 'Annulée', color: '#94a3b8' },
};

export function BulkEditsScreen() {
  const [edits, setEdits] = useState<any[]>([]);
  const [names, setNames] = useState<{ categories: Record<string, string>; taxes: Record<string, string> }>({ categories: {}, taxes: {} });
  const [loading, setLoading] = useState(true);
  const [endFor, setEndFor] = useState<any | null>(null);
  const [endPreset, setEndPreset] = useState('7');
  const [endText, setEndText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api('/products/bulk-edits');
      setEdits(r.data);
      setNames({ categories: r.categories || {}, taxes: r.taxes || {} });
    } catch (e) { fail(e); } finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const describe = (c: any): string[] => {
    const out: string[] = [];
    if (c.sale_price) out.push(c.sale_price.mode === 'remove' ? 'Prix promo retiré' : c.sale_price.mode === 'set' ? `Prix promo : ${money(c.sale_price.value)}` : `Prix promo : -${c.sale_price.value} %`);
    if (c.price) {
      const v = c.price.value;
      out.push({ set: `Prix : ${money(v)}`, increase_percent: `Prix : +${v} %`, decrease_percent: `Prix : -${v} %`, increase_amount: `Prix : +${money(v)}`, decrease_amount: `Prix : -${money(v)}` }[c.price.mode as string] || 'Prix modifié');
    }
    if (c.categories) {
      const list = (c.categories.ids || []).map((id: number) => names.categories[id] || `#${id}`).join(', ');
      out.push({ replace: 'Catégories : ', add: 'Catégories ajoutées : ', remove: 'Catégories retirées : ' }[c.categories.mode as string] + list);
    }
    if (c.description) out.push('Description modifiée');
    if (c.stock) out.push({ set: `Stock : ${c.stock.value}`, increase: `Stock +${c.stock.value}`, decrease: `Stock -${c.stock.value}` }[c.stock.mode as string] || 'Stock modifié');
    if (c.tax_id) out.push(c.tax_id.value ? `Taxe : ${names.taxes[c.tax_id.value] || c.tax_id.value}` : 'Taxe retirée');
    if (c.is_active) out.push(c.is_active.value ? 'Produits visibles' : 'Produits masqués');
    return out;
  };

  const revert = (e: any) => {
    const scheduled = e.status === 'scheduled';
    Alert.alert(scheduled ? 'Annuler la programmation ?' : 'Restaurer les produits ?',
      scheduled ? 'Les produits ne seront pas modifiés.' : `Les ${e.product_count} produit(s) reprennent les valeurs d’avant cette modification. Un produit modifié à la main entre-temps n’est pas écrasé.`,
      [
        { text: 'Non', style: 'cancel' },
        { text: scheduled ? 'Annuler la programmation' : 'Restaurer', onPress: () => api(`/products/bulk-edits/${e.id}/revert`, { method: 'POST' })
          .then((r: any) => { Alert.alert('C’est fait', r.message); load(); }).catch(fail) },
      ]);
  };

  const saveEnd = async (clear: boolean) => {
    const end = clear ? null : endFromPreset(endPreset, endText);
    if (end === 'invalid') return Alert.alert('Date de fin', 'Écrivez la date au format JJ/MM/AAAA HH:MM.');
    try {
      await api(`/products/bulk-edits/${endFor.id}/end`, { method: 'POST', body: { ends_at: end ? end.toISOString() : null } });
      setEndFor(null);
      load();
    } catch (e) { fail(e); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <FlatList
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        data={edits}
        keyExtractor={e => String(e.id)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListHeaderComponent={<Text style={[s.muted, { marginBottom: 12 }]}>« Restaurer » remet les produits comme avant la modification (par exemple à la fin d’une promo).</Text>}
        ListEmptyComponent={!loading ? <Empty icon="time-outline" text="Aucune modification groupée pour le moment." /> : null}
        renderItem={({ item: e }) => {
          const st = EDIT_STATUS[e.status] || EDIT_STATUS.applied;
          const active = e.status === 'applied' || e.status === 'scheduled';
          return (
            <View style={s.card}>
              <View style={s.row}>
                <Text style={[s.bold, { flex: 1 }]} numberOfLines={2}>{e.label || 'Modification groupée'}</Text>
                <View style={{ backgroundColor: st.color, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{st.label}</Text></View>
              </View>
              <Text style={s.muted}>{e.product_count} produit(s) · {fmtDate(e.created_at)}</Text>
              {describe(e.changes).map((l, i) => <Text key={i} style={{ color: INK, fontSize: 13 }}>• {l}</Text>)}
              {e.status === 'scheduled' && <Text style={[s.muted, { color: '#2563eb' }]}>Début le {fmtDate(e.starts_at)}</Text>}
              {e.ends_at && active && <Text style={[s.muted, { color: '#d97706' }]}>Fin automatique le {fmtDate(e.ends_at)}</Text>}
              {e.status === 'reverted' && <Text style={s.muted}>Restaurée le {fmtDate(e.reverted_at)}</Text>}
              {active && (
                <View style={[s.rowGap, { marginTop: 8, gap: 8 }]}>
                  <Pressable style={s.chip} onPress={() => { setEndFor(e); setEndPreset(e.ends_at ? 'custom' : '7'); setEndText(e.ends_at ? fmtDate(e.ends_at) : ''); }}>
                    <View style={s.btnIn}><Ico n="calendar-outline" size={16} color="#334155" /><Text style={s.chipText}>{e.ends_at ? 'Changer la fin' : 'Programmer la fin'}</Text></View>
                  </Pressable>
                  <Pressable style={[s.chip, { backgroundColor: GREEN }]} onPress={() => revert(e)}>
                    <View style={s.btnIn}><Ico n="arrow-undo-outline" size={16} color="#fff" /><Text style={[s.chipText, { color: '#fff' }]}>{e.status === 'scheduled' ? 'Annuler' : 'Restaurer'}</Text></View>
                  </Pressable>
                </View>
              )}
            </View>
          );
        }}
      />
      <Modal visible={!!endFor} transparent animationType="fade" onRequestClose={() => setEndFor(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 }}>
          <View style={s.card}>
            <Text style={s.section}>Fin automatique</Text>
            <Text style={s.muted}>À cette date, les produits reprennent leurs anciennes valeurs.</Text>
            <Chips label="" value={endPreset} onChange={setEndPreset} options={END_PRESETS.filter(([v]) => v !== '')} />
            {endPreset === 'custom' && (
              <TextInput style={[s.input, { marginTop: 8 }]} value={endText} onChangeText={setEndText} placeholder="JJ/MM/AAAA HH:MM" placeholderTextColor="#94a3b8" />
            )}
            <PrimaryButton label="Enregistrer" onPress={() => saveEnd(false)} />
            {endFor?.ends_at ? <PrimaryButton label="Supprimer la fin automatique" color="#64748b" onPress={() => saveEnd(true)} /> : null}
            <Pressable onPress={() => setEndFor(null)} style={{ alignItems: 'center', padding: 10 }}><Text style={s.link}>Fermer</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Settings: generic list + inline editor for delivery zones and categories ─

interface CrudField { key: string; label: string; numeric?: boolean }

function CrudScreen({ endpoint, fields, summary, empty }: {
  endpoint: string; fields: CrudField[]; summary: (item: any) => string; empty: string;
}) {
  const blank = Object.fromEntries(fields.map(x => [x.key, '']));
  const [items, setItems] = useState<any[]>([]);
  const [form, setForm] = useState<Record<string, string>>(blank);
  const [editId, setEditId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try { setItems(await api(endpoint)); } catch (e) { fail(e); } finally { setLoading(false); }
  }, [endpoint]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    try {
      await api(editId ? `${endpoint}/${editId}` : endpoint, { method: 'POST', body: form });
      setForm(blank); setEditId(null); load();
    } catch (e) { fail(e); }
  };

  const edit = (item: any) => {
    setEditId(item.id);
    setForm(Object.fromEntries(fields.map(x => [x.key, item[x.key] == null ? '' : String(item[x.key])])));
  };

  const remove = (item: any) =>
    Alert.alert('Supprimer ?', item.name, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => api(`${endpoint}/${item.id}`, { method: 'DELETE' }).then(load).catch(fail) },
    ]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: BG }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={s.card}>
        <Text style={s.section}>{editId ? 'Modifier' : 'Ajouter'}</Text>
        {fields.map(x => (
          <Field key={x.key} label={x.label} keyboardType={x.numeric ? 'numeric' : 'default'} value={form[x.key]}
            onChangeText={v => setForm({ ...form, [x.key]: v })} />
        ))}
        <View style={[s.row, { marginTop: 14 }]}>
          <Pressable style={s.action} onPress={save}><Text style={s.buttonText}>{editId ? 'Mettre à jour' : 'Ajouter'}</Text></Pressable>
          {editId && <Pressable style={[s.action, { backgroundColor: '#94a3b8' }]} onPress={() => { setEditId(null); setForm(blank); }}><Text style={s.buttonText}>Annuler</Text></Pressable>}
        </View>
      </View>
      {items.length === 0 && !loading && <Empty icon="folder-open-outline" text={empty} />}
      {items.map(item => (
        <View key={item.id} style={[s.card, s.row]}>
          <View style={{ flex: 1 }}>
            <Text style={s.bold}>{item.name}</Text>
            {summary(item) ? <Text style={s.muted}>{summary(item)}</Text> : null}
          </View>
          <Pressable onPress={() => edit(item)} hitSlop={8}><Ico n="create-outline" size={22} color="#2563eb" /></Pressable>
          <Pressable onPress={() => remove(item)} hitSlop={8}><Ico n="trash-outline" size={22} color="#ef4444" /></Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

export const ShippingScreen = () => (
  <CrudScreen endpoint="/shipping" empty="Aucune zone de livraison" summary={z => `${money(Number(z.cost))}${z.delivery_time ? ' · ' + z.delivery_time : ''}`}
    fields={[{ key: 'name', label: 'Zone (ex : Ville principale)' }, { key: 'cost', label: 'Frais de livraison (0 = gratuit)', numeric: true }, { key: 'delivery_time', label: 'Délai (ex : 24h)' }]} />
);

export function CategoriesScreen() {
  const [items, setItems] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState<string | null>(null); // local uri of a newly picked image
  const [editing, setEditing] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try { setItems(await api('/categories')); } catch (e) { fail(e); } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('Permission refusée', "Autorisez l'accès aux photos dans les réglages du téléphone.");
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] });
    if (!res.canceled) setPhoto(res.assets[0].uri);
  };

  const reset = () => { setEditing(null); setName(''); setPhoto(null); };

  const save = async () => {
    setSaving(true);
    try {
      const body = new FormData();
      body.append('name', name);
      if (photo) body.append('image', { uri: photo, name: 'category.jpg', type: 'image/jpeg' } as any);
      await api(editing ? `/categories/${editing.id}` : '/categories', { method: 'POST', body });
      reset(); load();
    } catch (e) { fail(e); } finally { setSaving(false); }
  };

  const remove = (c: any) =>
    Alert.alert('Supprimer ?', c.name, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => api(`/categories/${c.id}`, { method: 'DELETE' }).then(load).catch(fail) },
    ]);

  const shown = photo || (editing ? imageUrl(editing.image) : null);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: BG }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={s.card}>
        <Text style={s.section}>{editing ? 'Modifier la catégorie' : 'Nouvelle catégorie'}</Text>
        <View style={[s.rowGap, { marginTop: 8 }]}>
          <Pressable onPress={pick}>
            {shown ? <Image source={{ uri: shown }} style={s.catImg} /> : <View style={[s.catImg, s.photoEmpty]}><Ico n="camera-outline" size={26} color="#94a3b8" /></View>}
          </Pressable>
          <View style={{ flex: 1 }}><Field label="Nom de la catégorie" value={name} onChangeText={setName} /></View>
        </View>
        <View style={[s.row, { marginTop: 14 }]}>
          <Pressable style={[s.action, saving && { opacity: 0.6 }]} disabled={saving} onPress={save}><Text style={s.buttonText}>{editing ? 'Mettre à jour' : 'Ajouter'}</Text></Pressable>
          {editing && <Pressable style={[s.action, { backgroundColor: '#94a3b8' }]} onPress={reset}><Text style={s.buttonText}>Annuler</Text></Pressable>}
        </View>
      </View>
      {items.length === 0 && !loading && <Empty icon="folder-open-outline" text="Aucune catégorie" />}
      {items.map(c => (
        <View key={c.id} style={[s.card, s.rowGap]}>
          {imageUrl(c.image) ? <Image source={{ uri: imageUrl(c.image)! }} style={s.catImgSm} /> : <View style={[s.catImgSm, { backgroundColor: '#e8f5ee', alignItems: 'center', justifyContent: 'center' }]}><Ico n="folder-outline" size={20} color={MID} /></View>}
          <Text style={[s.bold, { flex: 1 }]}>{c.name}</Text>
          <Pressable onPress={() => { setEditing(c); setName(c.name); setPhoto(null); }} hitSlop={8}><Ico n="create-outline" size={22} color="#2563eb" /></Pressable>
          <Pressable onPress={() => remove(c)} hitSlop={8}><Ico n="trash-outline" size={22} color="#ef4444" /></Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

export function SettingsScreen({ navigation, onSwitchStore, onLogout, onCheckUpdate }: any) {
  const [store, setStore] = useState<any>(null);
  useFocusEffect(useCallback(() => { api('/me').then(r => setStore(r.store)).catch(fail); }, []));

  const Row = ({ icon, label, hint, onPress, danger }: { icon: IconName; label: string; hint?: string; onPress: () => void; danger?: boolean }) => (
    <Pressable style={({ pressed }) => [s.card, s.rowGap, pressed && { opacity: 0.8 }]} onPress={onPress}>
      <View style={s.menuIcon}><Ico n={icon} size={20} color={danger ? '#ef4444' : MID} /></View>
      <View style={{ flex: 1 }}>
        <Text style={[s.bold, danger && { color: '#ef4444' }]}>{label}</Text>
        {hint ? <Text style={s.muted}>{hint}</Text> : null}
      </View>
      <Ico n="chevron-forward" size={18} color="#94a3b8" />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.hero, { flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
        <View style={s.avatarBig}><Text style={{ fontSize: 28, color: '#fff', fontWeight: '800' }}>{(store?.name || '?').slice(0, 1).toUpperCase()}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.heroTitle} numberOfLines={1}>{store?.name}</Text>
          <Text style={s.heroSub} numberOfLines={1}>{store?.url}</Text>
        </View>
      </LinearGradient>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={s.group}>Ma boutique</Text>
        <Row icon="storefront-outline" label="Paramètres de la boutique" hint="Thème, couleurs, logo, boutons, contact, pixels" onPress={() => navigation.navigate('StoreSettings')} />
        <Row icon="create-outline" label="Contenu de la boutique" hint="Textes, images, bannière, pied de page" onPress={() => navigation.navigate('StoreContent')} />
        <Row icon="swap-horizontal" label="Changer de boutique" onPress={onSwitchStore} />
        <Row icon="bicycle-outline" label="Zones et prix de livraison" onPress={() => navigation.navigate('Shipping')} />
        <Row icon="folder-outline" label="Catégories" onPress={() => navigation.navigate('Categories')} />
        <Row icon="share-social-outline" label="Partager ma boutique" hint="WhatsApp, Facebook, SMS…" onPress={() => store?.url && Share.share({ message: `Découvrez ma boutique ${store.name} : ${store.url}` }).catch(() => {})} />
        <Row icon="globe-outline" label="Ouvrir ma boutique en ligne" onPress={() => store?.url && Linking.openURL(store.url)} />
        <Text style={s.group}>Application</Text>
        <Row icon="cloud-download-outline" label="Mises à jour" hint={`Version installée : ${CURRENT_VERSION}`} onPress={onCheckUpdate} />
        <Row icon="log-out-outline" label="Se déconnecter" onPress={onLogout} danger />
      </ScrollView>
    </View>
  );
}

// ─── Sales funnels: stats + publish; building them stays on the website ─

interface Funnel {
  id: number; name: string; status: string; url: string; product: string | null; image: string | null;
  views: number; clicks: number; orders: number; conversion: number;
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={[s.bold, { fontSize: 17 }]}>{value}</Text>
      <Text style={[s.muted, { fontSize: 11 }]}>{label}</Text>
    </View>
  );
}

export function FunnelsScreen() {
  const [funnels, setFunnels] = useState<Funnel[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try { setFunnels(await api<Funnel[]>('/funnels')); } catch (e) { fail(e); } finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggle = (f: Funnel, published: boolean) =>
    api(`/funnels/${f.id}/status`, { method: 'POST', body: { published } }).then(load).catch(fail);

  const openWeb = () => Linking.openURL(`${SITE_URL}/stores/${getStoreId()}/funnels`);

  const total = funnels.reduce((a, f) => ({ views: a.views + f.views, orders: a.orders + f.orders }), { views: 0, orders: 0 });
  const rate = total.views ? Math.round((total.orders / total.views) * 1000) / 10 : 0;

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Hero title="Tunnels de vente" subtitle={`${funnels.length} tunnel(s)`}
        right={<Pressable style={s.pill} onPress={openWeb}><Ico n="add" size={16} color="#fff" /><Text style={s.pillText}>Créer</Text></Pressable>}>
        <View style={[s.row, { marginTop: 16 }]}>
          {[['Visites', total.views], ['Commandes', total.orders], ['Conversion', `${rate} %`]].map(([l, v]) => (
            <View key={l as string} style={{ flex: 1 }}>
              <Text style={{ color: '#fff', fontSize: 22, fontWeight: '900' }}>{v}</Text>
              <Text style={s.heroSub}>{l}</Text>
            </View>
          ))}
        </View>
      </Hero>
      <FlatList
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        data={funnels}
        keyExtractor={f => String(f.id)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListEmptyComponent={!loading ? (
          <View>
            <Empty icon="funnel-outline" text="Aucun tunnel de vente pour le moment." />
            <PrimaryButton label="Créer un tunnel sur le site" onPress={openWeb} />
          </View>
        ) : null}
        ListFooterComponent={funnels.length ? <Text style={[s.muted, { textAlign: 'center', marginTop: 8 }]}>La création et la modification se font sur le site web.</Text> : null}
        renderItem={({ item }) => {
          const live = item.status === 'published';
          const img = imageUrl(item.image);
          return (
            <View style={s.card}>
              <View style={s.rowGap}>
                {img ? <Image source={{ uri: img }} style={s.listImg} /> : <View style={[s.listImg, { backgroundColor: '#e8f5ee', alignItems: 'center', justifyContent: 'center' }]}><Ico n="funnel-outline" size={24} color={MID} /></View>}
                <View style={{ flex: 1 }}>
                  <Text style={s.bold} numberOfLines={2}>{item.name}</Text>
                  {item.product ? <Text style={s.muted} numberOfLines={1}>{item.product}</Text> : null}
                  <View style={[s.badge, { backgroundColor: (live ? '#10b981' : '#64748b') + '22', marginTop: 4 }]}>
                    <View style={[s.dot, { backgroundColor: live ? '#10b981' : '#64748b' }]} />
                    <Text style={[s.badgeText, { color: live ? '#10b981' : '#64748b' }]}>{live ? 'En ligne' : 'Brouillon'}</Text>
                  </View>
                </View>
                <Switch value={live} onValueChange={v => toggle(item, v)} trackColor={{ true: ACCENT }} />
              </View>
              <View style={[s.row, { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#eef2f0' }]}>
                <Stat label="Visites" value={item.views} />
                <Stat label="Clics" value={item.clicks} />
                <Stat label="Commandes" value={item.orders} />
                <Stat label="Conversion" value={`${item.conversion} %`} />
              </View>
              <View style={s.pactions}>
                <Pressable style={s.btnIn} onPress={() => Linking.openURL(item.url)} hitSlop={6}><Ico n="open-outline" size={18} color={MID} /><Text style={s.link}>Ouvrir</Text></Pressable>
                <Pressable style={s.btnIn} onPress={() => Clipboard.setStringAsync(item.url).then(() => ToastAndroid.show('Lien copié', ToastAndroid.SHORT)).catch(fail)} hitSlop={6}><Ico n="copy-outline" size={18} color={MID} /><Text style={s.link}>Copier</Text></Pressable>
                <Pressable style={s.btnIn} onPress={() => Share.share({ message: `${item.name} : ${item.url}` }).catch(() => {})} hitSlop={6}><Ico n="share-social-outline" size={18} color={MID} /><Text style={s.link}>Partager</Text></Pressable>
                <Pressable style={s.btnIn} onPress={() => Linking.openURL(`${SITE_URL}/stores/${getStoreId()}/funnels/${item.id}/edit`)} hitSlop={6}><Ico n="create-outline" size={18} color="#2563eb" /><Text style={[s.link, { color: '#2563eb' }]}>Modifier</Text></Pressable>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

// ─── Store settings ──────────────────────────────────────────────────────

interface StoreSettings {
  name: string; description: string; email: string; phone: string; logo: string | null; favicon: string | null; url: string;
  theme: string; themes: { id: string; name: string; image: string }[]; cod: boolean;
  store_status: boolean; maintenance_mode: boolean; require_variant_selection: boolean; show_add_to_cart_button: boolean; show_variant_badge: boolean;
  primary_color: string; button_color_add_to_cart: string; button_color_buy_now: string; text_button_color: string; text_title_color: string; site_bg_color: string;
  button_radius: string; home_products_rows: string; product_listing_mode: string; hidden_product_filters: string; hidden_sort_options: string;
  button_text_add_to_cart: string; button_text_buy_now: string;
  facebook_pixel: string; facebook_capi_token: string; tiktok_pixel: string; snapchat_pixel: string; google_analytics: string;
}

// Website palette presets (resources/js/utils/theme-colors.ts): the store saves the preset name, not the colour.
const PRESETS: Record<string, string> = {
  slate: '#64748b', gray: '#6b7280', zinc: '#71717a', neutral: '#737373', stone: '#78716c', red: '#ef4444', orange: '#f97316',
  amber: '#f59e0b', yellow: '#eab308', lime: '#84cc16', green: '#22c55e', emerald: '#10b981', teal: '#14b8a6', cyan: '#06b6d4',
  sky: '#0ea5e9', blue: '#3b82f6', indigo: '#6366f1', violet: '#8b5cf6', purple: '#a855f7', fuchsia: '#d946ef', pink: '#ec4899', rose: '#f43f5e',
};
const SHOP_FILTERS = [['search', 'Recherche'], ['categories', 'Catégories'], ['price', 'Gamme de prix'], ['brands', 'Marques'], ['rating', 'Note'], ['availability', 'Disponibilité']];
const SORT_OPTIONS = [['popularity', 'Le plus populaire'], ['price_low_high', 'Prix croissant'], ['price_high_low', 'Prix décroissant'], ['rating', 'Mieux notés']];
const RADIUS = [['0', 'Carré'], ['0.375rem', 'Léger'], ['0.625rem', 'Arrondi'], ['9999px', 'Pilule']];
// Text inputs, sent with the Save button (switches and choices save at once).
const TEXT_KEYS = ['name', 'description', 'email', 'phone', 'button_color_add_to_cart', 'button_color_buy_now', 'text_button_color', 'text_title_color',
  'site_bg_color', 'button_text_add_to_cart', 'button_text_buy_now', 'facebook_pixel', 'facebook_capi_token', 'tiktok_pixel', 'snapchat_pixel', 'google_analytics'] as const;

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={[s.row, { paddingVertical: 8 }]}>
      <View style={{ flex: 1 }}><Text style={s.bold}>{label}</Text>{hint ? <Text style={s.muted}>{hint}</Text> : null}</View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: ACCENT }} />
    </View>
  );
}

function Chips({ label, options, value, onChange }: { label: string; options: string[][]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={s.label}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map(([v, l]) => (
          <Pressable key={v} onPress={() => onChange(v)} style={[s.chip, value === v && { backgroundColor: GREEN }]}>
            <Text style={[s.chipText, value === v && { color: '#fff' }]}>{l}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ColorField({ label, value, fallback, onChange }: { label: string; value: string; fallback: string; onChange: (v: string) => void }) {
  const ok = /^#[0-9a-fA-F]{6}$/.test(value);
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.rowGap}>
        <View style={[s.colorDot, { backgroundColor: ok ? value : fallback, borderWidth: 1, borderColor: '#dde5e0' }]} />
        <TextInput style={[s.input, { flex: 1 }]} placeholder="Par défaut (ex. #16a34a)" autoCapitalize="none" maxLength={7}
          value={value} onChangeText={v => onChange(v && !v.startsWith('#') ? `#${v}` : v)} placeholderTextColor="#94a3b8" />
        {value ? <Text style={s.link} onPress={() => onChange('')}>Effacer</Text> : null}
      </View>
    </View>
  );
}

const pickImage = async (aspect?: [number, number]) => {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) { Alert.alert('Permission refusée', "Autorisez l'accès aux photos dans les réglages du téléphone."); return null; }
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: !!aspect, aspect });
  return res.canceled ? null : res.assets[0].uri;
};

export function StoreSettingsScreen({ navigation }: any) {
  const [f, setF] = useState<StoreSettings | null>(null);
  const [files, setFiles] = useState<{ logo?: string; favicon?: string }>({}); // newly picked images (local uri)
  const [saving, setSaving] = useState(false);

  useEffect(() => { api<StoreSettings>('/settings').then(setF).catch(fail); }, []);

  if (!f) return <View style={s.center}><ActivityIndicator color={GREEN} /></View>;
  const set = (patch: Partial<StoreSettings>) => setF({ ...f, ...patch });

  const saveNow = (patch: Partial<StoreSettings>) => {
    const before = f;
    set(patch);
    api<StoreSettings>('/settings', { method: 'POST', body: patch })
      .then(r => setF(prev => (prev ? { ...prev, ...patch, theme: r.theme } : r)))
      .catch(e => { fail(e); setF(before); });
  };

  const toggleIn = (key: 'hidden_product_filters' | 'hidden_sort_options', item: string, visible: boolean) => {
    const hidden = f[key].split(',').filter(Boolean);
    saveNow({ [key]: (visible ? hidden.filter(k => k !== item) : [...hidden, item]).join(',') });
  };

  const chooseTheme = (id: string, name: string) => {
    if (id === f.theme) return;
    Alert.alert('Changer de thème ?', `Votre boutique passera au thème « ${name} ». Les textes et images de chaque thème sont gardés séparément.`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Changer', onPress: () => saveNow({ theme: id }) },
    ]);
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = new FormData();
      TEXT_KEYS.forEach(k => body.append(k, f[k] ?? ''));
      if (files.logo) body.append('logo', { uri: files.logo, name: 'logo.jpg', type: 'image/jpeg' } as any);
      if (files.favicon) body.append('favicon', { uri: files.favicon, name: 'favicon.png', type: 'image/png' } as any);
      setF(await api<StoreSettings>('/settings', { method: 'POST', body }));
      setFiles({});
      Alert.alert('Enregistré', 'Les paramètres de la boutique sont à jour.');
    } catch (e) { fail(e); } finally { setSaving(false); }
  };

  const ImagePick = ({ kind, label }: { kind: 'logo' | 'favicon'; label: string }) => {
    const uri = files[kind] || imageUrl(f[kind]);
    const pick = async () => { const u = await pickImage([1, 1]); if (u) setFiles(p => ({ ...p, [kind]: u })); };
    return (
      <View style={[s.rowGap, { marginTop: 8 }]}>
        <Pressable onPress={pick}>
          {uri ? <Image source={{ uri }} style={s.catImgSm} resizeMode="contain" /> : <View style={[s.catImgSm, s.photoEmpty]}><Ico n="image-outline" size={20} color="#94a3b8" /></View>}
        </Pressable>
        <View style={{ flex: 1 }}><Text style={s.bold}>{label}</Text><Text style={s.link} onPress={pick}>Changer</Text></View>
      </View>
    );
  };

  const filters = f.hidden_product_filters.split(',');
  const sorts = f.hidden_sort_options.split(',');

  return (
    <ScrollView style={{ flex: 1, backgroundColor: BG }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={[s.muted, { marginBottom: 10 }]}>Les interrupteurs et les choix sont enregistrés tout de suite. Pour les textes, appuyez sur « Enregistrer » en bas.</Text>

      <View style={s.card}>
        <Text style={s.section}>Boutique en ligne</Text>
        <Toggle label="Boutique ouverte" hint="Fermée, les clients ne peuvent plus commander." value={f.store_status} onChange={v => saveNow({ store_status: v })} />
        <Toggle label="Mode maintenance" hint="Affiche une page « bientôt de retour »." value={f.maintenance_mode} onChange={v => saveNow({ maintenance_mode: v })} />
        <Toggle label="Paiement à la livraison" value={f.cod} onChange={v => saveNow({ cod: v })} />
      </View>

      <View style={s.card}>
        <Text style={s.section}>Thème</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 8 }}>
          {f.themes.map(t => (
            <Pressable key={t.id} onPress={() => chooseTheme(t.id, t.name)} style={[s.themeCard, t.id === f.theme && s.themeOn]}>
              <Image source={{ uri: t.image }} style={s.themeImg} resizeMode="cover" />
              <View style={[s.rowGap, { padding: 8, gap: 6 }]}>
                {t.id === f.theme ? <Ico n="checkmark-circle" size={16} color={ACCENT} /> : null}
                <Text style={[s.bold, { fontSize: 12, flex: 1 }]} numberOfLines={2}>{t.name}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
        <Pressable style={[s.rowGap, { marginTop: 4 }]} onPress={() => navigation.navigate('StoreContent')}>
          <View style={s.menuIcon}><Ico n="create-outline" size={20} color={MID} /></View>
          <View style={{ flex: 1 }}><Text style={s.bold}>Contenu de la boutique</Text><Text style={s.muted}>Textes, images, bannière, pied de page</Text></View>
          <Ico n="chevron-forward" size={18} color="#94a3b8" />
        </Pressable>
      </View>

      <View style={s.card}>
        <Text style={s.section}>Identité</Text>
        <ImagePick kind="logo" label="Logo" />
        <ImagePick kind="favicon" label="Icône d'onglet (favicon)" />
        <Field label="Nom de la boutique" value={f.name} onChangeText={v => set({ name: v })} />
        <Field label="Description" multiline style={[s.input, { minHeight: 80, textAlignVertical: 'top' }]} value={f.description} onChangeText={v => set({ description: v })} />
      </View>

      <View style={s.card}>
        <Text style={s.section}>Couleurs</Text>
        <Text style={[s.label, { marginTop: 8 }]}>Couleur du thème</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {Object.entries(PRESETS).map(([name, hex]) => (
            <Pressable key={name} onPress={() => saveNow({ primary_color: name })} style={[s.colorDot, { backgroundColor: hex }, f.primary_color === name && s.colorOn]}>
              {f.primary_color === name ? <Ico n="checkmark" size={18} color="#fff" /> : null}
            </Pressable>
          ))}
        </View>
        {f.primary_color ? <Text style={[s.link, { marginTop: 6 }]} onPress={() => saveNow({ primary_color: '' })}>Revenir à la couleur du thème</Text> : null}
        <ColorField label="Bouton « Ajouter au panier »" value={f.button_color_add_to_cart} fallback={PRESETS[f.primary_color] || '#4f46e5'} onChange={v => set({ button_color_add_to_cart: v })} />
        <ColorField label="Bouton « Acheter maintenant »" value={f.button_color_buy_now} fallback="#16a34a" onChange={v => set({ button_color_buy_now: v })} />
        <ColorField label="Texte des boutons" value={f.text_button_color} fallback="#ffffff" onChange={v => set({ text_button_color: v })} />
        <ColorField label="Titres et grands textes" value={f.text_title_color} fallback="#0f172a" onChange={v => set({ text_title_color: v })} />
        <ColorField label="Fond du site" value={f.site_bg_color} fallback="#ffffff" onChange={v => set({ site_bg_color: v })} />
      </View>

      <View style={s.card}>
        <Text style={s.section}>Boutons et produits</Text>
        <Chips label="Forme des boutons" options={RADIUS} value={f.button_radius || '0.625rem'} onChange={v => saveNow({ button_radius: v })} />
        <Toggle label="Bouton « Ajouter au panier »" hint="Sur les cartes produits" value={f.show_add_to_cart_button} onChange={v => saveNow({ show_add_to_cart_button: v })} />
        {f.show_add_to_cart_button ? <Field label="Texte « Ajouter au panier »" placeholder="Par défaut" value={f.button_text_add_to_cart} onChangeText={v => set({ button_text_add_to_cart: v })} /> : null}
        <Field label="Texte « Acheter maintenant »" placeholder="Par défaut" value={f.button_text_buy_now} onChangeText={v => set({ button_text_buy_now: v })} />
        <Toggle label="Étiquette « Options disponibles »" value={f.show_variant_badge} onChange={v => saveNow({ show_variant_badge: v })} />
        <Toggle label="Choix de variante obligatoire" hint="Le client doit choisir taille, couleur… avant de commander" value={f.require_variant_selection} onChange={v => saveNow({ require_variant_selection: v })} />
        <Chips label="Lignes de produits sur l'accueil" options={['1', '2', '3', '4', '5', '6'].map(n => [n, n])} value={f.home_products_rows || '2'} onChange={v => saveNow({ home_products_rows: v })} />
        <Chips label="Liste des produits" options={[['pagination', 'Pages numérotées'], ['infinite_scroll', 'Défilement infini']]} value={f.product_listing_mode || 'pagination'} onChange={v => saveNow({ product_listing_mode: v })} />
      </View>

      <View style={s.card}>
        <Text style={s.section}>Filtres et tri</Text>
        <Text style={s.muted}>Ce que vos clients voient sur la page produits.</Text>
        {SHOP_FILTERS.map(([k, l]) => <Toggle key={k} label={l} value={!filters.includes(k)} onChange={v => toggleIn('hidden_product_filters', k, v)} />)}
        <Text style={[s.label, { marginTop: 10 }]}>Options « Trier par »</Text>
        {SORT_OPTIONS.map(([k, l]) => <Toggle key={k} label={l} value={!sorts.includes(k)} onChange={v => toggleIn('hidden_sort_options', k, v)} />)}
      </View>

      <View style={s.card}>
        <Text style={s.section}>Contact</Text>
        <Field label="Téléphone / WhatsApp" keyboardType="phone-pad" value={f.phone} onChangeText={v => set({ phone: v })} />
        <Field label="Email" keyboardType="email-address" autoCapitalize="none" value={f.email} onChangeText={v => set({ email: v })} />
      </View>

      <View style={s.card}>
        <Text style={s.section}>Publicité et statistiques</Text>
        <Field label="Pixel Facebook (numéro)" keyboardType="number-pad" value={f.facebook_pixel} onChangeText={v => set({ facebook_pixel: v.replace(/\D/g, '') })} />
        <Field label="Jeton API de conversion Facebook" autoCapitalize="none" value={f.facebook_capi_token} onChangeText={v => set({ facebook_capi_token: v.trim() })} />
        <Field label="Pixel TikTok" autoCapitalize="characters" value={f.tiktok_pixel} onChangeText={v => set({ tiktok_pixel: v.replace(/[^A-Za-z0-9]/g, '') })} />
        <Field label="Pixel Snapchat" autoCapitalize="none" value={f.snapchat_pixel} onChangeText={v => set({ snapchat_pixel: v.replace(/[^A-Za-z0-9-]/g, '') })} />
        <Field label="Google Analytics (G-XXXX)" autoCapitalize="characters" value={f.google_analytics} onChangeText={v => set({ google_analytics: v.replace(/[^A-Za-z0-9-]/g, '') })} />
      </View>

      <PrimaryButton label={saving ? 'Enregistrement…' : 'Enregistrer'} disabled={saving} onPress={save} />
      <Text style={[s.link, { textAlign: 'center', marginTop: 16 }]} onPress={() => Linking.openURL(`${SITE_URL}/stores/${getStoreId()}/settings`)}>Code personnalisé (CSS, JavaScript) : sur le site web</Text>
    </ScrollView>
  );
}

// ─── Store content: generic editor over the theme's content, like the web editor ─

const SECTION_FR: Record<string, string> = {
  header: 'En-tête', hero: 'Bannière principale', categories: 'Catégories', featured_products: 'Produits en vedette', newsletter: 'Newsletter',
  cta_section: "Appel à l'action", trending_products: 'Produits tendance', brand_logos: 'Logos des marques', blog: 'Blog', footer: 'Pied de page',
  cta_boxes: 'Encadrés avantages', info_boxes: "Encadrés d'info", cta_bottom: 'Bandeau du bas', cta_bottom_section: 'Bandeau du bas',
  design_process: 'Étapes', stats_section: 'Chiffres clés', trending_stats: 'Chiffres tendance',
};
const KEY_FR: Record<string, string> = {
  welcome_text: 'Message de bienvenue', phone_text: 'Texte du téléphone', show_welcome: 'Afficher le message de bienvenue', show_phone: 'Afficher le téléphone',
  show_title: 'Afficher le titre', badge_text: 'Badge', title: 'Titre', subtitle: 'Sous-titre', description: 'Description', image: 'Image',
  button_text: 'Texte du bouton', button_link: 'Lien du bouton', primary_button_text: 'Texte du bouton principal', primary_button_link: 'Lien du bouton principal',
  secondary_button_text: 'Texte du 2e bouton', secondary_button_link: 'Lien du 2e bouton', bottom_button_text: 'Texte du bouton du bas',
  bottom_button_link: 'Lien du bouton du bas', bottom_title: 'Titre du bas', bottom_description: 'Description du bas', placeholder_text: "Texte d'exemple",
  privacy_text: 'Mention confidentialité', copyright_text: 'Copyright', view_all_text: 'Texte « Voir tout »', read_more_text: 'Texte « Lire la suite »',
  read_text: 'Texte « Lire »', contact_title: 'Titre contact', contact: 'Contact', address: 'Adresse', phone: 'Téléphone', email: 'Email',
  social_links: 'Réseaux sociaux', url: 'Lien', name: 'Nom', links: 'Liens', href: 'Lien', menu: 'Menu', menu1: 'Menu 1', menu2: 'Menu 2',
  logos: 'Logos', trust_badges: 'Badges de confiance', benefits: 'Avantages', benefits_title: 'Titre des avantages', features: 'Atouts',
  stats: 'Chiffres', steps: 'Étapes', label: 'Libellé', value: 'Valeur', business_hours: 'Horaires', overlay_badge_text: 'Badge sur l\'image',
  highlight_text: 'Texte mis en avant', floating_badge: 'Badge flottant', floating_card: 'Carte flottante', brands_title: 'Titre des marques',
};
const labelOf = (k: string) => KEY_FR[k] || (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, ' ');
const isImageField = (k: string, v: string) => /image|logo/.test(k) || /\.(jpe?g|png|gif|webp|svg)(\?|$)/i.test(v);
const setAt = (obj: any, path: (string | number)[], v: any): any => {
  if (!path.length) return v;
  const [h, ...rest] = path;
  const copy: any = Array.isArray(obj) ? [...obj] : { ...(obj || {}) };
  copy[h] = setAt(copy[h], rest, v);
  return copy;
};

export function StoreContentScreen() {
  const [content, setContent] = useState<Record<string, any> | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { api('/content').then(r => setContent(r.content)).catch(fail); }, []);
  if (!content) return <View style={s.center}><ActivityIndicator color={GREEN} /></View>;

  const update = (path: (string | number)[], v: any) => setContent(c => setAt(c, path, v));

  const changeImage = async (path: (string | number)[]) => {
    const uri = await pickImage();
    if (!uri) return;
    const body = new FormData();
    body.append('image', { uri, name: 'image.jpg', type: 'image/jpeg' } as any);
    try { update(path, (await api('/content/image', { method: 'POST', body })).url); } catch (e) { fail(e); }
  };

  const save = async () => {
    setSaving(true);
    try {
      setContent((await api('/content', { method: 'POST', body: { content } })).content);
      Alert.alert('Enregistré', 'Le contenu de la boutique est à jour.');
    } catch (e) { fail(e); } finally { setSaving(false); }
  };

  // Called as a function (not a component) so text inputs keep focus while typing.
  const field = (key: string, value: any, path: (string | number)[]): React.ReactNode => {
    const id = path.join('.');
    if (key === 'icon' || key === 'platform') return null; // icon names / network ids: edited on the website
    if (typeof value === 'boolean') return <Toggle key={id} label={labelOf(key)} value={value} onChange={v => update(path, v)} />;
    if (typeof value === 'number') return <Field key={id} label={labelOf(key)} keyboardType="numeric" value={String(value)} onChangeText={v => update(path, Number(v.replace(/\D/g, '')) || 0)} />;
    if (Array.isArray(value)) {
      return (
        <View key={id} style={{ marginTop: 12 }}>
          <Text style={s.label}>{labelOf(key)}</Text>
          {value.map((item, i) => (
            <View key={`${id}.${i}`} style={s.subCard}>
              <Text style={[s.bold, { fontSize: 12 }]}>{item && typeof item === 'object' && item.platform ? String(item.platform).toUpperCase() : `N° ${i + 1}`}</Text>
              {item && typeof item === 'object' ? Object.entries(item).map(([k, v]) => field(k, v, [...path, i, k])) : field(`${key} ${i + 1}`, item, [...path, i])}
            </View>
          ))}
        </View>
      );
    }
    if (value && typeof value === 'object') {
      return (
        <View key={id} style={[s.subCard, { marginTop: 12 }]}>
          <Text style={s.bold}>{labelOf(key)}</Text>
          {Object.entries(value).map(([k, v]) => field(k, v, [...path, k]))}
        </View>
      );
    }
    const text = value == null ? '' : String(value);
    if (isImageField(key, text)) {
      const uri = imageUrl(text);
      return (
        <View key={id} style={[s.rowGap, { marginTop: 12 }]}>
          <Pressable onPress={() => changeImage(path)}>
            {uri ? <Image source={{ uri }} style={s.listImg} resizeMode="cover" /> : <View style={[s.listImg, s.photoEmpty]}><Ico n="image-outline" size={20} color="#94a3b8" /></View>}
          </Pressable>
          <View style={{ flex: 1 }}><Text style={s.bold}>{labelOf(key)}</Text><Text style={s.link} onPress={() => changeImage(path)}>Changer l'image</Text></View>
        </View>
      );
    }
    const long = text.length > 80 || /description|subtitle/.test(key);
    return <Field key={id} label={labelOf(key)} value={text} onChangeText={v => update(path, v)}
      {...(long ? { multiline: true, style: [s.input, { minHeight: 80, textAlignVertical: 'top' as const }] } : {})} />;
  };

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }} keyboardShouldPersistTaps="handled">
        <Text style={[s.muted, { marginBottom: 10 }]}>Touchez une partie de la boutique pour modifier ses textes et images, puis « Enregistrer ».</Text>
        {Object.entries(content).map(([key, value]) => (
          <View key={key} style={s.card}>
            <Pressable style={s.row} onPress={() => setOpen(open === key ? null : key)}>
              <Text style={s.section}>{SECTION_FR[key] || labelOf(key)}</Text>
              <Ico n={open === key ? 'chevron-up' : 'chevron-down'} size={18} color="#94a3b8" />
            </Pressable>
            {open === key ? (value && typeof value === 'object' && !Array.isArray(value)
              ? Object.entries(value).map(([k, v]) => field(k, v, [key, k]))
              : field(key, value, [key])) : null}
          </View>
        ))}
      </ScrollView>
      <View style={s.bottomBar}><PrimaryButton label={saving ? 'Enregistrement…' : 'Enregistrer'} disabled={saving} onPress={save} /></View>
    </View>
  );
}

const s = StyleSheet.create({
  selCard: { borderWidth: 2, borderColor: ACCENT },
  selMark: { position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(15,31,24,0.35)', borderRadius: 999 },
  selBar: { position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: GREEN, borderRadius: 18, padding: 14, elevation: 10, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10 },
  selBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  selBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: BG },
  hero: { paddingTop: 56, paddingBottom: 22, paddingHorizontal: 20, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  heroTitle: { color: '#fff', fontSize: 24, fontWeight: '900' },
  heroSub: { color: '#bbf7d0', fontSize: 13, marginTop: 2 },
  heroBig: { color: '#fff', fontSize: 36, fontWeight: '900', marginTop: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  pillText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  logo: { width: 88, height: 88, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  loginCard: { backgroundColor: '#fff', borderRadius: 22, padding: 22, elevation: 8, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 16 },
  title: { fontSize: 22, fontWeight: '800', color: GREEN },
  section: { fontSize: 16, fontWeight: '800', color: INK },
  group: { fontSize: 12, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: 1, marginTop: 8, marginBottom: 8 },
  muted: { color: '#64748b', fontSize: 13 },
  label: { color: '#475569', fontSize: 12, fontWeight: '700', marginBottom: 4 },
  bold: { fontWeight: '700', color: INK },
  link: { color: MID, fontWeight: '700', fontSize: 13 },
  input: { backgroundColor: '#f6f8f7', borderWidth: 1, borderColor: '#dde5e0', borderRadius: 12, padding: 12, color: INK },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, marginTop: 14 },
  button: { borderRadius: 14, padding: 15, alignItems: 'center', marginTop: 18 },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  stat: { borderRadius: 18, padding: 16, minHeight: 108, justifyContent: 'space-between', elevation: 3, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8 },
  statValue: { fontSize: 22, fontWeight: '900', color: '#fff' },
  statLabel: { color: 'rgba(255,255,255,0.9)', fontWeight: '600', fontSize: 12 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 12, gap: 4, elevation: 1, shadowColor: '#0b4d36', shadowOpacity: 0.06, shadowRadius: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: '#e5ebe8', alignSelf: 'flex-start' },
  chipText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  chipHero: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', marginRight: 8 },
  chipHeroText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '800' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  step: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  action: { flex: 1, backgroundColor: ACCENT, borderRadius: 12, padding: 12, alignItems: 'center' },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', paddingHorizontal: 16, paddingBottom: 14, borderTopWidth: 1, borderTopColor: '#e5ebe8' },
  pcard: { flex: 1, backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', elevation: 2, shadowColor: '#0b4d36', shadowOpacity: 0.08, shadowRadius: 8 },
  pimg: { width: '100%', aspectRatio: 1 },
  ribbon: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  ribbonText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  pactions: { flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 1, borderTopColor: '#eef2f0', paddingVertical: 8 },
  pact: { fontSize: 18 },
  fab: { position: 'absolute', right: 20, bottom: 20, elevation: 8 },
  fabInner: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 160, height: 160, borderRadius: 18 },
  photoEmpty: { backgroundColor: '#f1f5f3', borderWidth: 2, borderStyle: 'dashed', borderColor: '#cbd5d0', alignItems: 'center', justifyContent: 'center' },
  catImg: { width: 84, height: 84, borderRadius: 16 },
  catImgSm: { width: 48, height: 48, borderRadius: 12 },
  itemImg: { width: 56, height: 56, borderRadius: 10 },
  viewBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  listImg: { width: 64, height: 64, borderRadius: 12 },
  colorDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  colorOn: { borderWidth: 3, borderColor: '#bbf7d0' },
  themeCard: { width: 140, borderRadius: 14, overflow: 'hidden', borderWidth: 2, borderColor: '#e5ebe8', backgroundColor: '#fff' },
  themeOn: { borderColor: ACCENT },
  themeImg: { width: '100%', height: 86, backgroundColor: '#f1f5f3' },
  subCard: { backgroundColor: '#f8faf9', borderRadius: 12, padding: 10, marginTop: 8, borderWidth: 1, borderColor: '#e5ebe8' },
  btnIn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  menuIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#e8f5ee', alignItems: 'center', justifyContent: 'center' },
  avatarBig: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: '#6ee7a1', backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: '#fff', borderRadius: 24, padding: 22, alignItems: 'center' },
  updateIcon: { width: 68, height: 68, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { height: 10, borderRadius: 5, backgroundColor: '#e5ebe8', overflow: 'hidden' },
  progressFill: { height: 10, backgroundColor: ACCENT, borderRadius: 5 },
});
