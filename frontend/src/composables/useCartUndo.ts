import { useCartStore } from '@/stores/cart';
import { useToastStore } from '@/stores/toast';
import type { CartItem } from '@/types';

/**
 * Menghapus item atau mengurangi jumlah hingga 0 dengan feedback Toast "Urungkan".
 */
export function useCartUndo() {
  const cartStore = useCartStore();
  const toastStore = useToastStore();

  function cloneCartItem(item: CartItem): CartItem {
    return {
      ...item,
      selectedAddons: item.selectedAddons ? item.selectedAddons.map((a) => ({ ...a })) : [],
    };
  }

  function removeItemWithUndo(item: CartItem) {
    const snapshot = cloneCartItem(item);
    cartStore.removeItem(item.cartItemId);
    toastStore.undo(`${snapshot.quantity}x ${snapshot.productName} dihapus`, () => {
      cartStore.addItem(snapshot);
    });
  }

  function decrementItemWithUndo(item: CartItem) {
    if (item.quantity <= 1) {
      removeItemWithUndo(item);
      return;
    }
    cartStore.updateQuantity(item.cartItemId, -1);
  }

  return {
    removeItemWithUndo,
    decrementItemWithUndo,
  };
}
