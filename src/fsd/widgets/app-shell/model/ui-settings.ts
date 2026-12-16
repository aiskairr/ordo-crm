export type UiTheme = "blue" | "green" | "violet" | "red";
export type UiMode = "light" | "dark";
export type UiDensity = "comfortable" | "compact";

export type UiSettings = {
  theme: UiTheme;
  mode: UiMode;
  density: UiDensity;
  confirmBeforeSubmit: boolean;
  focusProductSearch: boolean;
  stickySummary: boolean;
  autoPrintReceipt: boolean;
  accentColor: string;
  sidebarColor: string;
};

export const defaultUiSettings: UiSettings = {
  theme: "blue",
  mode: "light",
  density: "comfortable",
  confirmBeforeSubmit: true,
  focusProductSearch: true,
  stickySummary: true,
  autoPrintReceipt: false,
  accentColor: "#3038a4",
  sidebarColor: "#15182b",
};

export const themeAccents: Record<UiTheme, string> = {
  blue: "#3038a4",
  green: "#0f9f6e",
  violet: "#7c3aed",
  red: "#e11d48",
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function normalizeHexColor(value: unknown) {
  if (typeof value !== "string") return "";
  const normalized = value.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(normalized) ? normalized : "";
}

export function normalizeUiSettings(value: unknown): UiSettings {
  const input = asRecord(value);
  // Тема, плотность, акцент и цвет сайдбара зафиксированы по умолчанию, в настройках их больше нет
  const mode: UiMode = input.mode === "dark" ? "dark" : "light";

  return {
    ...defaultUiSettings,
    mode,
    autoPrintReceipt: typeof input.autoPrintReceipt === "boolean" ? input.autoPrintReceipt : defaultUiSettings.autoPrintReceipt,
    confirmBeforeSubmit:
      typeof input.confirmBeforeSubmit === "boolean"
        ? input.confirmBeforeSubmit
        : defaultUiSettings.confirmBeforeSubmit,
    focusProductSearch:
      typeof input.focusProductSearch === "boolean" ? input.focusProductSearch : defaultUiSettings.focusProductSearch,
    stickySummary: typeof input.stickySummary === "boolean" ? input.stickySummary : defaultUiSettings.stickySummary,
  };
}

export function readLocalUiSettings() {
  if (typeof window === "undefined") return defaultUiSettings;

  try {
    const raw = window.localStorage.getItem("mysrsUiSettings");
    return raw ? normalizeUiSettings(JSON.parse(raw)) : defaultUiSettings;
  } catch {
    return defaultUiSettings;
  }
}

export function writeLocalUiSettings(settings: UiSettings) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("mysrsUiSettings", JSON.stringify(normalizeUiSettings(settings)));
}
