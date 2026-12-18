export type CodStatus = "awaiting_client" | "with_courier" | "in_cash" | "cancelled";
export type CodMethod = "cash" | "transfer";

export type CodRecord = {
  id: string;
  deliveryId: string;
  documentId: string;
  documentName: string;
  documentUrl: string;
  branchName: string;
  customerName: string;
  customerPhone: string;
  address: string;
  sellerName: string;
  courierName: string;
  orderTotal: number;
  paidUpfront: number;
  expectedAmount: number;
  dueAt: string;
  status: CodStatus;
  receivedAmount: number;
  receivedMethod: CodMethod | "";
  receivedAt: string;
  receivedBy: string;
  receivedNote: string;
  settledAmount: number;
  settledAt: string;
  settledBy: string;
  settledNote: string;
  createdAt: string;
};

export type CodSettings = {
  requireReceiptOnClose: boolean;
  transferNeedsConfirm: boolean;
  requireDiffNote: boolean;
  courierOverdueDays: number;
  clientOverdueDays: number;
};

export type CodAccess = { receive: boolean; settle: boolean; configure: boolean };

export type CodOpenItem = CodRecord & {
  ageDays: number;
  stageAgeDays: number;
  overdue: boolean;
  debtAmount: number;
};

export type CodCourierDebt = {
  courierName: string;
  holds: number;
  holdsCount: number;
  expected: number;
  expectedCount: number;
  oldestDays: number;
  overdue: boolean;
};

export type CodDiscrepancy = {
  id: string;
  documentName: string;
  customerName: string;
  courierName: string;
  expected: number;
  received: number;
  settled: number;
  clientShortfall: number;
  courierShortfall: number;
  note: string;
  at: string;
};

export type CodDaySummary = { date: string; expected: number; received: number; settled: number };

export type CodAnalytics = {
  generatedAt: string;
  totals: {
    awaitingClient: number;
    awaitingClientCount: number;
    withCourier: number;
    withCourierCount: number;
    inCash: number;
    inCashCount: number;
  };
  open: CodOpenItem[];
  couriers: CodCourierDebt[];
  discrepancies: CodDiscrepancy[];
  days: CodDaySummary[];
  today: CodDaySummary;
};

export const COD_STATUS_LABELS: Record<CodStatus, string> = {
  awaiting_client: "Должен клиент",
  with_courier: "Должен доставщик",
  in_cash: "Деньги в кассе",
  cancelled: "Отменено",
};

export const COD_METHOD_LABELS: Record<CodMethod, string> = {
  cash: "Наличные",
  transfer: "Перевод",
};

export function formatSom(value: number) {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value)} сом`;
}

export function formatDays(days: number) {
  const last = days % 10;
  const tens = days % 100;
  if (tens >= 11 && tens <= 14) return `${days} дней`;
  if (last === 1) return `${days} день`;
  if (last >= 2 && last <= 4) return `${days} дня`;
  return `${days} дней`;
}
