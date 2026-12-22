import KanbanBoard from "@/components/crm/KanbanBoard";
import ApplicantViews from "@/components/crm/ApplicantViews";
import RevenueSummary from "@/components/crm/RevenueSummary";

export const metadata = { title: "Applicants — Vantage Career Accelerator CRM" };

export default function PipelinePage() {
  return (
    <div className="flex flex-col h-full">
      <div className="px-6 pt-6 pb-0 animate-fade-up">
        <p className="text-[10px] font-bold uppercase tracking-widest mb-1 font-display" style={{ color: "#949598" }}>Vantage Career Accelerator</p>
        <h1 className="text-xl font-display font-semibold" style={{ color: "#14211f" }}>Applicants</h1>
        <p className="text-sm mt-0.5" style={{ color: "#949598" }}>People deciding whether to join. Drag a card when something changes.</p>
        <div className="mt-3"><ApplicantViews here="/pipeline" /></div>
        <RevenueSummary />
      </div>
      <div className="flex-1 min-h-0 mt-4">
        <KanbanBoard />
      </div>
    </div>
  );
}
