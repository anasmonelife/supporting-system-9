import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/staff/login", replace: true });
  },
  head: () => ({
    meta: [
      { title: "Employment Portal | Staff Login" },
      { name: "description", content: "Sign in to access your staff portal and jobs." },
      { property: "og:title", content: "Employment Portal | Staff Login" },
      { property: "og:description", content: "Sign in to access your staff portal and jobs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => null,
});
