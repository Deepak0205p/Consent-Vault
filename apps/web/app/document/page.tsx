import { Suspense } from "react";
import { LoadingScreen } from "@/components/LoadingScreen";
import { DocumentPageShell } from "@/components/DocumentPageShell";

export default function DocumentPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <DocumentPageShell />
    </Suspense>
  );
}
