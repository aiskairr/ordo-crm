"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  assignCodCourier,
  COD_METHOD_LABELS,
  COD_STATUS_LABELS,
  formatSom,
  getCourierNames,
  receiveCod,
  type CodAccess,
  type CodMethod,
  type CodRecord,
  type CodSettings,
} from "@/src/fsd/entities/cod-payment";
import { getErrorText } from "@/src/fsd/shared/lib/errors";
import { useToast } from "@/src/fsd/shared/ui/toast";
import styles from "./deliveries-page.module.css";

const badgeClass = {
  awaiting_client: styles.codAwaiting,
  with_courier: styles.codCourier,
  in_cash: styles.codCash,
  cancelled: styles.codAwaiting,
} as const;

/** Остаток к получению при доставке: три числа, доставщик, отметка полученных денег. */
export function CodDeliveryBlock({
  record,
  access,
  settings,
  autoOpen,
  onOpened,
}: {
  record: CodRecord;
  access: CodAccess;
  settings: CodSettings;
  /** Открыть форму сразу (доставщик пытался закрыть доставку статусом). */
  autoOpen: boolean;
  onOpened: () => void;
}) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(record.expectedAmount));
  const [method, setMethod] = useState<CodMethod>("cash");
  const [note, setNote] = useState("");
  const showForm = open || autoOpen;
  const awaiting = record.status === "awaiting_client";
  const namesQuery = useQuery({ queryKey: ["cod", "courier-names"], queryFn: getCourierNames, enabled: awaiting && access.receive });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["cod"] });
    await queryClient.invalidateQueries({ queryKey: ["deliveries"] });
  };
  const receiveMutation = useMutation({
    mutationFn: receiveCod,
    onSuccess: async () => {
      setOpen(false);
      onOpened();
      showToast({ tone: "success", title: "Деньги отмечены", description: "Доставка закрыта. Сдайте деньги в кассу — это подтвердит кассир." });
      await refresh();
    },
    onError: (caught) => showToast({ tone: "error", title: "Не удалось отметить деньги", description: getErrorText(caught) }),
  });
  const assignMutation = useMutation({
    mutationFn: assignCodCourier,
    onSuccess: refresh,
    onError: (caught) => showToast({ tone: "error", title: "Доставщик не назначен", description: getErrorText(caught) }),
  });

  return (
    <div className={styles.cod}>
      <div className={styles.codHead}>
        <strong>Оплата при доставке</strong>
        <span className={`${styles.codBadge} ${badgeClass[record.status]}`}>{COD_STATUS_LABELS[record.status]}</span>
      </div>
      <div className={styles.codNumbers}>
        <div><span>Сумма заказа</span><strong>{formatSom(record.orderTotal)}</strong></div>
        <div><span>Оплачено сразу</span><strong>{formatSom(record.paidUpfront)}</strong></div>
        <div>
          <span>{awaiting ? "Забрать у клиента" : "Остаток по заказу"}</span>
          <strong className={awaiting ? styles.codTake : undefined}>{formatSom(record.expectedAmount)}</strong>
        </div>
      </div>
      <div>
        <span>Доставщик: </span>
        <strong>{record.courierName || "не назначен"}</strong>
        {record.status !== "awaiting_client" ? (
          <span>
            {" · получено "}{formatSom(record.receivedAmount)} ({record.receivedMethod ? COD_METHOD_LABELS[record.receivedMethod] : "—"})
            {record.status === "in_cash" ? `, сдано ${formatSom(record.settledAmount)}` : ", ждёт сдачи в кассу"}
          </span>
        ) : null}
      </div>

      {awaiting && access.receive ? (
        <div className={styles.codActions}>
          <select
            aria-label="Доставщик"
            value={record.courierName}
            disabled={assignMutation.isPending}
            onChange={(event) => assignMutation.mutate({ id: record.id, courierName: event.target.value })}
          >
            <option value="">Назначить доставщика…</option>
            {[...new Set([record.courierName, ...(namesQuery.data ?? [])].filter(Boolean))].map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
          <button type="button" className={styles.codButton} disabled={assignMutation.isPending} onClick={() => assignMutation.mutate({ id: record.id, self: true })}>
            Взять на себя
          </button>
          <button type="button" className={styles.codButton} onClick={() => setOpen(true)}>
            Закрыть доставку и отметить деньги
          </button>
        </div>
      ) : null}

      {awaiting && showForm ? (
        <form
          className={styles.codForm}
          onSubmit={(event) => {
            event.preventDefault();
            receiveMutation.mutate({ id: record.id, amount: Number(amount.replace(/\s/g, "").replace(",", ".")), method, note });
          }}
        >
          <label>
            <span>Получено от клиента, сом</span>
            <input value={amount} inputMode="decimal" onChange={(event) => setAmount(event.target.value)} />
          </label>
          <label>
            <span>Способ</span>
            <select value={method} onChange={(event) => setMethod(event.target.value as CodMethod)}>
              <option value="cash">Наличные</option>
              <option value="transfer">Перевод</option>
            </select>
          </label>
          <label>
            <span>Комментарий{settings.requireDiffNote ? " (если сумма другая)" : ""}</span>
            <input value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          <button type="submit" className={styles.codButton} disabled={receiveMutation.isPending}>
            {receiveMutation.isPending ? "Сохраняю…" : "Деньги получил, закрыть"}
          </button>
          <button type="button" className={styles.codButton} onClick={() => { setOpen(false); onOpened(); }}>
            Отмена
          </button>
        </form>
      ) : null}
    </div>
  );
}
