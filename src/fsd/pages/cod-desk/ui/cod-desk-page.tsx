"use client";

import { useState } from "react";
import { CodAnalyticsView, CodSettingsForm, CodSettlementPanel } from "@/src/fsd/widgets/cod-desk";
import styles from "./cod-desk-page.module.css";

type Tab = "settle" | "analytics" | "settings";

const tabs: Array<[Tab, string]> = [
  ["settle", "Сдача в кассу"],
  ["analytics", "Аналитика"],
  ["settings", "Настройки"],
];

export function CodDeskPage() {
  const [tab, setTab] = useState<Tab>("settle");
  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p>Деньги при доставке</p>
        <h1>Оплата при доставке</h1>
        <span>Остатки, которые клиенты отдают доставщикам: кто должен, сколько и как давно.</span>
      </header>
      <div className={styles.tabs} role="tablist">
        {tabs.map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={tab === value} className={tab === value ? styles.active : ""} onClick={() => setTab(value)}>
            {label}
          </button>
        ))}
      </div>
      {tab === "settle" ? <CodSettlementPanel /> : null}
      {tab === "analytics" ? <CodAnalyticsView /> : null}
      {tab === "settings" ? <CodSettingsForm /> : null}
    </section>
  );
}
