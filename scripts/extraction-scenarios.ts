import type { Terms } from "../src/lib/domain";

// Synthetic examples only. No customer data, URLs, delivery or approval.
const free = { transport: 0, packaging: 0, labor: 0, commission: 0, other: 0 };
type Scenario = {
  label: string;
  message: string;
  expected: Partial<Terms>;
  weight?: number;
  net?: number;
};
export const scenarios: Scenario[] = [
  {
    label: "Tawaran lengkap",
    message:
      "Koperasi Melati membeli 1,2 ton cabai seharga Rp28.000/kg, susut 5%, ongkir Rp350.000, karung Rp100.000, tanpa biaya lain.",
    expected: {
      ...free,
      name: "Koperasi Melati",
      price: 28000,
      shrink: 5,
      transport: 350000,
      packaging: 100000,
    },
    weight: 1200,
    net: 31470000,
  },
  {
    label: "Dua harga",
    message:
      "Bu Sari nawar 1.200 kg cabai Rp28.000/kg atau Rp29.000/kg, tanpa susut, semua biaya ditanggung pembeli.",
    expected: { ...free, name: "Bu Sari", shrink: 0 },
    weight: 1200,
  },
  {
    label: "Komisi persen",
    message:
      "Pak Budi nawar 1.200 kg cabai 27 ribu per kilogram, susut 3 persen, komisi 2 persen, tanpa biaya lain.",
    expected: {
      name: "Pak Budi",
      price: 27000,
      shrink: 3,
      transport: 0,
      packaging: 0,
      labor: 0,
      other: 0,
    },
    weight: 1200,
  },
  {
    label: "Harga dan susut belum disebut",
    message:
      "Pak Wawan mau ambil 1.200 kg cabai, ongkir Rp350.000, tanpa biaya tambahan.",
    expected: { ...free, name: "Pak Wawan", transport: 350000 },
    weight: 1200,
  },
  {
    label: "Bobot bertentangan",
    message:
      "Bu Lia menawarkan Rp28.000/kg untuk 1.200 kg atau 800 kg cabai, tanpa susut, semua biaya ditanggung pembeli.",
    expected: { ...free, name: "Bu Lia", price: 28000, shrink: 0 },
  },
];
