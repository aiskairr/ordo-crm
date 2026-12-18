"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote } from "lucide-react";
import {
  COD_METHOD_LABELS,
  formatDays,
  formatSom,
  getCodList,
  settleCod,
  type CodRecord,
} from "@/src/fsd/entities/cod-payment";
import { getErrorText } from "@/src/fsd/shared/lib/errors";
import { useToast } from "@/src/fsd/shared/ui/toast";
import styles from "./cod-desk.module.css";

function daysSince(iso: string) {
  const time = new Date(iso).getTime();
  return Number.isFinite(time) ? Math.max(0, Math.floor((Date.now() - time) / 86400000)) : 0;
}

function SettleRow({ record, overdueDays }: { record: CodRecord; overdueDays: number }) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState(String(record.receivedAmount));
  const [note, setNote] = useState("");
  const age = daysSince(record.receivedAt);
  const mutation = useMutation({
    mutationFn: settleCod,
    onSuccess: async () => {
      showToast({ tone: "success", title: "Сдача подтверждена", description: `${record.documentName || "Продажа"}: деньги в кассе.` });
      await queryClient.invalidateQueries({ queryKey: ["cod"] });
    },
    onError: (caught) => showToast({ tone: "error", title: "Сдача не подтверждена", description: getErrorText(caught) }),
  });

  return (
    <div className={`${styles.row} ${age >= Math.max(1, overdueDays) ? styles.rowOverdue : ""}`}>
      <div className={styles.rowInfo}>
        <strong>{record.customerName || "Клиент не указан"} · {record.documentName || "без номера"}</strong>
        <span>
          Получено {formatSom(record.receivedAmount)} ({record.receivedMethod ? COD_METHOD_LABELS[record.receivedMethod] : "—"})
          {" · "}
          {age ? `у доставщика ${formatDays(age)}` : "получено сегодня"}
        </span>
        {record.receivedNote ? <span>Комментарий: {record.receivedNote}</span> : null}
      </div>
      <div className={styles.rowActions}>
        <label className={styles.field}>
          <span>Сдано, сом</span>
          <input value={amount} inputMode="decimal" onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label className={styles.field}>
          <span>Комментарий</span>
          <input value={note} placeholder="если сумма другая" onChange={(event) => setNote(event.target.value)} />
        </label>
      </div>
      <button
        type="button"
        className={styles.primary}
        disabled={mutation.isPending}
        onClick={() => mutation.mutate({ id: record.id, amount: Number(amount.replace(/\s/g, "").replace(",", ".")), note })}
      >
        {mutation.isPending ? "Сохраняю…" : "Подтвердить сдачу"}
      </button>
    </div>
  );
}

/** Касса: деньги, которые доставщики получили от клиентов, но ещё не сдали. Подтвердить может кассир/менеджер/владелец. */
export function CodSettlementPanel({ hideWhenEmpty = false }: { hideWhenEmpty?: boolean }) {
  const { showToast } = useToast();
  const query = useQuery({ queryKey: ["cod", "list"], queryFn: getCodList, refetchInterval: 60000 });

  useEffect(() => {
    if (query.error) showToast({ tone: "error", title: "Не удалось загрузить сдачу доставщиков", description: getErrorText(query.error) });
  }, [query.error, showToast]);

  const holding = useMemo(() => (query.data?.records ?? []).filter((record) => record.status === "with_courier"), [query.data]);
  const groups = useMemo(() => {
    const map = new Map<string, CodRecord[]>();
    for (const record of holding) {
      const key = record.courierName || "Доставщик не указан";
      map.set(key, [...(map.get(key) ?? []), record]);
    }
    return [...map.entries()];
  }, [holding]);

  if (query.isLoading || query.error) return null;
  const canSettle = query.data?.access.settle ?? false;
  if (!canSettle && hideWhenEmpty) return null;
  if (!holding.length && hideWhenEmpty) return null;

  return (
    <section className={styles.panel}>
      <div className={styles.head}>
        <div>
          <h2>Сдача денег от доставщиков</h2>
          <p>
            {holding.length
              ? `Ждут подтверждения: ${holding.length} на ${formatSom(holding.reduce((sum, record) => sum + record.receivedAmount, 0))}`
              : "Все деньги, полученные доставщиками, сданы в кассу."}
          </p>
        </div>
        <Banknote size={22} />
      </div>
      {groups.map(([courier, records]) => (
        <div key={courier} className={styles.group}>
          <div className={styles.groupHead}>
            <strong>{courier}</strong>
            <span>должен кассе {formatSom(records.reduce((sum, record) => sum + record.receivedAmount, 0))}</span>
          </div>
          {canSettle ? (
            records.map((record) => <SettleRow key={record.id} record={record} overdueDays={query.data?.settings.courierOverdueDays ?? 1} />)
          ) : (
            <p className={styles.empty}>Подтвердить сдачу может кассир, менеджер, бухгалтер или владелец.</p>
          )}
        </div>
      ))}
    </section>
  );
}
