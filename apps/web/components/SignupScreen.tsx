import { DesktopSignup } from "@/components/desktop/DesktopSignup";
import { MobileSignup } from "@/components/mobile/MobileSignup";

export function SignupScreen() {
  return (
    <>
      <div className="hidden lg:block">
        <DesktopSignup />
      </div>
      <div className="block lg:hidden">
        <MobileSignup />
      </div>
    </>
  );
}
