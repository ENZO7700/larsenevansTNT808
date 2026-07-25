import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth";
import { Shell } from "@/components/shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await readSession();
  if (!session) {
    redirect("/login");
  }
  return <Shell user={session}>{children}</Shell>;
}
