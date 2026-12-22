import { requireUser } from "@/lib/auth";
import { AppShell } from "@/components/layout/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireUser();
  return (
    <AppShell
      user={{
        name: session.user.name,
        email: session.user.email,
        title: session.user.title,
        role: session.user.role,
        organizationName: session.user.organization.name,
      }}
    >
      {children}
    </AppShell>
  );
}
