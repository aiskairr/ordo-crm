import { apiClient } from "@/src/fsd/shared/api";
import type { CodAccess, CodAnalytics, CodMethod, CodRecord, CodSettings } from "../model/types";

export type CodList = { records: CodRecord[]; settings: CodSettings; access: CodAccess };

export function getCodList() {
  return apiClient<CodList>("/api/cod");
}

export function getCodAnalytics(range: { dateFrom?: string; dateTo?: string }) {
  const params = new URLSearchParams();
  if (range.dateFrom) params.set("dateFrom", range.dateFrom);
  if (range.dateTo) params.set("dateTo", range.dateTo);
  return apiClient<CodAnalytics>(`/api/cod/analytics?${params.toString()}`);
}

export async function saveCodSettings(settings: Partial<CodSettings>) {
  const payload = await apiClient<{ settings: CodSettings }>("/api/cod/settings", { method: "PUT", body: settings });
  return payload.settings;
}

export function receiveCod(input: { id: string; amount: number; method: CodMethod; note: string }) {
  return apiClient<{ record: CodRecord }>(`/api/cod/${encodeURIComponent(input.id)}/receive`, {
    method: "POST",
    body: { amount: input.amount, method: input.method, note: input.note },
  });
}

export function settleCod(input: { id: string; amount?: number; note: string }) {
  return apiClient<{ record: CodRecord }>(`/api/cod/${encodeURIComponent(input.id)}/settle`, {
    method: "POST",
    body: { amount: input.amount, note: input.note },
  });
}

export function cancelCod(id: string) {
  return apiClient<{ record: CodRecord }>(`/api/cod/${encodeURIComponent(id)}/cancel`, { method: "POST", body: {} });
}

export function assignCodCourier(input: { id: string; courierName?: string; self?: boolean }) {
  return apiClient<{ record: CodRecord }>(`/api/cod/${encodeURIComponent(input.id)}`, {
    method: "PATCH",
    body: { courierName: input.courierName ?? "", self: input.self === true },
  });
}

export async function getCourierNames() {
  const payload = await apiClient<{ employees?: Array<{ name?: string }> }>("/api/employees");
  return (payload.employees ?? []).map((employee) => String(employee.name ?? "")).filter(Boolean);
}
