"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { CalendarDays, CreditCard, FileText, PackageCheck, Printer, RotateCcw, ShieldCheck, WalletCards } from "lucide-react";
import styles from "./public-reconciliation-page.module.css";

type ProductRow = {
  code: string;
  name: string;
  quantity: number;
  price: number;
  amount: number;
};

type MovementDocument = {
  id: string;
  name: string;
  typeLabel: string;
  moment: string;
  amount: number;
  paid: number;
  unpaid: number;
  sourceAmount: number;
  currencyIsoCode: string;
  exchangeRate: number;
  organizationName: string;
  storeName: string;
  paymentType: string;
  comment: string;
  products: ProductRow[];
};

type PublicReconciliation = {
  companyName: string;
  generatedAt: string;
  expiresAt: string;
  period: { dateFrom: string; dateTo: string };
  debtor: {
    name: string;
    customerTypeLabel: string;
    phone: string;
    inn: string;
    actualAddress: string;
  };
  totals: {
    amount: number;
    paid: number;
    returned: number;
    debt: number;
    documents: number;
    payments: number;
    returns: number;
  };
  documents: MovementDocument[];
  payments: Array<{
    id: string;
    name: string;
    moment: string;
    amount: number;
    sourceAmount: number;
    currencyIsoCode: string;
    exchangeRate: number;
    organizationName: string;
    description: string;
  }>;
  returns: MovementDocument[];
  act: {
    customerName: string;
    date: string;
    rows: Array<{ id: string; moment: string; operation: string; debit: number; credit: number }>;
    totals: { debit: number; credit: number; saldo: number };
  };
  paymentQr: { url: string; label: string };
};

const money = (value: number) => `${new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(value || 0)} сом`;

function dateTime(value: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function shortDate(value: string) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium" }).format(date);
}

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function printGoodsInvoice(document: MovementDocument, companyName: string, customerName: string) {
  const frame = window.document.createElement("iframe");
  frame.setAttribute("title", `Товарная накладная №${document.name}`);
  frame.style.position = "fixed";
  frame.style.width = "1px";
  frame.style.height = "1px";
  frame.style.opacity = "0";
  frame.style.pointerEvents = "none";
  window.document.body.appendChild(frame);

  const printableDocument = frame.contentDocument;
  if (!printableDocument) {
    frame.remove();
    return;
  }

  const rows = document.products.length
    ? document.products.map((product, index) => `
        <tr>
          <td>${index + 1}</td>
          <td><strong>${escapeHtml(product.name)}</strong>${product.code ? `<small>Код: ${escapeHtml(product.code)}</small>` : ""}</td>
          <td class="number">${escapeHtml(product.quantity)}</td>
          <td class="number">${escapeHtml(money(product.price))}</td>
          <td class="number"><strong>${escapeHtml(money(product.amount))}</strong></td>
        </tr>`).join("")
    : '<tr><td colspan="5" class="empty">Позиции в документе отсутствуют.</td></tr>';

  printableDocument.open();
  printableDocument.write(`<!doctype html>
    <html lang="ru"><head><meta charset="utf-8" />
      <title>Товарная накладная №${escapeHtml(document.name)}</title>
      <style>
        @page { size: A4 portrait; margin: 14mm; }
        * { box-sizing: border-box; }
        body { margin: 0; color: #111827; background: #fff; font: 13px/1.45 Arial, sans-serif; }
        header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid #111827; padding-bottom: 14px; }
        h1 { margin: 0 0 6px; font-size: 25px; } p { margin: 2px 0; }
        .meta { margin: 18px 0; display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 24px; }
        .meta div { display: flex; justify-content: space-between; gap: 12px; border-bottom: 1px solid #d1d5db; padding: 5px 0; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #9ca3af; padding: 8px; text-align: left; vertical-align: top; }
        th { background: #f3f4f6; font-size: 11px; text-transform: uppercase; }
        tr { break-inside: avoid; }
        td small { display: block; color: #4b5563; margin-top: 3px; }
        .number { text-align: right; white-space: nowrap; }
        .empty { text-align: center; color: #6b7280; }
        .total { display: flex; justify-content: flex-end; gap: 24px; margin-top: 14px; font-size: 18px; }
        .signatures { display: grid; grid-template-columns: repeat(2, 1fr); gap: 48px; margin-top: 42px; }
        .signatures div { border-top: 1px solid #111827; padding-top: 7px; color: #4b5563; }
      </style></head><body>
        <header><div><h1>ТОВАРНАЯ НАКЛАДНАЯ</h1><p>№ <strong>${escapeHtml(document.name)}</strong> от ${escapeHtml(dateTime(document.moment))}</p></div><strong>${escapeHtml(companyName)}</strong></header>
        <section class="meta">
          <div><span>Поставщик</span><strong>${escapeHtml(companyName)}</strong></div>
          <div><span>Покупатель</span><strong>${escapeHtml(customerName)}</strong></div>
          <div><span>Склад</span><strong>${escapeHtml(document.storeName || "Не указан")}</strong></div>
          <div><span>Организация</span><strong>${escapeHtml(document.organizationName || companyName)}</strong></div>
        </section>
        <table><thead><tr><th>№</th><th>Товар</th><th class="number">Кол-во</th><th class="number">Цена</th><th class="number">Сумма</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="total"><span>Итого:</span><strong>${escapeHtml(money(document.amount))}</strong></div>
        <section class="signatures"><div>Отпустил / подпись</div><div>Получил / подпись</div></section>
      </body></html>`);
  printableDocument.close();

  window.setTimeout(() => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    window.setTimeout(() => frame.remove(), 1_000);
  }, 250);
}

function DocumentList({ rows, emptyText, companyName, customerName }: {
  rows: MovementDocument[];
  emptyText: string;
  companyName: string;
  customerName: string;
}) {
  if (!rows.length) return <div className={styles.empty}>{emptyText}</div>;
  return (
    <div className={styles.documentList}>
      {rows.map((document) => (
        <details key={`${document.typeLabel}-${document.id}`} className={styles.documentCard} open>
          <summary>
            <div>
              <strong>{document.typeLabel} №{document.name}</strong>
              <span>{dateTime(document.moment)} · {document.storeName || document.organizationName || "Склад не указан"}</span>
            </div>
            <div className={styles.documentAmount}>
              <strong>{money(document.amount)}</strong>
              <span className={styles.invoiceBadge}>Товарная накладная · {document.products.length} поз.</span>
            </div>
          </summary>
          <div className={styles.documentMeta}>
            {document.paymentType ? <span>Оплата: <b>{document.paymentType}</b></span> : null}
            {document.exchangeRate > 1 ? <span>{document.sourceAmount.toLocaleString("ru-RU")} {document.currencyIsoCode} × {document.exchangeRate}</span> : null}
            {document.comment ? <span>{document.comment}</span> : null}
          </div>
          <div className={styles.productsTableWrap}>
            <div className={styles.invoiceHeading}>
              <strong>Товарная накладная №{document.name}</strong>
              <span>Что получено по документу</span>
            </div>
            {document.products.length ? (
              <table className={styles.productsTable}>
                <thead><tr><th>№</th><th>Товар</th><th>Кол-во</th><th>Цена</th><th>Сумма</th></tr></thead>
                <tbody>
                  {document.products.map((product, index) => (
                    <tr key={`${document.id}-${product.code}-${index}`}>
                      <td>{index + 1}</td>
                      <td><b>{product.name}</b>{product.code ? <small>Код {product.code}</small> : null}</td>
                      <td>{product.quantity}</td>
                      <td>{money(product.price)}</td>
                      <td><b>{money(product.amount)}</b></td>
                    </tr>
                  ))}
                  <tr className={styles.invoiceTotal}>
                    <td colSpan={4}><b>Итого по накладной</b></td>
                    <td><b>{money(document.amount)}</b></td>
                  </tr>
                </tbody>
              </table>
            ) : <div className={styles.emptyProducts}>Позиции этой накладной не найдены в МойСклад.</div>}
          </div>
          <div className={styles.invoiceActions}>
            <button type="button" onClick={() => printGoodsInvoice(document, companyName, customerName)}>
              <Printer size={16} /> Распечатать товарную накладную
            </button>
          </div>
        </details>
      ))}
    </div>
  );
}

export default function PublicReconciliationPage({ params }: { params: Promise<{ token: string }> }) {
  const [data, setData] = useState<PublicReconciliation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    params.then(async ({ token }) => {
      const response = await fetch(`/api/public-reconciliation/${encodeURIComponent(token)}`, { cache: "no-store" }).catch(() => null);
      if (cancelled) return;
      const payload = await response?.json().catch(() => null) as { message?: string } | PublicReconciliation | null;
      if (!response?.ok || !payload || !("debtor" in payload)) {
        setError(payload && "message" in payload ? payload.message || "" : "");
        setLoading(false);
        return;
      }
      setData(payload);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [params]);

  if (loading) return <main className={styles.state}><div>Формируем актуальный акт сверки…</div></main>;
  if (!data) {
    return (
      <main className={styles.state}>
        <div className={styles.errorCard}>
          <ShieldCheck size={32} />
          <h1>Ссылка недоступна</h1>
          <p>{error || "Ссылка не найдена, отключена или срок её действия закончился."}</p>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <Image src="/ordo-logo.svg" alt="BelekKassa" width={48} height={48} priority />
          <div><strong>{data.companyName}</strong><span>Взаиморасчёты с контрагентом</span></div>
        </div>
        <button type="button" onClick={() => window.print()}><Printer size={18} /> Печать</button>
      </header>

      <section className={styles.hero}>
        <div>
          <p>Публичный акт сверки</p>
          <h1>{data.debtor.name}</h1>
          <div className={styles.heroMeta}>
            <span><CalendarDays size={16} /> {shortDate(data.period.dateFrom)} — {shortDate(data.period.dateTo)}</span>
            <span>{data.debtor.customerTypeLabel || "Контрагент"}</span>
            {data.debtor.phone ? <span>{data.debtor.phone}</span> : null}
            {data.debtor.inn ? <span>ИНН {data.debtor.inn}</span> : null}
          </div>
        </div>
        <article className={styles.debtCard}>
          <span>Остаток долга</span>
          <strong>{money(data.totals.debt)}</strong>
          <small>Дебет − платежи − возвраты</small>
        </article>
      </section>

      <section className={styles.stats}>
        <article><FileText size={20} /><span>Накладных</span><strong>{data.totals.documents}</strong><small>{money(data.totals.amount)}</small></article>
        <article><CreditCard size={20} /><span>Входящих платежей</span><strong>{data.totals.payments}</strong><small>{money(data.totals.paid)}</small></article>
        <article><RotateCcw size={20} /><span>Возвратов</span><strong>{data.totals.returns}</strong><small>{money(data.totals.returned)}</small></article>
      </section>

      <nav className={styles.navigation} aria-label="Разделы акта сверки">
        <a href="#documents">Накладные</a>
        <a href="#payments">Платежи</a>
        <a href="#returns">Возвраты</a>
        <a href="#act">Акт сверки</a>
        {data.paymentQr.url ? <a href="#payment">Оплата</a> : null}
      </nav>

      <section id="documents" className={styles.section}>
        <div className={styles.sectionTitle}><PackageCheck size={22} /><div><h2>Товарные накладные</h2><p>В каждой накладной показано, какие товары, в каком количестве и по какой цене были получены.</p></div></div>
        <DocumentList rows={data.documents} emptyText="Накладных за выбранный период нет." companyName={data.companyName} customerName={data.debtor.name} />
      </section>

      <section id="payments" className={styles.section}>
        <div className={styles.sectionTitle}><WalletCards size={22} /><div><h2>Входящие платежи</h2><p>Платежи, привязанные к вашему контрагенту.</p></div></div>
        <div className={styles.tableWrap}>
          <table className={styles.movementsTable}>
            <thead><tr><th>Дата</th><th>Документ</th><th>Организация</th><th>Сумма</th></tr></thead>
            <tbody>
              {data.payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{dateTime(payment.moment)}</td>
                  <td><b>Платёж №{payment.name}</b>{payment.description ? <small>{payment.description}</small> : null}</td>
                  <td>{payment.organizationName || "—"}</td>
                  <td><b>{money(payment.amount)}</b></td>
                </tr>
              ))}
              {!data.payments.length ? <tr><td colSpan={4}>Платежей за выбранный период нет.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>

      <section id="returns" className={styles.section}>
        <div className={styles.sectionTitle}><RotateCcw size={22} /><div><h2>Возвраты</h2><p>Возвращённые товары уменьшают остаток задолженности.</p></div></div>
        <DocumentList rows={data.returns} emptyText="Возвратов за выбранный период нет." companyName={data.companyName} customerName={data.debtor.name} />
      </section>

      <section id="act" className={`${styles.section} ${styles.actSection}`}>
        <div className={styles.actHeader}>
          <h2>АКТ СВЕРКИ</h2>
          <p>взаимных расчётов по состоянию на {data.act.date} между {data.companyName} и {data.act.customerName}</p>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.actTable}>
            <thead><tr><th>№</th><th>Операция</th><th>Дебет</th><th>Кредит</th></tr></thead>
            <tbody>
              {data.act.rows.map((row, index) => (
                <tr key={row.id}><td>{index + 1}</td><td>{row.operation}</td><td>{row.debit ? money(row.debit) : "—"}</td><td>{row.credit ? money(row.credit) : "—"}</td></tr>
              ))}
              <tr><td colSpan={2}><b>Обороты за период</b></td><td><b>{money(data.act.totals.debit)}</b></td><td><b>{money(data.act.totals.credit)}</b></td></tr>
              <tr className={styles.balanceRow}><td colSpan={2}><b>Остаток долга</b></td><td colSpan={2}><b>{money(data.totals.debt)}</b></td></tr>
            </tbody>
          </table>
        </div>
        <div className={styles.signatures}><div><span>От {data.companyName}</span><b>__________________</b></div><div><span>От контрагента</span><b>__________________</b></div></div>
      </section>

      {data.paymentQr.url ? (
        <section id="payment" className={styles.paymentSection}>
          <div><p>Оплата</p><h2>{data.paymentQr.label}</h2><span>Откройте платёжную страницу, чтобы внести оплату.</span></div>
          <a href={data.paymentQr.url} target="_blank" rel="noreferrer">Перейти к оплате</a>
        </section>
      ) : null}

      <footer className={styles.footer}>
        <span>Сформировано {dateTime(data.generatedAt)}</span>
        <span>Ссылка действует до {dateTime(data.expiresAt)}</span>
        <strong><ShieldCheck size={15} /> Данные получены из учётной системы</strong>
      </footer>
    </main>
  );
}
