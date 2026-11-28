import PageHeader from "@/components/layout/PageHeader";
import JoinCodeForm from "@/components/equb/JoinCodeForm";

export const metadata = { title: "Join Equb" };

export default function JoinPage() {
  return (
    <>
      <PageHeader title="Join an Equb" subtitle="Enter the 8-character invite code from your organizer, or open their invite link." breadcrumbs={[{ label: "My Equbs", href: "/equbs" }, { label: "Join" }]} />
      <div className="max-w-md">
        <JoinCodeForm />
      </div>
    </>
  );
}
