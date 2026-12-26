import { DesktopLogin } from "@/components/desktop/DesktopLogin";
import { MobileLogin } from "@/components/mobile/MobileLogin";

export function LoginScreen() {
  return (
    <>
      <div className="hidden lg:block">
        <DesktopLogin />
      </div>
      <div className="block lg:hidden">
        <MobileLogin />
      </div>
    </>
  );
}
