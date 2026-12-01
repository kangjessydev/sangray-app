/**
 * Sumber kebenaran tunggal (Single Source of Truth) untuk koordinat & alamat kafe Sangray.
 * Digunakan oleh modul Pricing, Operations, dan menjadi acuan API `/api/v1/pricing/cafe-location`.
 */
export const CAFE_COORDINATES = {
  latitude: -7.027892859620936,
  longitude: 107.54536381349256,
} as const;

export const CAFE_LOCATION = {
  name: 'Sangray',
  address: 'Jl. Sukaramai no.111 Cingcin, Soreang, Bandung, Jawa Barat 40914 (kmp. cingcin kolot)',
  latitude: CAFE_COORDINATES.latitude,
  longitude: CAFE_COORDINATES.longitude,
  ownDeliveryRadiusM: 1000,
  mapsUrl: `https://maps.google.com/?q=${CAFE_COORDINATES.latitude},${CAFE_COORDINATES.longitude}`,
} as const;
