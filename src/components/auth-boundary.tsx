import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";

export function AuthBoundary({ children }: { children: ReactNode }) {
  const key=process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if(!key) return children;
  return <ClerkProvider publishableKey={key} signInUrl="/sign-in" signUpUrl="/sign-up" signInFallbackRedirectUrl="/" signUpFallbackRedirectUrl="/" afterSignOutUrl="/sign-in">{children}</ClerkProvider>;
}
