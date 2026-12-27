export function AppBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{ backgroundColor: "var(--cv-bg)" }}
    >
      <div
        className="absolute -left-48 -top-48 h-[720px] w-[720px] rounded-full opacity-55"
        style={{
          background:
            "radial-gradient(circle, var(--cv-bg-tint-1) 0%, transparent 70%)",
          filter: "blur(120px)",
        }}
      />
      <div
        className="absolute -bottom-56 -right-48 h-[820px] w-[820px] rounded-full opacity-50"
        style={{
          background:
            "radial-gradient(circle, var(--cv-bg-tint-2) 0%, transparent 70%)",
          filter: "blur(140px)",
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--cv-text-primary) 1px, transparent 1px), linear-gradient(to bottom, var(--cv-text-primary) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />
    </div>
  );
}
