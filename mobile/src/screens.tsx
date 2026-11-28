import React, { useCallback, useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  ActivityIndicator, Alert, FlatList, Image, Linking, Pressable, RefreshControl, ScrollView,
  StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { api, imageUrl, money, Order, saveStoreId, saveToken, STATUSES } from './api';

export const GREEN = '#0b4d36';
const ACCENT = '#4caf50';

// shortcut: no currency from the API, FCFA is hard-coded in money(); add a currency field to /me when non-FCFA stores join.
// shortcut: no gradient cards yet (solid colours instead).

const fail = (e: any) => Alert.alert('Erreur', e.message);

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
    <View style={[s.center, { padding: 24 }]}>
      <View style={s.logo}><Text style={{ fontSize: 34 }}>🛍️</Text></View>
      <Text style={s.title}>My Store Asap</Text>
      <Text style={s.muted}>Espace vendeur</Text>
      <TextInput style={s.input} placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={s.input} placeholder="Mot de passe" secureTextEntry value={password} onChangeText={setPassword} />
      <Pressable style={[s.button, loading && { opacity: 0.6 }]} disabled={loading} onPress={submit}>
        <Text style={s.buttonText}>{loading ? 'Connexion…' : 'Se connecter'}</Text>
      </Pressable>
    </View>
  );
}

export function StorePickerScreen({ onPick, onLogout }: { onPick: () => void; onLogout: () => void }) {
  const [stores, setStores] = useState<any[] | null>(null);

  useEffect(() => { api('/stores').then(setStores).catch(fail); }, []);

  const pick = async (id: number) => { await saveStoreId(id); onPick(); };

  if (!stores) return <View style={s.center}><ActivityIndicator color={GREEN} /></View>;

  return (
    <View style={[s.screen, { paddingTop: 64 }]}>
      <Text style={s.title}>Choisissez une boutique</Text>
      <Text style={[s.muted, { marginBottom: 16 }]}>Vous pourrez en changer à tout moment dans Réglages.</Text>
      <FlatList
        data={stores}
        keyExtractor={x => String(x.id)}
        ListEmptyComponent={<Text style={s.muted}>Aucune boutique. Créez-en une depuis le site.</Text>}
        renderItem={({ item }) => (
          <Pressable style={[s.card, s.rowGap]} onPress={() => pick(item.id)}>
            <View style={s.storeIcon}><Text style={s.storeIconText}>{item.name.slice(0, 1).toUpperCase()}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={s.bold}>{item.name}</Text>
              <Text style={s.muted}>{item.url}</Text>
            </View>
            <Text style={s.muted}>›</Text>
          </Pressable>
        )}
      />
      <Pressable onPress={onLogout}><Text style={[s.muted, { textAlign: 'center', marginTop: 16 }]}>Se déconnecter</Text></Pressable>
    </View>
  );
}

// ─── Dashboard ──────────────────────────────────────────────────────────

function StatCard({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <View style={[s.stat, { backgroundColor: color }]}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

export function HomeScreen({ navigation }: any) {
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

  return (
    <ScrollView style={s.screen} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
      <Text style={[s.title, { textAlign: 'center' }]}>{store?.name || 'Tableau de bord'}</Text>
      {data && (
        <View style={s.grid}>
          <StatCard label="À traiter" value={data.pending} color="#ff6b6b" />
          <StatCard label="Commandes aujourd'hui" value={data.today} color="#f4c15d" />
          <StatCard label="Ventes aujourd'hui" value={money(data.today_revenue)} color="#3dbb7a" />
          <StatCard label="Encaissé au total" value={money(data.paid_revenue)} color="#4b90f0" />
        </View>
      )}
      <Text style={[s.bold, { fontSize: 17, marginTop: 20, marginBottom: 8 }]}>Commandes récentes</Text>
      {recent.map(o => <OrderRow key={o.id} order={o} onPress={() => navigation.navigate('OrderDetail', { id: o.id })} />)}
    </ScrollView>
  );
}

// ─── Orders ─────────────────────────────────────────────────────────────

function Badge({ status }: { status: string }) {
  const st = STATUSES[status] || { label: status, color: '#64748b' };
  return <Text style={[s.badge, { backgroundColor: st.color }]}>{st.label}</Text>;
}

function OrderRow({ order, onPress }: { order: Order; onPress: () => void }) {
  return (
    <Pressable style={s.card} onPress={onPress}>
      <View style={s.row}><Text style={s.bold}>#{order.number}</Text><Badge status={order.status} /></View>
      <Text>{order.customer}</Text>
      <View style={s.row}>
        <Text style={s.muted}>{order.items_count} article(s) · {new Date(order.created_at).toLocaleDateString('fr-FR')}</Text>
        <Text style={s.bold}>{money(order.total)}</Text>
      </View>
    </Pressable>
  );
}

const FILTERS = ['all', 'pending', 'processing', 'shipped', 'completed', 'cancelled'];

export function OrdersScreen({ navigation }: any) {
  const [status, setStatus] = useState('all');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try { setOrders((await api<{ data: Order[] }>(`/orders?status=${status}`)).data); }
    catch (e) { fail(e); } finally { setLoading(false); }
  }, [status]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <View style={s.screen}>
      <Text style={[s.title, { textAlign: 'center', marginBottom: 8 }]}>Commandes</Text>
      <View style={{ height: 44 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {FILTERS.map(f => (
            <Pressable key={f} onPress={() => setStatus(f)} style={[s.chip, status === f && { backgroundColor: ACCENT }]}>
              <Text style={[s.chipText, status === f && { color: '#fff' }]}>{f === 'all' ? 'Toutes' : STATUSES[f].label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={orders}
        keyExtractor={o => String(o.id)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListEmptyComponent={!loading ? <Text style={[s.muted, { textAlign: 'center', marginTop: 40 }]}>Aucune commande</Text> : null}
        renderItem={({ item }) => <OrderRow order={item} onPress={() => navigation.navigate('OrderDetail', { id: item.id })} />}
      />
    </View>
  );
}

export function OrderDetailScreen({ route }: any) {
  const [order, setOrder] = useState<Order | null>(null);

  useEffect(() => { api<Order>(`/orders/${route.params.id}`).then(setOrder).catch(fail); }, [route.params.id]);

  const setStatus = (status: string) =>
    api<Order>(`/orders/${route.params.id}/status`, { method: 'POST', body: { status } }).then(setOrder).catch(fail);

  if (!order) return <View style={s.center}><ActivityIndicator color={GREEN} /></View>;
  const wa = (order.whatsapp || order.phone || '').replace(/\D/g, '');

  return (
    <ScrollView style={s.screen}>
      <View style={s.row}><Text style={s.title}>#{order.number}</Text><Badge status={order.status} /></View>
      <View style={s.card}>
        <Text style={s.bold}>{order.customer}</Text>
        <Text>{order.phone}</Text>
        <Text style={s.muted}>{order.address}</Text>
        <View style={[s.row, { marginTop: 12 }]}>
          {order.phone && <Pressable style={s.action} onPress={() => Linking.openURL(`tel:${order.phone}`)}><Text style={s.buttonText}>Appeler</Text></Pressable>}
          {wa !== '' && <Pressable style={[s.action, { backgroundColor: '#16a34a' }]} onPress={() => Linking.openURL(`https://wa.me/${wa}`)}><Text style={s.buttonText}>WhatsApp</Text></Pressable>}
        </View>
      </View>
      <View style={s.card}>
        {order.items?.map((i, idx) => (
          <View key={idx} style={{ marginBottom: 8 }}>
            <View style={s.row}><Text style={{ flex: 1 }}>{i.quantity} × {i.name}</Text><Text>{money(i.price * i.quantity)}</Text></View>
            {i.variants && <Text style={s.muted}>{Object.entries(i.variants).map(([k, v]) => `${k}: ${v}`).join(' · ')}</Text>}
          </View>
        ))}
        <View style={s.row}><Text style={s.muted}>Livraison</Text><Text>{money(order.shipping || 0)}</Text></View>
        <View style={s.row}><Text style={s.bold}>Total</Text><Text style={s.bold}>{money(order.total)}</Text></View>
        <Text style={s.muted}>Paiement : {order.payment_method} ({order.payment_status})</Text>
        {order.notes ? <Text style={s.muted}>Note : {order.notes}</Text> : null}
      </View>
      <Text style={[s.bold, { marginVertical: 8 }]}>Changer le statut</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 32 }}>
        {Object.entries(STATUSES).map(([key, st]) => (
          <Pressable key={key} disabled={key === order.status} onPress={() => setStatus(key)}
            style={[s.chip, { backgroundColor: key === order.status ? st.color : '#e2e8f0' }]}>
            <Text style={[s.chipText, key === order.status && { color: '#fff' }]}>{st.label}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

// ─── Products ───────────────────────────────────────────────────────────

export function ProductsScreen({ navigation }: any) {
  const [products, setProducts] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try { setProducts((await api<{ data: any[] }>(`/products?search=${encodeURIComponent(search)}`)).data); }
    catch (e) { fail(e); } finally { setLoading(false); }
  }, [search]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const patch = (p: any, body: object) =>
    api(`/products/${p.id}`, { method: 'POST', body }).then(load).catch(fail);

  const remove = (p: any) =>
    Alert.alert('Supprimer ce produit ?', p.name, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => api(`/products/${p.id}`, { method: 'DELETE' }).then(load).catch(fail) },
    ]);

  return (
    <View style={s.screen}>
      <View style={s.row}>
        <Text style={s.title}>Produits</Text>
        <Pressable style={[s.chip, { backgroundColor: ACCENT, marginRight: 0 }]} onPress={() => navigation.navigate('ProductForm', {})}>
          <Text style={[s.chipText, { color: '#fff' }]}>+ Ajouter</Text>
        </Pressable>
      </View>
      <TextInput style={s.input} placeholder="Rechercher un produit" value={search} onChangeText={setSearch} onSubmitEditing={load} returnKeyType="search" />
      <FlatList
        style={{ marginTop: 12 }}
        data={products}
        keyExtractor={p => String(p.id)}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        renderItem={({ item }) => (
          <View style={s.card}>
            <View style={s.rowGap}>
              {imageUrl(item.cover_image) ? <Image source={{ uri: imageUrl(item.cover_image)! }} style={s.thumb} /> : <View style={[s.thumb, { backgroundColor: '#e2e8f0' }]} />}
              <Text style={[s.bold, { flex: 1 }]}>{item.name}</Text>
              <Text style={s.bold}>{money(Number(item.sale_price || item.price))}</Text>
            </View>
            <Text style={[s.muted, item.stock === 0 && { color: '#ef4444', fontWeight: '700' }]}>
              {item.stock === 0 ? 'Rupture de stock' : `Stock : ${item.stock}`}
            </Text>
            <View style={s.row}>
              <View style={s.rowGap}>
                <Switch value={!!item.is_active} onValueChange={v => patch(item, { is_active: v })} trackColor={{ true: ACCENT }} />
                <Text style={s.muted}>{item.is_active ? 'Visible' : 'Masqué'}</Text>
              </View>
              <View style={s.rowGap}>
                {item.stock !== 0 && <Text style={s.link} onPress={() => patch(item, { stock: 0 })}>Rupture</Text>}
                <Text style={s.link} onPress={() => navigation.navigate('ProductForm', { id: item.id })}>Modifier</Text>
                <Text style={[s.link, { color: '#ef4444' }]} onPress={() => remove(item)}>Supprimer</Text>
              </View>
            </View>
          </View>
        )}
      />
    </View>
  );
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={s.muted}>{label}</Text>
      <TextInput style={[s.input, { marginTop: 4 }]} {...props} />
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
          name: p.name, description: p.description || '', price: String(p.price), sale_price: p.sale_price ? String(p.sale_price) : '',
          stock: String(p.stock), category_id: p.category_id, is_active: !!p.is_active,
        });
        setCurrentImage(p.cover_image);
      }).catch(fail);
    }
    navigation.setOptions({ title: id ? 'Modifier le produit' : 'Nouveau produit' });
  }, [id]);

  const save = async () => {
    setSaving(true);
    try {
      const body = new FormData();
      body.append('name', f.name);
      body.append('description', f.description);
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

  return (
    <ScrollView style={s.screen} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: 'center' }}>
        {(photo || imageUrl(currentImage)) ? <Image source={{ uri: (photo || imageUrl(currentImage))! }} style={s.photo} /> : <View style={[s.photo, { backgroundColor: '#e2e8f0' }]} />}
        <View style={[s.rowGap, { marginTop: 8 }]}>
          <Text style={s.link} onPress={() => pickPhoto(false)}>Galerie</Text>
          <Text style={s.link} onPress={() => pickPhoto(true)}>Appareil photo</Text>
        </View>
      </View>
      <Field label="Nom du produit *" value={f.name} onChangeText={v => setF({ ...f, name: v })} />
      <Field label="Prix *" keyboardType="numeric" value={f.price} onChangeText={v => setF({ ...f, price: v })} />
      <Field label="Prix promo" keyboardType="numeric" value={f.sale_price} onChangeText={v => setF({ ...f, sale_price: v })} />
      <Field label="Stock *" keyboardType="numeric" value={f.stock} onChangeText={v => setF({ ...f, stock: v })} />
      <Field label="Description" multiline value={f.description} onChangeText={v => setF({ ...f, description: v })} />
      <Text style={[s.muted, { marginTop: 12 }]}>Catégorie</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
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
      <Pressable style={[s.button, saving && { opacity: 0.6 }]} disabled={saving} onPress={save}>
        <Text style={s.buttonText}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Text>
      </Pressable>
    </ScrollView>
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
    <ScrollView style={s.screen} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={s.card}>
        <Text style={s.bold}>{editId ? 'Modifier' : 'Ajouter'}</Text>
        {fields.map(x => (
          <Field key={x.key} label={x.label} keyboardType={x.numeric ? 'numeric' : 'default'} value={form[x.key]}
            onChangeText={v => setForm({ ...form, [x.key]: v })} />
        ))}
        <View style={s.row}>
          <Pressable style={s.action} onPress={save}><Text style={s.buttonText}>{editId ? 'Mettre à jour' : 'Ajouter'}</Text></Pressable>
          {editId && <Pressable style={[s.action, { backgroundColor: '#94a3b8' }]} onPress={() => { setEditId(null); setForm(blank); }}><Text style={s.buttonText}>Annuler</Text></Pressable>}
        </View>
      </View>
      {items.length === 0 && !loading && <Text style={[s.muted, { textAlign: 'center' }]}>{empty}</Text>}
      {items.map(item => (
        <View key={item.id} style={s.card}>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.bold}>{item.name}</Text>
              <Text style={s.muted}>{summary(item)}</Text>
            </View>
            <Text style={s.link} onPress={() => edit(item)}>Modifier</Text>
            <Text style={[s.link, { color: '#ef4444' }]} onPress={() => remove(item)}>Supprimer</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

export const ShippingScreen = () => (
  <CrudScreen endpoint="/shipping" empty="Aucune zone de livraison" summary={z => `${money(Number(z.cost))}${z.delivery_time ? ' · ' + z.delivery_time : ''}`}
    fields={[{ key: 'name', label: 'Zone (ex : Ville principale)' }, { key: 'cost', label: 'Frais de livraison (0 = gratuit)', numeric: true }, { key: 'delivery_time', label: 'Délai (ex : 24h)' }]} />
);

export const CategoriesScreen = () => (
  <CrudScreen endpoint="/categories" empty="Aucune catégorie" summary={() => ''} fields={[{ key: 'name', label: 'Nom de la catégorie' }]} />
);

export function SettingsScreen({ navigation, onSwitchStore, onLogout }: any) {
  const [store, setStore] = useState<any>(null);
  useFocusEffect(useCallback(() => { api('/me').then(r => setStore(r.store)).catch(fail); }, []));

  const Row = ({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) => (
    <Pressable style={[s.card, s.row]} onPress={onPress}>
      <Text style={[s.bold, danger && { color: '#ef4444' }]}>{label}</Text><Text style={s.muted}>›</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <View style={s.profileHeader}>
        <View style={s.avatar}><Text style={{ fontSize: 28, color: '#fff', fontWeight: '800' }}>{(store?.name || '?').slice(0, 1).toUpperCase()}</Text></View>
        <View>
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>{store?.name}</Text>
          <Text style={{ color: '#a7f3d0' }}>{store?.url}</Text>
        </View>
      </View>
      <ScrollView style={{ padding: 16 }}>
        <Row label="Changer de boutique" onPress={onSwitchStore} />
        <Row label="Zones et prix de livraison" onPress={() => navigation.navigate('Shipping')} />
        <Row label="Catégories" onPress={() => navigation.navigate('Categories')} />
        <Row label="Ouvrir ma boutique en ligne" onPress={() => store?.url && Linking.openURL(store.url)} />
        <Row label="Se déconnecter" onPress={onLogout} danger />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc', padding: 16, paddingTop: 48 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  logo: { width: 84, height: 84, borderRadius: 20, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  title: { fontSize: 22, fontWeight: '800', color: GREEN },
  muted: { color: '#64748b', fontSize: 13 },
  bold: { fontWeight: '700', color: '#0f172a' },
  link: { color: GREEN, fontWeight: '700', fontSize: 13 },
  input: { alignSelf: 'stretch', backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, padding: 12, marginTop: 12 },
  button: { alignSelf: 'stretch', backgroundColor: ACCENT, borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 16 },
  buttonText: { color: '#fff', fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16 },
  stat: { width: '47.5%', borderRadius: 14, padding: 16, minHeight: 100, justifyContent: 'flex-end' },
  statValue: { fontSize: 22, fontWeight: '800', color: '#fff' },
  statLabel: { color: '#fff', fontWeight: '600', marginTop: 2 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#e2e8f0', gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#e2e8f0', marginRight: 8, alignSelf: 'flex-start' },
  chipText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  badge: { color: '#fff', fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  thumb: { width: 44, height: 44, borderRadius: 8 },
  photo: { width: 140, height: 140, borderRadius: 14 },
  action: { flex: 1, backgroundColor: ACCENT, borderRadius: 8, padding: 10, alignItems: 'center' },
  storeIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  storeIconText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  profileHeader: { backgroundColor: GREEN, paddingTop: 64, paddingBottom: 28, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomRightRadius: 36 },
  avatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: '#6ee7a1', backgroundColor: '#14664a', alignItems: 'center', justifyContent: 'center' },
});
