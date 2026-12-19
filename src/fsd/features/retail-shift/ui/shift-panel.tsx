"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { closeRetailShift, getRetailShifts, openRetailShift, type RetailShift } from "../api/shift-api";
import { getErrorText } from "@/src/fsd/shared/lib/errors";
import { useToast } from "@/src/fsd/shared/ui/toast";
import styles from "./shift-panel.module.css";

function som(value: number) {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value)} сом`;
}

function toNumber(value: string) {
  return Number(value.replace(",", ".")) || 0;
}

function CloseForm({ shift, onDone }: { shift: RetailShift; onDone: () => void }) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [cash, setCash] = useState(String(shift.proceedsCash));
  const [noCash, setNoCash] = useState(String(shift.proceedsNoCash));
  const [note, setNote] = useState("");
  const diffCash = Math.round((toNumber(cash) - shift.proceedsCash) * 100) / 100;
  const diffNoCash = Math.round((toNumber(noCash) - shift.proceedsNoCash) * 100) / 100;
  const hasDiff = diffCash !== 0 || diffNoCash !== 0;

  const mutation = useMutation({
    mutationFn: closeRetailShift,
    onSuccess: async (result) => {
      const { cash: dCash, noCash: dNoCash } = result.discrepancy;
      const diffText = dCash || dNoCash ? ` Расхождение: наличные ${som(dCash)}, безнал ${som(dNoCash)}.` : " Расхождений нет.";
      showToast({ tone: dCash || dNoCash ? "error" : "success", title: `Смена ${result.shift.name} закрыта`, description: diffText.trim() });
      await queryClient.invalidateQueries({ queryKey: ["retail-shifts"] });
      onDone();
    },
    onError: (caught) => showToast({ tone: "error", title: "Смена не закрыта", description: getErrorText(caught) }),
  });

  return (
    <div className={styles.form}>
      <label>
        Наличных в кассе (факт)
        <input inputMode="decimal" value={cash} onChange={(event) => setCash(event.target.value)} />
      </label>
      <label>
        Безнал по терминалу (факт)
        <input inputMode="decimal" value={noCash} onChange={(event) => setNoCash(event.target.value)} />
      </label>
      <div className={`${styles.diff} ${styles.wide} ${hasDiff ? styles.diffBad : styles.diffOk}`}>
        По системе: наличные {som(shift.proceedsCash)}, безнал {som(shift.proceedsNoCash)}.{" "}
        {hasDiff ? `Расхождение: наличные ${som(diffCash)}, безнал ${som(diffNoCash)}.` : "Расхождений нет."}
      </div>
      {hasDiff ? (
        <label className={styles.wide}>
          Комментарий к расхождению
          <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Почему суммы не сходятся" />
        </label>
      ) : null}
      <div className={`${styles.actions} ${styles.wide}`}>
        <button
          type="button"
          className={`${styles.button} ${styles.primary}`}
          disabled={mutation.isPending || (hasDiff && !note.trim())}
          onClick={() => mutation.mutate({ shiftHref: shift.href, receivedCash: toNumber(cash), receivedNoCash: toNumber(noCash), note: note.trim() })}
        >
          {mutation.isPending ? "Закрываю..." : "Закрыть смену"}
        </button>
        <button type="button" className={styles.button} onClick={onDone}>
          Отмена
        </button>
      </div>
    </div>
  );
}

/** Открытие и закрытие кассовой смены МойСклад для выбранной точки продаж, со сверкой выручки при закрытии. */
export function ShiftPanel({ retailStoreHref, storeName }: { retailStoreHref: string; storeName?: string }) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [closing, setClosing] = useState(false);
  const shiftsQuery = useQuery({
    queryKey: ["retail-shifts", retailStoreHref],
    queryFn: () => getRetailShifts(retailStoreHref),
    enabled: Boolean(retailStoreHref),
    refetchInterval: 60000,
  });
  const openMutation = useMutation({
    mutationFn: () => openRetailShift(retailStoreHref),
    onSuccess: async (result) => {
      showToast({ tone: "success", title: `Смена ${result.shift.name} открыта`, description: storeName });
      await queryClient.invalidateQueries({ queryKey: ["retail-shifts"] });
    },
    onError: (caught) => showToast({ tone: "error", title: "Смена не открыта", description: getErrorText(caught) }),
  });

  // Текущая смена — самая свежая. Если она закрыта, смена закрыта, даже если где-то остались старые незакрытые.
  const latestShift = (shiftsQuery.data ?? [])[0];
  const openShift = latestShift && !latestShift.closed ? latestShift : undefined;
  if (shiftsQuery.isLoading || shiftsQuery.isError) return null;

  return (
    <section className={styles.panel}>
      <div className={styles.head}>
        <div className={styles.title}>
          {openShift ? (
            <>
              <strong className={styles.open}>Смена {openShift.name} открыта</strong>
              <span>
                с {new Date(openShift.moment).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · выручка: наличные {som(openShift.proceedsCash)}, безнал {som(openShift.proceedsNoCash)}
              </span>
            </>
          ) : (
            <>
              <strong className={styles.closed}>Смена закрыта</strong>
              <span>Смена откроется и при первой продаже, либо откройте её сами.</span>
            </>
          )}
        </div>
        <div className={styles.actions}>
          {openShift ? (
            !closing ? (
              <button type="button" className={styles.button} onClick={() => setClosing(true)}>
                Закрыть смену
              </button>
            ) : null
          ) : (
            <button type="button" className={`${styles.button} ${styles.primary}`} disabled={openMutation.isPending} onClick={() => openMutation.mutate()}>
              {openMutation.isPending ? "Открываю..." : "Открыть смену"}
            </button>
          )}
        </div>
      </div>
      {openShift && closing ? <CloseForm shift={openShift} onDone={() => setClosing(false)} /> : null}
    </section>
  );
}
