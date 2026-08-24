function normalizePaymentName(value: unknown) {
  return typeof value === "string" ? value.trim().toLocaleLowerCase("ru") : "";
}

export function isCashPaymentName(value: unknown) {
  const name = normalizePaymentName(value);
  if (name.includes("налич")) return true;

  const words = name.split(/[\s()[\]{}.,;:/\\_-]+/u).filter(Boolean);
  return words.includes("cash");
}
