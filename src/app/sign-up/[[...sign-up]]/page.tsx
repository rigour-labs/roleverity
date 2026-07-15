import { ClerkLoaded, ClerkLoading, SignUp } from "@clerk/nextjs";
import { AuthScreen } from "@/components/auth-screen";
import { clerkAppearance } from "@/lib/clerk-appearance";
import { AuthLoadingState } from "@/components/auth-loading-state";

export default function SignUpPage(){
  const configured=Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY&&process.env.CLERK_SECRET_KEY);
  return <AuthScreen>{configured?<><ClerkLoading><AuthLoadingState verb="sign up"/></ClerkLoading><ClerkLoaded><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/" appearance={clerkAppearance}/></ClerkLoaded></>:<section className="auth-setup"><div className="eyebrow">Clerk configuration required</div><h2>Connect authentication first</h2><p>Add the Clerk development keys to <code>.env.local</code>, restart the stack, then return here.</p></section>}</AuthScreen>;
}
