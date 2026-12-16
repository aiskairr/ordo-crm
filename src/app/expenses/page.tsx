import { ExpensesPage } from "@/src/fsd/pages/expenses";
import { AppShell } from "@/src/fsd/widgets/app-shell";
import { notFound } from "next/navigation";
import { FEATURES } from "@/src/fsd/shared/config/features";

export default function ExpensesRoute() {
  if (!FEATURES.expenses) notFound();
  return (
    <AppShell>
      <ExpensesPage />
    </AppShell>
  );
}
