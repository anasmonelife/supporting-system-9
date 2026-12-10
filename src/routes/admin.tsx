import { createFileRoute, redirect } from "@tanstack/react-router";

import { AdminShell } from "@/components/admin/admin-shell";
import { supabase } from "@/integrations/supabase/client";
import { currentUserAccessQueryOptions } from "@/lib/admin-queries";

export const Route = createFileRoute("/admin")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    // 1. Verify session locally first to avoid unnecessary remote auth calls
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session?.user) {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) throw redirect({ to: "/login" });
    }

    // 2. Resolve access through QueryClient cache (cached for 5 min)
    let access;
    try {
      access = await context.queryClient.ensureQueryData(currentUserAccessQueryOptions);
    } catch {
      throw redirect({ to: "/login" });
    }

    if (!access || (access.role !== "admin" && access.role !== "super_admin")) {
      throw redirect({ to: "/login" });
    }

    return { access };
  },
  head: () => ({
    meta: [
      { title: "Elife Operations | Admin" },
      { name: "description", content: "Administration workspace for Elife operations." },
      { property: "og:title", content: "Elife Operations | Admin" },
      { property: "og:description", content: "Administration workspace for Elife operations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const { access } = Route.useRouteContext();
  return <AdminShell access={access} />;
}
