"use client";

import { useEffect, useState } from "react";
import { DesktopCameraScanner } from "@/components/desktop/DesktopCameraScanner";
import { MobileCameraScanner } from "@/components/mobile/MobileCameraScanner";

interface CameraScannerModalProps {
  open: boolean;
  ownerId: string;
  onClose: () => void;
  onSaved: () => void;
}

export function CameraScannerModal({
  open,
  ownerId,
  onClose,
  onSaved,
}: CameraScannerModalProps) {
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  if (!open || isDesktop === null) return null;

  return isDesktop ? (
    <DesktopCameraScanner
      open={open}
      ownerId={ownerId}
      onClose={onClose}
      onSaved={onSaved}
    />
  ) : (
    <MobileCameraScanner
      open={open}
      ownerId={ownerId}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
