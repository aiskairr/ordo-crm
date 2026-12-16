// Телефон Кыргызстана: всегда начинается с +996, дальше цифры вводятся и форматируются сами.
export const KG_PHONE_PREFIX = "+996 ";

// Оставляет +996 и до 9 цифр номера, пробелы расставляет автоматически: +996 555 123 456
export function formatKgPhone(raw: string) {
  let digits = raw.replace(/\D/g, "");
  // Код страны уже в префиксе: убираем его из цифр, если пользователь его не удалял
  if (raw.trimStart().startsWith("+996") || (digits.startsWith("996") && digits.length > 9)) {
    digits = digits.replace(/^996/, "");
  }
  digits = digits.slice(0, 9);
  const groups = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 9)].filter(Boolean);
  return groups.length ? `+996 ${groups.join(" ")}` : KG_PHONE_PREFIX;
}

// Полный номер: 9 цифр после +996
export function isCompleteKgPhone(value: string) {
  return value.replace(/\D/g, "").replace(/^996/, "").length === 9;
}
