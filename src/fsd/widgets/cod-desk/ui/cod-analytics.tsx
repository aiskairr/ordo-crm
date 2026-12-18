"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  COD_STATUS_LABELS,
  formatDays,
  formatSom,
  getCodAnalytics,
  type CodStatus,
} from "@/src/fsd/entities/cod-payment";
import { getErrorText } from "@/src/fsd/shared/lib/errors";
import { useToast } from "@/src/fsd/shared/ui/toast";
import styles from "./cod-desk.module.css";

function toDateInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function formatDate(value: string) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium" }).format(new Date(value));
}

const badgeClass: Record<CodStatus, string> = {
  awaiting_client: styles.client,
  with_courier: styles.courier,
  in_cash: styles.cash,
  cancelled: styles.client,
};

export function CodAnalyticsView() {
  const { showToast } = useToast();
  const initial = useMemo(() => {
    const today = new Date();
    const from = new Date(today);
    from.setDate(today.getDate() - 13);
    return { dateFrom: toDateInput(from), dateTo: toDateInput(today) };
  }, []);
  const [range, setRange] = useState(initial);
  const query = useQuery({ queryKey: ["cod", "analytics", range.dateFrom, range.dateTo], queryFn: () => getCodAnalytics(range) });

  useEffect(() => {
    if (query.error) showToast({ tone: "error", title: "Не удалось загрузить аналитику", description: getErrorText(query.error) });
  }, [query.error, showToast]);

  const data = query.data;
  if (!data) return <p className={styles.empty}>{query.isLoading ? "Загружаю аналитику…" : "Нет данных."}</p>;

  return (
    <>
      <div className={styles.stats}>
        <div className={styles.stat}>
          <span>Должен клиент</span>
          <strong>{formatSom(data.totals.awaitingClient)}</strong>
          <small>{data.totals.awaitingClientCount} продаж ждут доставки</small>
        </div>
        <div className={styles.stat}>
          <span>Должен доставщик</span>
          <strong>{formatSom(data.totals.withCourier)}</strong>
          <small>{data.totals.withCourierCount} получено, но не сдано</small>
        </div>
        <div className={styles.stat}>
          <span>Деньги в кассе</span>
          <strong>{formatSom(data.totals.inCash)}</strong>
          <small>{data.totals.inCashCount} подтверждено кассой</small>
        </div>
      </div>

      <section className={styles.panel}>
        <div className={styles.head}>
          <div>
            <h2>Итог за сегодня</h2>
            <p>Ожидалось по доставкам на сегодня, получено доставщиками, сдано в кассу.</p>
          </div>
        </div>
        <div className={styles.stats}>
          <div className={styles.stat}><span>Ожидалось</span><strong>{formatSom(data.today.expected)}</strong></div>
          <div className={styles.stat}><span>Получено</span><strong>{formatSom(data.today.received)}</strong></div>
          <div className={styles.stat}><span>Сдано</span><strong>{formatSom(data.today.settled)}</strong></div>
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.head}>
          <div>
            <h2>Незакрытые остатки</h2>
            <p>Чем старше долг, тем выше в списке. Красным — просрочено по настройкам.</p>
          </div>
        </div>
        {data.open.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th>Продажа</th><th>Клиент</th><th>Доставщик</th><th>Состояние</th><th className={styles.num}>Сумма долга</th><th className={styles.num}>Возраст</th></tr>
              </thead>
              <tbody>
                {data.open.map((item) => (
                  <tr key={item.id}>
                    <td>{item.documentName || "-"}</td>
                    <td>{item.customerName || "-"}</td>
                    <td>{item.courierName || "не назначен"}</td>
                    <td><span className={`${styles.badge} ${badgeClass[item.status]}`}>{COD_STATUS_LABELS[item.status]}</span></td>
                    <td className={styles.num}>{formatSom(item.debtAmount)}</td>
                    <td className={`${styles.num} ${item.overdue ? styles.danger : ""}`}>{formatDays(item.ageDays)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className={styles.empty}>Незакрытых остатков нет.</p>}
      </section>

      <section className={styles.panel}>
        <div className={styles.head}>
          <div><h2>Долги по доставщикам</h2><p>Сколько получили и не сдали, и сколько ещё должны собрать.</p></div>
        </div>
        {data.couriers.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th>Доставщик</th><th className={styles.num}>Не сдал в кассу</th><th className={styles.num}>Ещё должен собрать</th><th className={styles.num}>Самый старый долг</th></tr>
              </thead>
              <tbody>
                {data.couriers.map((row) => (
                  <tr key={row.courierName}>
                    <td>{row.courierName}</td>
                    <td className={`${styles.num} ${row.overdue ? styles.danger : ""}`}>{formatSom(row.holds)} ({row.holdsCount})</td>
                    <td className={styles.num}>{formatSom(row.expected)} ({row.expectedCount})</td>
                    <td className={`${styles.num} ${row.overdue ? styles.danger : ""}`}>{row.holdsCount ? formatDays(row.oldestDays) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className={styles.empty}>Долгов нет.</p>}
      </section>

      <section className={styles.panel}>
        <div className={styles.head}>
          <div><h2>Расхождения</h2><p>«Должен был забрать» против «получил» и «сдал».</p></div>
          <div className={styles.numbers}>
            <label className={styles.field}><span>С</span><input type="date" value={range.dateFrom} onChange={(event) => setRange({ ...range, dateFrom: event.target.value })} /></label>
            <label className={styles.field}><span>По</span><input type="date" value={range.dateTo} onChange={(event) => setRange({ ...range, dateTo: event.target.value })} /></label>
          </div>
        </div>
        {data.discrepancies.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th>Дата</th><th>Продажа</th><th>Доставщик</th><th className={styles.num}>Должен был</th><th className={styles.num}>Получил</th><th className={styles.num}>Сдал</th><th>Комментарий</th></tr>
              </thead>
              <tbody>
                {data.discrepancies.map((item) => (
                  <tr key={item.id}>
                    <td>{formatDate(item.at)}</td>
                    <td>{item.documentName || item.customerName || "-"}</td>
                    <td>{item.courierName || "-"}</td>
                    <td className={styles.num}>{formatSom(item.expected)}</td>
                    <td className={`${styles.num} ${item.clientShortfall ? styles.danger : ""}`}>{formatSom(item.received)}</td>
                    <td className={`${styles.num} ${item.courierShortfall ? styles.danger : ""}`}>{item.settled || item.courierShortfall ? formatSom(item.settled) : "ещё не сдал"}</td>
                    <td>{item.note || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className={styles.empty}>За период расхождений нет.</p>}
      </section>

      <section className={styles.panel}>
        <div className={styles.head}>
          <div><h2>По дням</h2><p>Ожидалось — по плановой дате доставки, получено и сдано — по дате операции.</p></div>
        </div>
        {data.days.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Дата</th><th className={styles.num}>Ожидалось</th><th className={styles.num}>Получено</th><th className={styles.num}>Сдано</th></tr></thead>
              <tbody>
                {data.days.map((row) => (
                  <tr key={row.date}>
                    <td>{formatDate(row.date)}</td>
                    <td className={styles.num}>{formatSom(row.expected)}</td>
                    <td className={styles.num}>{formatSom(row.received)}</td>
                    <td className={styles.num}>{formatSom(row.settled)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className={styles.empty}>За период операций нет.</p>}
      </section>
    </>
  );
}
