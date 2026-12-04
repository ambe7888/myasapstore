// French label for an order status as the server sends it ("pending", "Pending", "processing"...).
// Unknown statuses are shown as they are.
const LABELS: Record<string, string> = {
  pending: 'En attente',
  processing: 'En préparation',
  confirmed: 'Confirmée',
  shipped: 'Expédiée',
  delivered: 'Livrée',
  completed: 'Terminée',
  cancelled: 'Annulée',
  canceled: 'Annulée',
  refunded: 'Remboursée',
  failed: 'Échouée',
  paid: 'Payée',
  unpaid: 'Non payée',
  on_hold: 'En suspens',
  'on hold': 'En suspens',
};

export function orderStatusLabel(status: unknown): string {
  const value = String(status ?? '');
  return LABELS[value.trim().toLowerCase()] || value;
}
