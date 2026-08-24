import "server-only";

import { randomUUID } from "node:crypto";

type JsonRecord = Record<string, unknown>;

const TABLE_PATH = "/rest/v1/crm_product_catalog_history";
const LIST_COLUMNS = "id,title,subtitle,show_prices,price_type_name,items_count,created_by,created_at";

export type ProductCatalogHistoryEntry = {
  id: string;
  title: string;
  subtitle: string;
  showPrices: boolean;
  priceTypeName: string;
  itemsCount: number;
  createdBy: string;
  createdAt: string;
};

export type ProductCatalogHistoryRecord = ProductCatalogHistoryEntry & {
  payload: JsonRecord;
};

export class ProductCatalogHistoryStorageError extends Error {
  status: number;

  constructor(message: string, status = 503) {
    super(message);
    this.name = "ProductCatalogHistoryStorageError";
    this.status = status;
  }
}

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" ? value as JsonRecord : {};
}

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function getConfig() {
  return {
    url: String(process.env.SUPABASE_URL || "").trim().replace(/\/$/, ""),
    key: String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim(),
  };
}

function storageError(status: number, payload: unknown) {
  const row = asRecord(payload);
  const code = asString(row.code);
  if (status === 404 || code === "PGRST205" || code === "42P01") {
    return new ProductCatalogHistoryStorageError(
      "Таблица crm_product_catalog_history отсутствует. Примените миграцию supabase/product-catalog-history.sql.",
    );
  }
  const message = asString(row.message) || asString(row.hint);
  return new ProductCatalogHistoryStorageError(
    message ? `Supabase не сохранил историю каталогов: ${message}` : `Ошибка Supabase (${status}).`,
    status >= 400 && status < 500 ? status : 503,
  );
}

function tableUrl(params: Record<string, string>) {
  const config = getConfig();
  if (!config.url || !config.key) {
    throw new ProductCatalogHistoryStorageError(
      "Для истории PDF-каталогов настройте SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY.",
    );
  }
  const url = new URL(`${config.url}${TABLE_PATH}`);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  return url.toString();
}

async function historyFetch(url: string, init: RequestInit = {}) {
  const config = getConfig();
  if (!config.url || !config.key) throw new ProductCatalogHistoryStorageError("Supabase для истории PDF-каталогов не настроен.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        Accept: "application/json",
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw storageError(response.status, payload);
    return payload;
  } catch (caught) {
    if (caught instanceof ProductCatalogHistoryStorageError) throw caught;
    throw new ProductCatalogHistoryStorageError("Не удалось подключиться к Supabase для истории PDF-каталогов.");
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeEntry(value: unknown): ProductCatalogHistoryEntry {
  const row = asRecord(value);
  return {
    id: asString(row.id),
    title: asString(row.title),
    subtitle: asString(row.subtitle),
    showPrices: row.show_prices !== false,
    priceTypeName: asString(row.price_type_name),
    itemsCount: Math.max(0, Math.round(asNumber(row.items_count))),
    createdBy: asString(row.created_by),
    createdAt: asString(row.created_at),
  };
}

export async function createProductCatalogHistory(payload: JsonRecord, createdBy: string) {
  const serialized = JSON.stringify(payload);
  if (serialized.length > 1_500_000) throw new ProductCatalogHistoryStorageError("Каталог слишком большой для сохранения истории.", 413);
  const items = Array.isArray(payload.items) ? payload.items : [];
  const rows = await historyFetch(tableUrl({ select: LIST_COLUMNS }), {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      id: randomUUID(),
      title: asString(payload.title).trim().slice(0, 80) || "Каталог техники",
      subtitle: asString(payload.subtitle).trim().slice(0, 1200),
      show_prices: payload.showPrices !== false,
      price_type_name: asString(payload.priceTypeName).trim().slice(0, 160),
      items_count: items.length,
      payload: JSON.parse(serialized),
      created_by: createdBy.trim().slice(0, 255),
    }),
  }) as unknown[];
  if (!rows[0]) throw new ProductCatalogHistoryStorageError("Supabase не вернул созданную запись истории.");
  return normalizeEntry(rows[0]);
}

export async function listProductCatalogHistory(limit = 100) {
  const rows = await historyFetch(tableUrl({
    select: LIST_COLUMNS,
    order: "created_at.desc",
    limit: String(Math.max(1, Math.min(200, Math.round(limit)))),
  })) as unknown[];
  return rows.map(normalizeEntry).filter((entry) => entry.id);
}

export async function getProductCatalogHistory(id: string): Promise<ProductCatalogHistoryRecord | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await historyFetch(tableUrl({
    select: `${LIST_COLUMNS},payload`,
    id: `eq.${id}`,
    limit: "1",
  })) as unknown[];
  if (!rows[0]) return null;
  return { ...normalizeEntry(rows[0]), payload: asRecord(asRecord(rows[0]).payload) };
}
