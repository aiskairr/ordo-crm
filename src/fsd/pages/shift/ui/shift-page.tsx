"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShiftPanel } from "@/src/fsd/features/retail-shift";
import { apiClient } from "@/src/fsd/shared/api";
import styles from "./shift-page.module.css";

type Store = { id: string; href: string; name: string };

async function loadStores(): Promise<Store[]> {
  const result = await apiClient<{ retailStores?: Array<Record<string, unknown>> }>("/api/retail-stores");
  return (result.retailStores ?? [])
    .map((store) => ({ id: String(store.id ?? ""), href: String(store.href ?? store.id ?? ""), name: String(store.name ?? "") }))
    .filter((store) => store.href);
}

export function ShiftPage() {
  const storesQuery = useQuery({ queryKey: ["shift-page", "stores"], queryFn: loadStores });
  const [chosen, setChosen] = useState("");
  const stores = storesQuery.data ?? [];
  const store = stores.find((item) => item.href === chosen) ?? stores[0];

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p>Касса</p>
        <h1>Смена</h1>
        <span>Откройте смену в начале дня и закройте в конце, сверив выручку с деньгами в кассе.</span>
      </header>
      {stores.length > 1 ? (
        <label className={styles.store}>
          Точка продаж
          <select value={store?.href ?? ""} onChange={(event) => setChosen(event.target.value)}>
            {stores.map((item) => (
              <option key={item.href} value={item.href}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {store ? <ShiftPanel key={store.href} retailStoreHref={store.href} storeName={store.name} /> : <p className={styles.empty}>{storesQuery.isLoading ? "Загрузка..." : "Нет доступной точки продаж."}</p>}
    </section>
  );
}
