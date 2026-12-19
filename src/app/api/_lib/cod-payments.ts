import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Учёт оплаты при доставке (COD): остаток по продаже, который клиент отдаёт доставщику.
 *
 * Состояния записи:
 *  - awaiting_client — «должен клиент»: товар ещё не привезён / деньги не получены;
 *  - with_courier    — «должен доставщик»: доставщик получил деньги, но не сдал в кассу;
 *  - in_cash         — «деньги в кассе»: кассир/владелец подтвердил сдачу, остаток = 0;
 *  - cancelled       — отменено владельцем (например, продажа отменена).
 *
 * Хранилище: Supabase (таблицы crm_cod_records / crm_cod_settings, см. supabase/cod-payments.sql),
 * а без Supabase — отдельный файл cod-payments.json рядом с остальными данными CRM.
 */

type JsonRecord = Record<string, unknown>;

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
  /** Сумма заказа. */
  orderTotal: number;
  /** Оплачено сразу (задаток). */
  paidUpfront: number;
  /** Остаток к получению при доставке. */
  expectedAmount: number;
  /** Дата доставки по плану (ISO), по ней считается «ожидалось за день». */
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
  cancelledAt: string;
  cancelledBy: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
};

export type CodSettings = {
  /** Нельзя закрыть доставку (статус «Доставлена»), пока доставщик не отметил полученную сумму. */
  requireReceiptOnClose: boolean;
  /** Перевод тоже нужно подтверждать кассиру (иначе перевод сразу считается «в кассе»). */
  transferNeedsConfirm: boolean;
  /** Если полученная/сданная сумма не равна ожидаемой, комментарий обязателен. */
  requireDiffNote: boolean;
  /** Через сколько дней несданные деньги у доставщика считаются просроченными. */
  courierOverdueDays: number;
  /** Через сколько дней после продажи неполученный остаток считается просроченным. */
  clientOverdueDays: number;
};

export const defaultCodSettings: CodSettings = {
  requireReceiptOnClose: true,
  transferNeedsConfirm: true,
  requireDiffNote: true,
  courierOverdueDays: 1,
  clientOverdueDays: 3,
};

export type CodActor = { id: string; name: string; role: string };

export class CodError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "CodError";
    this.status = status;
  }
}

/* ------------------------------ helpers ------------------------------ */

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" ? (value as JsonRecord) : {};
}
function asString(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}
function asNumber(value: unknown, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}
function money(value: unknown) {
  return Math.round(asNumber(value) * 100) / 100;
}

const STATUSES: CodStatus[] = ["awaiting_client", "with_courier", "in_cash", "cancelled"];

function normalizeRecord(value: unknown): CodRecord {
  const row = asRecord(value);
  const status = STATUSES.includes(row.status as CodStatus) ? (row.status as CodStatus) : "awaiting_client";
  const method = row.receivedMethod === "cash" || row.receivedMethod === "transfer" ? row.receivedMethod : "";
  return {
    id: asString(row.id),
    deliveryId: asString(row.deliveryId),
    documentId: asString(row.documentId),
    documentName: asString(row.documentName),
    documentUrl: asString(row.documentUrl),
    branchName: asString(row.branchName),
    customerName: asString(row.customerName),
    customerPhone: asString(row.customerPhone),
    address: asString(row.address),
    sellerName: asString(row.sellerName),
    courierName: asString(row.courierName),
    orderTotal: money(row.orderTotal),
    paidUpfront: money(row.paidUpfront),
    expectedAmount: money(row.expectedAmount),
    dueAt: asString(row.dueAt),
    status,
    receivedAmount: money(row.receivedAmount),
    receivedMethod: method,
    receivedAt: asString(row.receivedAt),
    receivedBy: asString(row.receivedBy),
    receivedNote: asString(row.receivedNote),
    settledAmount: money(row.settledAmount),
    settledAt: asString(row.settledAt),
    settledBy: asString(row.settledBy),
    settledNote: asString(row.settledNote),
    cancelledAt: asString(row.cancelledAt),
    cancelledBy: asString(row.cancelledBy),
    createdAt: asString(row.createdAt),
    createdBy: asString(row.createdBy),
    updatedAt: asString(row.updatedAt),
  };
}

export function normalizeCodSettings(value: unknown): CodSettings {
  const row = asRecord(value);
  const bool = (key: keyof CodSettings) => (typeof row[key] === "boolean" ? (row[key] as boolean) : (defaultCodSettings[key] as boolean));
  const days = (key: keyof CodSettings) => {
    const number = Math.floor(asNumber(row[key], defaultCodSettings[key] as number));
    return Math.min(60, Math.max(0, number));
  };
  return {
    requireReceiptOnClose: bool("requireReceiptOnClose"),
    transferNeedsConfirm: bool("transferNeedsConfirm"),
    requireDiffNote: bool("requireDiffNote"),
    courierOverdueDays: days("courierOverdueDays"),
    clientOverdueDays: days("clientOverdueDays"),
  };
}

/* ------------------------------ storage ------------------------------ */

type Store = { records: CodRecord[]; settings: CodSettings };

const dataDir = process.env.ORDO_DATA_DIR || path.join(process.cwd(), ".ordo-data");
const dataFile = path.join(dataDir, "cod-payments.json");
const RECORDS_PATH = "/rest/v1/crm_cod_records";
const SETTINGS_PATH = "/rest/v1/crm_cod_settings";

function supabaseConfig() {
  return {
    url: String(process.env.SUPABASE_URL || "").trim().replace(/\/$/, ""),
    key: String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim(),
  };
}

function isSupabaseConfigured() {
  const config = supabaseConfig();
  return Boolean(config.url && config.key);
}

// Если миграция ещё не применена (таблиц нет), работаем через локальный файл,
// чтобы раздел не падал с 500. Проверку повторяем раз в 30 секунд.
let tablesCheckedAt = 0;
let tablesMissing = false;
async function isSupabaseEnabled() {
  if (!isSupabaseConfigured()) return false;
  if (tablesMissing && Date.now() - tablesCheckedAt < 30_000) return false;
  if (!tablesMissing && tablesCheckedAt && Date.now() - tablesCheckedAt < 30_000) return true;
  const config = supabaseConfig();
  try {
    const response = await fetch(`${config.url}${RECORDS_PATH}?select=id&limit=1`, {
      headers: { apikey: config.key, Authorization: `Bearer ${config.key}` },
      cache: "no-store",
    });
    tablesMissing = response.status === 404 || response.status === 400;
    if (!tablesMissing && !response.ok) tablesMissing = false;
  } catch {
    tablesMissing = false;
  }
  tablesCheckedAt = Date.now();
  return !tablesMissing;
}

async function supabase(apiPath: string, init: RequestInit = {}) {
  const config = supabaseConfig();
  const response = await fetch(`${config.url}${apiPath}`, {
    ...init,
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.headers || {}),
    },
    cache: "no-store",
  });
  const text = await response.text();
  const payload = text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null;
  if (!response.ok) {
    const code = asString(asRecord(payload).code);
    if (response.status === 404 || code === "PGRST205" || code === "42P01") {
      throw new CodError("Таблицы учёта оплаты при доставке не созданы. Примените миграцию supabase/cod-payments.sql.", 503);
    }
    throw new CodError(asString(asRecord(payload).message) || `Ошибка Supabase (${response.status}).`, 503);
  }
  return payload;
}

// Файловое хранилище: записи сериализуем, чтобы два запроса не затёрли друг друга.
let fileQueue: Promise<unknown> = Promise.resolve();
function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = fileQueue.then(task, task);
  fileQueue = run.catch(() => undefined);
  return run;
}

async function readFileStore(): Promise<Store> {
  try {
    const parsed = asRecord(JSON.parse(await readFile(dataFile, "utf8")));
    return {
      records: (Array.isArray(parsed.records) ? parsed.records : []).map(normalizeRecord).filter((record) => record.id),
      settings: normalizeCodSettings(parsed.settings),
    };
  } catch {
    return { records: [], settings: { ...defaultCodSettings } };
  }
}

async function writeFileStore(store: Store) {
  await mkdir(dataDir, { recursive: true });
  await writeFile(dataFile, JSON.stringify(store, null, 2));
}

export async function listCodRecords(): Promise<CodRecord[]> {
  if (await isSupabaseEnabled()) {
    const rows = (await supabase(`${RECORDS_PATH}?select=id,data&order=created_at.desc&limit=5000`)) as JsonRecord[];
    return rows.map((row) => normalizeRecord({ ...asRecord(row.data), id: asString(row.id) }));
  }
  return (await readFileStore()).records;
}

export async function getCodSettings(): Promise<CodSettings> {
  if (await isSupabaseEnabled()) {
    const rows = (await supabase(`${SETTINGS_PATH}?select=data&key=eq.main`)) as JsonRecord[];
    return normalizeCodSettings(rows[0]?.data);
  }
  return (await readFileStore()).settings;
}

export async function saveCodSettings(input: unknown, actor: CodActor): Promise<CodSettings> {
  if (!["admin", "owner"].includes(actor.role)) throw new CodError("Настройки может менять только владелец.", 403);
  const settings = normalizeCodSettings({ ...(await getCodSettings()), ...asRecord(input) });
  if (await isSupabaseEnabled()) {
    await supabase(SETTINGS_PATH, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ key: "main", data: settings, updated_at: new Date().toISOString() }),
    });
    return settings;
  }
  return exclusive(async () => {
    const store = await readFileStore();
    store.settings = settings;
    await writeFileStore(store);
    return settings;
  });
}

async function upsertRecord(record: CodRecord) {
  if (await isSupabaseEnabled()) {
    await supabase(RECORDS_PATH, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        id: record.id,
        status: record.status,
        delivery_id: record.deliveryId,
        data: record,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      }),
    });
    return;
  }
  await exclusive(async () => {
    const store = await readFileStore();
    const index = store.records.findIndex((item) => item.id === record.id);
    if (index >= 0) store.records[index] = record;
    else store.records.unshift(record);
    await writeFileStore(store);
  });
}

async function requireRecord(id: string) {
  const record = (await listCodRecords()).find((item) => item.id === id);
  if (!record) throw new CodError("Запись об оплате при доставке не найдена.", 404);
  return record;
}

export async function findCodByDelivery(deliveryId: string) {
  if (!deliveryId) return null;
  return (await listCodRecords()).find((item) => item.deliveryId === deliveryId && item.status !== "cancelled") ?? null;
}

/* ------------------------------ permissions ------------------------------ */

const DELIVERY_ROLES = ["admin", "owner", "manager", "seller", "logistics"];
const CASH_ROLES = ["admin", "owner", "accountant", "manager"];

export function canReceiveCod(actor: CodActor) {
  return DELIVERY_ROLES.includes(actor.role);
}
/** Подтверждать сдачу в кассу: кассир/менеджер, бухгалтер и владелец. Сам доставщик подтверждать свою сдачу не может. */
export function canSettleCod(actor: CodActor) {
  return CASH_ROLES.includes(actor.role);
}

/* ------------------------------ commands ------------------------------ */

export async function createCodRecord(input: JsonRecord, actor: CodActor): Promise<CodRecord | null> {
  const orderTotal = money(input.orderTotal);
  const paidUpfront = money(input.paidUpfront);
  const expectedAmount = money(input.expectedAmount ?? orderTotal - paidUpfront);
  if (expectedAmount <= 0) return null;
  const now = new Date().toISOString();
  const record: CodRecord = {
    ...normalizeRecord({}),
    id: randomUUID(),
    deliveryId: asString(input.deliveryId),
    documentId: asString(input.documentId),
    documentName: asString(input.documentName),
    documentUrl: asString(input.documentUrl),
    branchName: asString(input.branchName),
    customerName: asString(input.customerName),
    customerPhone: asString(input.customerPhone),
    address: asString(input.address),
    sellerName: asString(input.sellerName),
    courierName: asString(input.courierName),
    orderTotal,
    paidUpfront,
    expectedAmount,
    dueAt: asString(input.dueAt) || now,
    status: "awaiting_client",
    createdAt: now,
    createdBy: actor.name,
    updatedAt: now,
  };
  await upsertRecord(record);
  return record;
}

export async function assignCodCourier(id: string, courierName: string, actor: CodActor) {
  if (!canReceiveCod(actor)) throw new CodError("Нет прав назначать доставщика.", 403);
  const record = await requireRecord(id);
  if (record.status !== "awaiting_client") throw new CodError("Доставщика можно менять, пока деньги не получены.");
  const next = { ...record, courierName: courierName.trim(), updatedAt: new Date().toISOString() };
  await upsertRecord(next);
  return next;
}

export async function receiveCod(id: string, input: JsonRecord, actor: CodActor) {
  if (!canReceiveCod(actor)) throw new CodError("Нет прав отмечать получение денег.", 403);
  const record = await requireRecord(id);
  if (record.status !== "awaiting_client") throw new CodError("Получение по этой доставке уже отмечено.", 409);
  const settings = await getCodSettings();
  const amount = money(input.amount);
  const method: CodMethod | "" = input.method === "cash" || input.method === "transfer" ? input.method : "";
  const note = asString(input.note).trim();
  if (!method) throw new CodError("Выберите способ: наличные или перевод.");
  if (!(amount > 0)) throw new CodError("Укажите, сколько денег реально получено от клиента.");
  if (amount > record.expectedAmount) throw new CodError(`Получено больше остатка (${record.expectedAmount}). Проверьте сумму.`);
  if (settings.requireDiffNote && amount !== record.expectedAmount && !note) {
    throw new CodError("Сумма отличается от остатка — укажите комментарий, почему.");
  }
  const now = new Date().toISOString();
  const autoSettle = method === "transfer" && !settings.transferNeedsConfirm;
  const next: CodRecord = {
    ...record,
    // Доставщик берёт на себя задачу, если её никто не назначил.
    courierName: record.courierName || actor.name,
    status: autoSettle ? "in_cash" : "with_courier",
    receivedAmount: amount,
    receivedMethod: method,
    receivedAt: now,
    receivedBy: actor.name,
    receivedNote: note,
    ...(autoSettle ? { settledAmount: amount, settledAt: now, settledBy: "авто (перевод)" } : {}),
    updatedAt: now,
  };
  await upsertRecord(next);
  return next;
}

export async function settleCod(id: string, input: JsonRecord, actor: CodActor) {
  if (!canSettleCod(actor)) throw new CodError("Подтвердить сдачу может кассир, менеджер, бухгалтер или владелец.", 403);
  const record = await requireRecord(id);
  if (record.status !== "with_courier") throw new CodError("Сдача подтверждается только для денег, которые на руках у доставщика.", 409);
  const settings = await getCodSettings();
  const amount = input.amount === undefined || input.amount === "" ? record.receivedAmount : money(input.amount);
  const note = asString(input.note).trim();
  if (!(amount > 0) && !note) throw new CodError("Если доставщик ничего не сдал, укажите комментарий.");
  if (amount < 0 || amount > record.receivedAmount) throw new CodError("Сданная сумма не может быть больше полученной.");
  if (settings.requireDiffNote && amount !== record.receivedAmount && !note) {
    throw new CodError("Сдано меньше, чем получено — укажите комментарий.");
  }
  const now = new Date().toISOString();
  const next: CodRecord = {
    ...record,
    status: "in_cash",
    settledAmount: amount,
    settledAt: now,
    settledBy: actor.name,
    settledNote: note,
    updatedAt: now,
  };
  await upsertRecord(next);
  return next;
}

export async function cancelCod(id: string, actor: CodActor) {
  if (!["admin", "owner"].includes(actor.role)) throw new CodError("Отменить запись может только владелец.", 403);
  const record = await requireRecord(id);
  if (record.status === "in_cash") throw new CodError("Деньги уже в кассе — запись отменить нельзя.", 409);
  const now = new Date().toISOString();
  const next: CodRecord = { ...record, status: "cancelled", cancelledAt: now, cancelledBy: actor.name, updatedAt: now };
  await upsertRecord(next);
  return next;
}

/* ------------------------------ analytics ------------------------------ */

export type CodOpenItem = CodRecord & {
  /** Дней с момента продажи. */
  ageDays: number;
  /** Дней в текущем состоянии долга (у клиента — с продажи, у доставщика — с получения). */
  stageAgeDays: number;
  overdue: boolean;
  /** Сколько ещё должен тот, на ком долг сейчас. */
  debtAmount: number;
};

export type CodCourierDebt = {
  courierName: string;
  /** Получил, но не сдал. */
  holds: number;
  holdsCount: number;
  /** Ожидается получить по назначенным доставкам. */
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
  /** Клиент отдал меньше остатка. */
  clientShortfall: number;
  /** Доставщик сдал меньше, чем получил. */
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

function localDate(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function daysBetween(from: string, now: Date) {
  const start = new Date(from).getTime();
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.floor((now.getTime() - start) / 86400000));
}

export function buildCodAnalytics(records: CodRecord[], settings: CodSettings, range: { dateFrom?: string; dateTo?: string } = {}, now = new Date()): CodAnalytics {
  const live = records.filter((record) => record.status !== "cancelled");
  const open: CodOpenItem[] = live
    .filter((record) => record.status === "awaiting_client" || record.status === "with_courier")
    .map((record) => {
      const withCourier = record.status === "with_courier";
      const ageDays = daysBetween(record.createdAt, now);
      const stageAgeDays = withCourier ? daysBetween(record.receivedAt, now) : ageDays;
      const limit = withCourier ? settings.courierOverdueDays : settings.clientOverdueDays;
      return {
        ...record,
        ageDays,
        stageAgeDays,
        overdue: stageAgeDays >= Math.max(1, limit),
        debtAmount: withCourier ? record.receivedAmount : record.expectedAmount,
      };
    })
    .sort((a, b) => b.ageDays - a.ageDays);

  const sum = (items: CodRecord[], pick: (record: CodRecord) => number) => items.reduce((total, record) => total + pick(record), 0);
  const awaiting = live.filter((record) => record.status === "awaiting_client");
  const holding = live.filter((record) => record.status === "with_courier");
  const inCash = live.filter((record) => record.status === "in_cash");

  const courierMap = new Map<string, CodCourierDebt>();
  const courierOf = (name: string) => {
    const key = name || "Доставщик не назначен";
    let row = courierMap.get(key);
    if (!row) {
      row = { courierName: key, holds: 0, holdsCount: 0, expected: 0, expectedCount: 0, oldestDays: 0, overdue: false };
      courierMap.set(key, row);
    }
    return row;
  };
  for (const item of open) {
    const row = courierOf(item.courierName);
    if (item.status === "with_courier") {
      row.holds += item.receivedAmount;
      row.holdsCount += 1;
      row.oldestDays = Math.max(row.oldestDays, item.stageAgeDays);
      row.overdue = row.overdue || item.overdue;
    } else {
      row.expected += item.expectedAmount;
      row.expectedCount += 1;
    }
  }

  const inRange = (iso: string) => {
    const date = localDate(iso);
    if (!date) return false;
    if (range.dateFrom && date < range.dateFrom) return false;
    if (range.dateTo && date > range.dateTo) return false;
    return true;
  };

  const discrepancies: CodDiscrepancy[] = live
    .filter((record) => record.receivedAt)
    .map((record) => {
      const clientShortfall = Math.max(0, record.expectedAmount - record.receivedAmount);
      const courierShortfall = record.status === "in_cash" ? Math.max(0, record.receivedAmount - record.settledAmount) : 0;
      return {
        id: record.id,
        documentName: record.documentName,
        customerName: record.customerName,
        courierName: record.courierName,
        expected: record.expectedAmount,
        received: record.receivedAmount,
        settled: record.settledAmount,
        clientShortfall,
        courierShortfall,
        note: [record.receivedNote, record.settledNote].filter(Boolean).join(" · "),
        at: record.settledAt || record.receivedAt,
      };
    })
    .filter((item) => (item.clientShortfall > 0 || item.courierShortfall > 0) && inRange(item.at))
    .sort((a, b) => b.at.localeCompare(a.at));

  const dayMap = new Map<string, CodDaySummary>();
  const day = (date: string) => {
    let row = dayMap.get(date);
    if (!row) {
      row = { date, expected: 0, received: 0, settled: 0 };
      dayMap.set(date, row);
    }
    return row;
  };
  for (const record of live) {
    const dueDate = localDate(record.dueAt || record.createdAt);
    if (dueDate) day(dueDate).expected += record.expectedAmount;
    if (record.receivedAt) day(localDate(record.receivedAt)).received += record.receivedAmount;
    if (record.status === "in_cash" && record.settledAt) day(localDate(record.settledAt)).settled += record.settledAmount;
  }
  const todayKey = localDate(now);
  const days = [...dayMap.values()]
    .filter((row) => row.date && (!range.dateFrom || row.date >= range.dateFrom) && (!range.dateTo || row.date <= range.dateTo))
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    generatedAt: now.toISOString(),
    totals: {
      awaitingClient: sum(awaiting, (record) => record.expectedAmount),
      awaitingClientCount: awaiting.length,
      withCourier: sum(holding, (record) => record.receivedAmount),
      withCourierCount: holding.length,
      inCash: sum(inCash, (record) => record.settledAmount),
      inCashCount: inCash.length,
    },
    open,
    couriers: [...courierMap.values()].sort((a, b) => b.holds - a.holds || b.expected - a.expected),
    discrepancies,
    days,
    today: dayMap.get(todayKey) ?? { date: todayKey, expected: 0, received: 0, settled: 0 },
  };
}
