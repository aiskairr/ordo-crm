"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getCodList, saveCodSettings, type CodAccess, type CodSettings } from "@/src/fsd/entities/cod-payment";
import { getErrorText } from "@/src/fsd/shared/lib/errors";
import { useToast } from "@/src/fsd/shared/ui/toast";
import styles from "./cod-desk.module.css";

const toggles: Array<{ key: "requireReceiptOnClose" | "transferNeedsConfirm" | "requireDiffNote"; title: string; hint: string }> = [
  {
    key: "requireReceiptOnClose",
    title: "Доставку нельзя закрыть без отметки денег",
    hint: "Доставщик обязан указать, сколько получил и как (наличные или перевод), иначе статус «Доставлена» не поставится.",
  },
  {
    key: "transferNeedsConfirm",
    title: "Переводы тоже подтверждает касса",
    hint: "Если выключить, деньги, полученные переводом, сразу считаются в кассе.",
  },
  {
    key: "requireDiffNote",
    title: "Комментарий при расхождении обязателен",
    hint: "Получено меньше остатка или сдано меньше полученного — нужно объяснить причину.",
  },
];

/** Настройки учёта оплаты при доставке. Менять может только владелец. */
export function CodSettingsForm() {
  const query = useQuery({ queryKey: ["cod", "list"], queryFn: getCodList });
  if (!query.data) return <p className={styles.empty}>{query.error ? getErrorText(query.error) : "Загружаю настройки…"}</p>;
  return <SettingsEditor initial={query.data.settings} access={query.data.access} />;
}

function SettingsEditor({ initial, access }: { initial: CodSettings; access: CodAccess }) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<CodSettings>(initial);

  const mutation = useMutation({
    mutationFn: saveCodSettings,
    onSuccess: async (settings) => {
      setDraft(settings);
      showToast({ tone: "success", title: "Настройки сохранены", description: "Правила учёта оплаты при доставке обновлены." });
      await queryClient.invalidateQueries({ queryKey: ["cod"] });
    },
    onError: (caught) => showToast({ tone: "error", title: "Настройки не сохранены", description: getErrorText(caught) }),
  });

  const editable = access.configure;

  return (
    <section className={styles.panel}>
      <div className={styles.head}>
        <div>
          <h2>Настройки оплаты при доставке</h2>
          <p>{editable ? "Правила действуют сразу для всех сотрудников." : "Менять настройки может только владелец."}</p>
        </div>
      </div>
      <div className={styles.settings}>
        {toggles.map((toggle) => (
          <label key={toggle.key} className={styles.check}>
            <input
              type="checkbox"
              disabled={!editable}
              checked={draft[toggle.key]}
              onChange={(event) => setDraft({ ...draft, [toggle.key]: event.target.checked })}
            />
            <span>
              <strong>{toggle.title}</strong>
              <small>{toggle.hint}</small>
            </span>
          </label>
        ))}
        <div className={styles.numbers}>
          <label className={styles.field}>
            <span>Деньги у доставщика просрочены через, дней</span>
            <input
              type="number"
              min={0}
              max={60}
              disabled={!editable}
              value={draft.courierOverdueDays}
              onChange={(event) => setDraft({ ...draft, courierOverdueDays: Number(event.target.value) })}
            />
          </label>
          <label className={styles.field}>
            <span>Остаток с клиента просрочен через, дней</span>
            <input
              type="number"
              min={0}
              max={60}
              disabled={!editable}
              value={draft.clientOverdueDays}
              onChange={(event) => setDraft({ ...draft, clientOverdueDays: Number(event.target.value) })}
            />
          </label>
        </div>
        {editable ? (
          <div>
            <button type="button" className={styles.primary} disabled={mutation.isPending} onClick={() => mutation.mutate(draft)}>
              {mutation.isPending ? "Сохраняю…" : "Сохранить настройки"}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
