import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";

type JsonRecord = Record<string, unknown>;

const TABLE_PATH = "/rest/v1/crm_reconciliation_shares";
const SELECT_COLUMNS = [
  "id",
  "token_hash",
  "counterparty_id",
  "counterparty_name",
  "date_from",
  "expires_at",
  "active",
  "created_by",
  "created_at",
  "last_accessed_at",
].join(",");

export type ReconciliationShare = {
  id: string;
  counterpartyId: string;
  counterpartyName: string;
  dateFrom: string;
  expiresAt: string;
  active: boolean;
  createdBy: string;
  createdAt: string;
  lastAccessedAt: string;
};

export type CreatedReconciliationShare = ReconciliationShare & {
  token: string;
};

export class ReconciliationSharesStorageError extends Error {
  status: number;

  constructor(message: string, status = 503) {
    super(message);
    this.name = "ReconciliationSharesStorageError";
    this.status = status;
  }
}

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === "object" ? value as JsonRecord : {};
}

function asString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function getConfig() {
  return {
    url: String(process.env.SUPABASE_URL || "").trim().replace(/\/$/, ""),
    key: String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim(),
  };
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function storageError(status: number, payload: unknown) {
  const row = asRecord(payload);
  const code = asString(row.code);
  if (status === 404 || code === "PGRST205" || code === "42P01") {
    return new ReconciliationSharesStorageError(
      "Таблица crm_reconciliation_shares отсутствует. Примените миграцию supabase/reconciliation-shares.sql.",
    );
  }
  const message = asString(row.message) || asString(row.hint);
  return new ReconciliationSharesStorageError(
    message ? `Supabase не сохранил публичную ссылку: ${message}` : `Ошибка Supabase (${status}).`,
    status >= 400 && status < 500 ? status : 503,
  );
}

async function sharesFetch(url: string, init: RequestInit = {}) {
  const config = getConfig();
  if (!config.url || !config.key) {
    throw new ReconciliationSharesStorageError(
      "Для публичных актов сверки настройте SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY.",
    );
  }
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
    if (caught instanceof ReconciliationSharesStorageError) throw caught;
    throw new ReconciliationSharesStorageError("Не удалось подключиться к Supabase для публичного акта сверки.");
  } finally {
    clearTimeout(timeout);
  }
}

function tableUrl(params: Record<string, string>) {
  const config = getConfig();
  if (!config.url || !config.key) {
    throw new ReconciliationSharesStorageError(
      "Для публичных актов сверки настройте SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY.",
    );
  }
  const url = new URL(`${config.url}${TABLE_PATH}`);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  return url.toString();
}

function normalizeShare(value: unknown): ReconciliationShare {
  const row = asRecord(value);
  return {
    id: asString(row.id),
    counterpartyId: asString(row.counterparty_id),
    counterpartyName: asString(row.counterparty_name),
    dateFrom: asString(row.date_from),
    expiresAt: asString(row.expires_at),
    active: row.active === true,
    createdBy: asString(row.created_by),
    createdAt: asString(row.created_at),
    lastAccessedAt: asString(row.last_accessed_at),
  };
}

export async function createReconciliationShare(input: {
  counterpartyId: string;
  counterpartyName: string;
  dateFrom?: string;
  expiresInDays?: number;
  createdBy: string;
}): Promise<CreatedReconciliationShare> {
  const counterpartyId = input.counterpartyId.trim();
  if (!/^[0-9a-f-]{36}$/i.test(counterpartyId)) {
    throw new ReconciliationSharesStorageError("Некорректный идентификатор контрагента.", 400);
  }
  const dateFrom = /^\d{4}-\d{2}-\d{2}$/.test(input.dateFrom || "") ? input.dateFrom as string : "2020-01-01";
  const expiresInDays = Math.max(1, Math.min(365, Math.round(input.expiresInDays || 30)));
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();
  const rows = await sharesFetch(tableUrl({ select: SELECT_COLUMNS }), {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      id: randomUUID(),
      token_hash: hashToken(token),
      counterparty_id: counterpartyId,
      counterparty_name: input.counterpartyName.trim().slice(0, 255),
      date_from: dateFrom,
      expires_at: expiresAt,
      active: true,
      created_by: input.createdBy.trim().slice(0, 255),
    }),
  }) as unknown[];
  if (!rows[0]) throw new ReconciliationSharesStorageError("Supabase не вернул созданную публичную ссылку.");
  return { ...normalizeShare(rows[0]), token };
}

export async function getReconciliationShareByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return null;
  const rows = await sharesFetch(tableUrl({
    select: SELECT_COLUMNS,
    token_hash: `eq.${hashToken(token)}`,
    active: "eq.true",
    expires_at: `gt.${new Date().toISOString()}`,
    limit: "1",
  })) as unknown[];
  const row = rows[0];
  if (!row) return null;
  const share = normalizeShare(row);
  void sharesFetch(tableUrl({ id: `eq.${share.id}` }), {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ last_accessed_at: new Date().toISOString() }),
  }).catch(() => undefined);
  return share;
}
