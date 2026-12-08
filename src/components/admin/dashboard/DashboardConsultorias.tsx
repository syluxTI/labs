import ReportDelivery from "./ReportDelivery";
import KrProgress from "./KrProgress";
import Bottlenecks from "./Bottlenecks";

export default function DashboardConsultorias() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <ReportDelivery />
        <KrProgress />
      </div>

      <Bottlenecks />
    </div>
  );
}
