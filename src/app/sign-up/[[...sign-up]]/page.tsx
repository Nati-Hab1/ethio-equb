import { SignUp } from "@clerk/nextjs";
import AuthShell from "@/components/auth/AuthShell";

export const metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <AuthShell title="Create your Equb account" subtitle="No crypto wallet needed to get started.">
      <SignUp path="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/dashboard" />
    </AuthShell>
  );
}
