import { DesktopVerifyEmail } from "@/components/desktop/DesktopVerifyEmail";
import { MobileVerifyEmail } from "@/components/mobile/MobileVerifyEmail";

export function VerifyEmailScreen() {
  return (
    <>
      <div className="hidden lg:block">
        <DesktopVerifyEmail />
      </div>
      <div className="block lg:hidden">
        <MobileVerifyEmail />
      </div>
    </>
  );
}
