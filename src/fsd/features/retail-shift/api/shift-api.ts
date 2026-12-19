import { apiClient } from "@/src/fsd/shared/api";

export type RetailShift = {
  id: string;
  name: string;
  href: string;
  moment: string;
  closeDate: string;
  closed: boolean;
  proceedsCash: number;
  proceedsNoCash: number;
  receivedCash: number;
  receivedNoCash: number;
};

export type ShiftCloseResult = {
  shift: RetailShift;
  discrepancy: { cash: number; noCash: number; note: string };
};

export async function getRetailShifts(retailStoreHref: string) {
  const params = new URLSearchParams({ retailStoreHref });
  const result = await apiClient<{ retailShifts: RetailShift[] }>(`/api/retail-shifts?${params}`);
  return result.retailShifts ?? [];
}

export function openRetailShift(retailStoreHref: string) {
  return apiClient<{ shift: RetailShift }>("/api/retail-shifts/open", { method: "POST", body: { retailStoreHref } });
}

export function closeRetailShift(input: { shiftHref: string; receivedCash: number; receivedNoCash: number; note: string }) {
  return apiClient<ShiftCloseResult>("/api/retail-shifts/close", { method: "POST", body: input });
}
