import { FEATURES, type FeatureKey } from "./features";

export type NavItem = {
  title: string;
  href: string;
  permission?: string;
  isReact?: boolean;
  group: "sales" | "finance" | "docs" | "tools" | "admin";
  feature?: FeatureKey;
};

const ALL_NAV_ITEMS: NavItem[] = [
  { title: "Касса", href: "/sales", permission: "sales", isReact: true, group: "sales" },
  { title: "Смена", href: "/shift", permission: "sales", isReact: true, group: "sales" },
  { title: "Продать в долг", href: "/debt-sale", permission: "debtSale", isReact: true, group: "sales" },
  { title: "Доставки", href: "/deliveries", permission: "deliveries", isReact: true, group: "sales" },
  { title: "Посещаемость", href: "/attendance", permission: "attendance", isReact: true, group: "admin", feature: "attendance" },
  { title: "Оплата при доставке", href: "/delivery-cash", permission: "reports", isReact: true, group: "finance" },
  { title: "Отчетность", href: "/reports", permission: "reports", isReact: true, group: "finance" },
  { title: "Банковские комиссии", href: "/bank-commissions", permission: "bankCommissions", isReact: true, group: "finance" },
  { title: "Расходы", href: "/expenses", permission: "expenses", isReact: true, group: "finance", feature: "expenses" },
  { title: "Зарплаты", href: "/payroll", permission: "payroll", isReact: true, group: "finance", feature: "payroll" },
  { title: "Счета юрлицам", href: "/commercial-documents", permission: "commercialDocuments", isReact: true, group: "docs", feature: "commercialDocuments" },
  { title: "Акт сверки", href: "/reconciliation", permission: "reconciliation", isReact: true, group: "docs", feature: "reconciliation" },
  { title: "WhatsApp рассылка", href: "/whatsapp-broadcast", permission: "whatsappBroadcast", isReact: true, group: "tools", feature: "whatsappBroadcast" },
  { title: "PDF-каталог", href: "/product-catalog", isReact: true, group: "tools", feature: "productCatalog" },
  { title: "Расчет цен", href: "/price-formula", permission: "priceFormula", isReact: true, group: "tools" },
  { title: "Калькулятор таможни", href: "/customs-calculator", permission: "customsCalculator", isReact: true, group: "tools" },
  { title: "Сотрудники и доступ", href: "/users-access", permission: "users", isReact: true, group: "admin" },
];

export const NAV_ITEMS: NavItem[] = ALL_NAV_ITEMS.filter((item) => !item.feature || FEATURES[item.feature]);
