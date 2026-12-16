import { notFound } from "next/navigation";
import { ProductCatalogPage } from "@/src/fsd/pages/product-catalog";
import { AppShell } from "@/src/fsd/widgets/app-shell";
import { FEATURES } from "@/src/fsd/shared/config/features";

export default function ProductCatalogRoute() {
  if (!FEATURES.productCatalog) notFound();
  return (
    <AppShell>
      <ProductCatalogPage />
    </AppShell>
  );
}
