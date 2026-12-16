import { ReconciliationPage } from "@/src/fsd/pages/reconciliation";
import { AppShell } from "@/src/fsd/widgets/app-shell";
import { notFound } from "next/navigation";
import { FEATURES } from "@/src/fsd/shared/config/features";

export default function ReconciliationRoute() {
  if (!FEATURES.reconciliation) notFound();
  return (
    <AppShell>
      <ReconciliationPage />
    </AppShell>
  );
}
