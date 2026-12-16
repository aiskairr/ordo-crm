import { notFound } from "next/navigation";
import { AttendancePage } from "@/src/fsd/pages/attendance";
import { FEATURES } from "@/src/fsd/shared/config/features";

export default function Page() {
  if (!FEATURES.attendance) notFound();
  return <AttendancePage />;
}
