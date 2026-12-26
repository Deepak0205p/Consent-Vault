import { DesktopForgotPassword } from "@/components/desktop/DesktopForgotPassword";
import { MobileForgotPassword } from "@/components/mobile/MobileForgotPassword";

export function ForgotPasswordScreen() {
  return (
    <>
      <div className="hidden lg:block">
        <DesktopForgotPassword />
      </div>
      <div className="block lg:hidden">
        <MobileForgotPassword />
      </div>
    </>
  );
}
