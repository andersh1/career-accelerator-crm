import Link from "next/link";

/** The board and the table are two views of the same people, so they are tabs, not two menu items. */
export default function ApplicantViews({ here }: { here: "/pipeline" | "/leads" }) {
  return (
    <nav aria-label="Applicant views" className="inline-flex rounded-xl p-1" style={{ background: "#f1efe8" }}>
      {([["/pipeline", "Board"], ["/leads", "List"]] as const).map(([href, label]) => (
        <Link key={href} href={href} aria-current={here === href ? "page" : undefined}
          className="px-4 py-1.5 rounded-lg text-sm font-semibold"
          style={here === href ? { background: "#fff", color: "#086c64", boxShadow: "0 1px 2px rgba(20,33,31,0.12)" } : { color: "#5a6663" }}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
