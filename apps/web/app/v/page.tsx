import { DesktopVerifier } from "@/components/desktop/DesktopVerifier";
import { MobileVerifier } from "@/components/mobile/MobileVerifier";

export default function VerifierPage() {
  return (
    <>
      <div className="hidden lg:block">
        <DesktopVerifier />
      </div>
      <div className="block lg:hidden">
        <MobileVerifier />
      </div>
    </>
  );
}
