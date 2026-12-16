// Временно отключенные разделы. Чтобы вернуть раздел, поставьте true.
// Выключено: меню не показывает раздел, страница отдает 404,
// фоновые запросы посещаемости не выполняются.
export const FEATURES = {
  attendance: false, // Посещаемость (открытие смены, Wi-Fi-проверка, табель)
  whatsappBroadcast: false, // WhatsApp рассылка (WAHA)
  productCatalog: false, // PDF-каталог
  payroll: false, // Зарплаты
  expenses: false, // Расходы
  commercialDocuments: false, // Счета юрлицам
  reconciliation: false, // Акт сверки (публичная ссылка для клиентов остается работать)
} as const;

export type FeatureKey = keyof typeof FEATURES;
