// @vitest-environment happy-dom
import { createApp, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

describe('Batch 3B — AdminOrderDetailCustomerCard, AdminOrderPrepSheet, & AdminOrderPickupHandoverSheet', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    setActivePinia(createPinia());
  });

  it('[T-G3-05] AdminOrderDetailCustomerCard tidak menampilkan "Ambil Sendiri • Ambil Sendiri" atau label PO/Terjadwal', async () => {
    const { default: AdminOrderDetailCustomerCard } = await import(
      '@/components/admin/orders/AdminOrderDetailCustomerCard.vue'
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(AdminOrderDetailCustomerCard, {
      order: {
        id: 'ord-1',
        orderNumber: 'SG-PICK-1',
        customerName: 'Budi',
        customerPhone: '081234567890',
        orderType: 'pickup',
        status: 'placed',
        createdAt: '2026-12-04T05:00:00.000Z',
        hasPreorder: true,
      },
      parsedAddress: { address: '', landmark: null },
      googleMapsUrl: '',
    });
    app.mount(container);
    await nextTick();

    const text = container.textContent ?? '';
    expect(text).toContain('Ambil Sendiri');
    expect(text).not.toContain('Ambil Sendiri • Ambil Sendiri');
    expect(text).not.toContain('Pre-Order');
    expect(text).not.toContain('Terjadwal');

    app.unmount();
    container.remove();
  });

  it('[T-G3-05] AdminOrderPrepSheet untuk order QRIS pending menampilkan "BELUM LUNAS" (bukan "COD")', async () => {
    const { default: AdminOrderPrepSheet } = await import(
      '@/components/admin/orders/AdminOrderPrepSheet.vue'
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(AdminOrderPrepSheet, {
      open: true,
      variant: 'accept',
      order: {
        id: 'ord-qris-1',
        orderNumber: 'SG-QRIS-1',
        customerName: 'Budi',
        orderType: 'pickup',
        status: 'awaiting_payment',
        paymentStatus: 'pending',
        paymentMethodCodeSnapshot: 'gopay_qris',
        paymentMethodSnapshot: { name: 'GoPay / QRIS Merchant', archetype: 'qr_image' },
        totalAmount: '25000',
        items: [{ id: 'i1', productName: 'Kopi Susu', quantity: 1 }],
      },
    });
    app.use(createPinia());
    app.mount(container);
    await nextTick();

    const text = document.body.textContent ?? '';
    expect(text).toContain('BELUM LUNAS');
    expect(text).not.toContain('COD');

    app.unmount();
    container.remove();
  });

  it('[T-G3-05] AdminOrderPickupHandoverSheet belum lunas tidak menyuruh "Tagih sebesar ... di kasir"', async () => {
    const { default: AdminOrderPickupHandoverSheet } = await import(
      '@/components/admin/orders/AdminOrderPickupHandoverSheet.vue'
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const app = createApp(AdminOrderPickupHandoverSheet, {
      open: true,
      order: {
        id: 'ord-pick-2',
        orderNumber: 'SG-PICK-2',
        customerName: 'Budi',
        orderType: 'pickup',
        status: 'ready',
        paymentStatus: 'unpaid',
        paymentMethodCodeSnapshot: 'gopay_qris',
        totalAmount: '25000',
        items: [{ id: 'i1', productName: 'Kopi Susu', quantity: 1 }],
      },
    });
    app.mount(container);
    await nextTick();

    const text = document.body.textContent ?? '';
    expect(text).not.toContain('Tagih sebesar');
    expect(text).toContain('QRIS / Transfer');

    app.unmount();
    container.remove();
  });
});
