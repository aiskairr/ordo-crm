import { PayrollPage } from "@/src/fsd/pages/payroll";
import { AppShell } from "@/src/fsd/widgets/app-shell";
import { notFound } from "next/navigation";
import { FEATURES } from "@/src/fsd/shared/config/features";

export default function PayrollRoute() {
  if (!FEATURES.payroll) notFound();
  return (
    <AppShell>
      <PayrollPage />
    </AppShell>
  );
}
