import { CommercialDocumentsPage } from "@/src/fsd/pages/commercial-documents";
import { AppShell } from "@/src/fsd/widgets/app-shell";
import { notFound } from "next/navigation";
import { FEATURES } from "@/src/fsd/shared/config/features";

export default function CommercialDocumentsRoute() {
  if (!FEATURES.commercialDocuments) notFound();
  return (
    <AppShell>
      <CommercialDocumentsPage />
    </AppShell>
  );
}
