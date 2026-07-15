import { ClerkLoaded, ClerkLoading, SignIn } from "@clerk/nextjs";
import { AuthScreen } from "@/components/auth-screen";
import { clerkAppearance } from "@/lib/clerk-appearance";
import { AuthLoadingState } from "@/components/auth-loading-state";

export default function SignInPage(){
  const configured=Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY&&process.env.CLERK_SECRET_KEY);
  return <AuthScreen>{configured?<><ClerkLoading><AuthLoadingState verb="sign in"/></ClerkLoading><ClerkLoaded><SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" fallbackRedirectUrl="/" appearance={clerkAppearance}/></ClerkLoaded></>:<section className="auth-setup"><div className="eyebrow">One-time development setup</div><h2>Connect the Clerk application</h2><p>Create a free Clerk application, then add its development keys to <code>.env.local</code>. Localhost and production use Clerk; only their keys differ.</p><pre>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...{"\n"}CLERK_SECRET_KEY=sk_test_...</pre><p>Restart with <code>make restart</code>.</p></section>}</AuthScreen>;
}
