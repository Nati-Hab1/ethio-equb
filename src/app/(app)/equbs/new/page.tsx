import PageHeader from "@/components/layout/PageHeader";
import CreateEqubForm from "@/components/equb/CreateEqubForm";
import { requireUser } from "@/lib/auth/session";
import { getMyVerifiedWallet } from "@/lib/equb/queries";
import { solanaConfigured } from "@/lib/solana/config";
import { chapaConfigured } from "@/lib/payments/chapa/client";

export const metadata = { title: "Create Equb" };

export default async function NewEqubPage() {
  const user = await requireUser();
  const wallet = await getMyVerifiedWallet(user.id);
  return (
    <>
      <PageHeader
        title="Create an Equb"
        subtitle="Set the rules once. Everyone sees them before joining."
        breadcrumbs={[{ label: "My Equbs", href: "/equbs" }, { label: "Create" }]}
      />
      <div className="max-w-3xl">
        <CreateEqubForm hasVerifiedWallet={!!wallet} solanaReady={solanaConfigured()} chapaReady={chapaConfigured()} />
      </div>
    </>
  );
}
