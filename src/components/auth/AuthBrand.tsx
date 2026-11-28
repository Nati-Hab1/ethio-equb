import Link from "next/link";
import { EqubLogo } from "@/components/brand/EqubLogo";

export default function AuthBrand({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="inline-flex no-underline" aria-label="Equb home">
      <EqubLogo light={light} size={32} />
    </Link>
  );
}
