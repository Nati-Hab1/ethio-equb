import { UserProfile } from "@clerk/nextjs";
import PageHeader from "@/components/layout/PageHeader";
import WalletVerification from "@/components/wallet/WalletVerification";
import { requireUser, refreshUserProfile } from "@/lib/auth/session";
import { getMyVerifiedWallet } from "@/lib/equb/queries";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await refreshUserProfile(await requireUser());
  const wallet = await getMyVerifiedWallet(user.id);
  return (
    <>
      <PageHeader title="Profile & settings" subtitle="Your account is managed by Clerk. A Solana wallet is optional and only needed for Solana Equbs." />
      <div className="space-y-5">
        <section id="wallet" className="card max-w-3xl scroll-mt-20">
          <div className="card-header"><h2 className="card-title">Solana wallet</h2></div>
          <div className="card-body"><WalletVerification verifiedAddress={wallet?.address ?? null} verifiedAt={wallet?.verifiedAt?.toISOString() ?? null} /></div>
        </section>
        <section aria-label="Account" className="overflow-x-auto">
          <UserProfile routing="hash" />
        </section>
      </div>
    </>
  );
}
