const STORAGE_KEY = "retailiq_settings";

export const DEFAULT_SETTINGS = {
  autoCleanOnUpload: false,
  nullStrategy: "median",         // "median" | "mean" | "mode" | "zero" | "drop"
  defaultForecastMonths: 6,       // 3 | 6 | 12
};

export function getSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      defaultForecastMonths: Number(parsed?.defaultForecastMonths) || DEFAULT_SETTINGS.defaultForecastMonths,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial) {
  const current = getSettings();
  const next = {
    ...current,
    ...partial,
  };
  next.autoCleanOnUpload = Boolean(next.autoCleanOnUpload);
  next.defaultForecastMonths = Number(next.defaultForecastMonths) || DEFAULT_SETTINGS.defaultForecastMonths;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.error("Failed to save settings:", err);
  }

  return next;
}

export function resetSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SETTINGS));
  } catch (err) {
    console.error("Failed to reset settings:", err);
  }
  return { ...DEFAULT_SETTINGS };
}