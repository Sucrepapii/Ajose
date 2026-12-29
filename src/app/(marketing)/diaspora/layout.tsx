import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Àjọṣe | Automated Naira Ajo",
  description: "Àjọṣe supports Naira (₦) circles only. A valid Nigerian BVN and Nigerian bank account are required to create and verify an account.",
};

export default function DiasporaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
