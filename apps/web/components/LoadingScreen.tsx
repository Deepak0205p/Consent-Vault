import { DesktopLoading } from "@/components/desktop/DesktopLoading";
import { MobileLoading } from "@/components/mobile/MobileLoading";

export function LoadingScreen() {
  return (
    <>
      <div className="hidden lg:block">
        <DesktopLoading />
      </div>
      <div className="block lg:hidden">
        <MobileLoading />
      </div>
    </>
  );
}
