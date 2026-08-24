import { apiClient } from "@/src/fsd/shared/api";
import { sortByRussianName } from "@/src/fsd/shared/lib/sort-by-name";

export type BankCommissionPayment = {
  saleId: string;
  saleName: string;
  customerName: string;
  moment: string;
  amount: number;
  rate: number;
  commission: number;
  netAmount: number;
};

export type BankCommissionRow = {
  paymentType: string;
  bankName: string;
  turnover: number;
  commission: number;
  netAmount: number;
  paymentCount: number;
  averageRate: number;
  shareOfTotalCommission: number;
  payments: BankCommissionPayment[];
};

export type BankCommissionReport = {
  rows: BankCommissionRow[];
  bankOptions: string[];
  paymentTypeOptions: string[];
  totals: {
    commission: number;
    turnover: number;
    netAmount: number;
    paymentCount: number;
    averageRate: number;
    topCommissionBank?: { paymentType?: string };
  };
};

export type BankCommissionFilters = {
  dateFrom: string;
  dateTo: string;
  bank?: string;
  paymentType?: string;
};

export type PaymentTypeDirectoryItem = {
  id: string;
  href: string;
  name: string;
  ratePercent: number;
  comment: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function asArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function normalizePayment(value: unknown): BankCommissionPayment {
  const record = asRecord(value);
  return {
    saleId: asString(record.saleId),
    saleName: asString(record.saleName),
    customerName: asString(record.customerName),
    moment: asString(record.moment),
    amount: asNumber(record.amount),
    rate: asNumber(record.rate),
    commission: asNumber(record.commission),
    netAmount: asNumber(record.netAmount),
  };
}

function normalizeRow(value: unknown): BankCommissionRow {
  const record = asRecord(value);
  return {
    paymentType: asString(record.paymentType),
    bankName: asString(record.bankName),
    turnover: asNumber(record.turnover),
    commission: asNumber(record.commission),
    netAmount: asNumber(record.netAmount),
    paymentCount: asNumber(record.paymentCount),
    averageRate: asNumber(record.averageRate),
    shareOfTotalCommission: asNumber(record.shareOfTotalCommission),
    payments: asArray(record.payments).map(normalizePayment),
  };
}

function normalizePaymentTypeDirectoryItem(value: unknown): PaymentTypeDirectoryItem {
  const record = asRecord(value);
  const href = asString(record.href);
  const rawId = asString(record.id) || href;
  const id = rawId.split("/").filter(Boolean).at(-1) || rawId;
  return {
    id,
    href,
    name: asString(record.name),
    ratePercent: Math.round(asNumber(record.rate) * 10_000) / 100,
    comment: asString(record.comment),
  };
}

export async function getPaymentTypeDirectory() {
  const payload = asRecord(await apiClient<unknown>("/api/payment-types", { cache: "no-store" }));
  const items = asArray(payload.paymentTypes)
    .map(normalizePaymentTypeDirectoryItem)
    .filter((item) => item.id && item.name);
  return sortByRussianName(items);
}

export async function getBankCommissionSession() {
  const payload = asRecord(await apiClient<unknown>("/api/crm/session"));
  const user = asRecord(payload.user);
  return { role: asString(user.role) };
}

export async function createPaymentType(input: { name: string; ratePercent: number }) {
  const payload = asRecord(await apiClient<unknown>("/api/payment-types", { method: "POST", body: input }));
  return normalizePaymentTypeDirectoryItem(payload.paymentType);
}

export async function updatePaymentType(id: string, input: { name: string; ratePercent: number }) {
  const payload = asRecord(await apiClient<unknown>(`/api/payment-types/${encodeURIComponent(id)}`, { method: "PUT", body: input }));
  return normalizePaymentTypeDirectoryItem(payload.paymentType);
}

export async function getBankCommissions(filters: BankCommissionFilters): Promise<BankCommissionReport> {
  const params = new URLSearchParams({ dateFrom: filters.dateFrom, dateTo: filters.dateTo });
  if (filters.bank) params.set("bank", filters.bank);
  if (filters.paymentType) params.set("paymentType", filters.paymentType);
  const payload = asRecord(await apiClient<unknown>(`/api/reports/bank-commissions?${params.toString()}`, { timeoutMs: 60000 }));
  const totals = asRecord(payload.totals);

  return {
    rows: asArray(payload.rows).map(normalizeRow).filter((row) => row.paymentType),
    bankOptions: asArray(payload.bankOptions).map(String),
    paymentTypeOptions: asArray(payload.paymentTypeOptions).map(String),
    totals: {
      commission: asNumber(totals.commission),
      turnover: asNumber(totals.turnover),
      netAmount: asNumber(totals.netAmount),
      paymentCount: asNumber(totals.paymentCount),
      averageRate: asNumber(totals.averageRate),
      topCommissionBank: asRecord(totals.topCommissionBank),
    },
  };
}
