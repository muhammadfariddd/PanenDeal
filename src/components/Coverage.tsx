"use client";
import { useState } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import { crops, provinces, rp, day, type Batch } from "@/lib/domain";
import snapshot from "@/lib/panel-snapshot.json";

type Observation = { observed: string; price: number };
const regional: Record<
  string,
  Partial<Record<Batch["crop"], Observation>>
> = snapshot.regions;

export function Coverage({ initial }: { initial?: string }) {
  const [region, select] = useState(initial || "Jawa Timur");
  const local = regional[region];
  const count = Object.keys(local ?? {}).length;
  return (
    <details className="coverage">
      <summary>
        <MapPin /> Cakupan arsip Bapanas <ChevronDown />
      </summary>
      <label>
        Lihat wilayah
        <select value={region} onChange={(e) => select(e.currentTarget.value)}>
          {provinces.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <p aria-live="polite">
        <b>
          {count} dari {crops.length}
        </b>{" "}
        komoditas memiliki data provinsi di {region}.
      </p>
      <ul>
        {crops.map((crop) => {
          const area = local?.[crop];
          const item = area ?? snapshot.national[crop];
          return (
            <li key={crop}>
              <div>
                {crop}
                <small>
                  {area ? "Provinsi" : "Nasional"} · {day(item.observed)}
                  {crop === "Gabah Kering Giling"
                    ? " · Penggilingan"
                    : crop === "Kedelai Biji Kering"
                      ? " · Lokal"
                      : ""}
                </small>
              </div>
              <b>{rp(item.price)}/kg</b>
            </li>
          );
        })}
      </ul>
      <small>
        Arsip diambil {day(snapshot.fetched)}. Harga nasional berlaku sebagai
        referensi umum. Pilihan ini hanya untuk melihat arsip dan tidak mengubah
        lokasi panen.
      </small>
    </details>
  );
}
