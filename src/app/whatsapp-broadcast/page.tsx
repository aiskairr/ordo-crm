import { notFound } from "next/navigation";
import { WhatsappBroadcastPage } from "@/src/fsd/pages/whatsapp-broadcast";
import { AppShell } from "@/src/fsd/widgets/app-shell";
import { FEATURES } from "@/src/fsd/shared/config/features";

export default function WhatsappBroadcastRoute() {
  if (!FEATURES.whatsappBroadcast) notFound();
  return (
    <AppShell>
      <WhatsappBroadcastPage />
    </AppShell>
  );
}
