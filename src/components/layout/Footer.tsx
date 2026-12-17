import { BRAND } from "@/lib/constants";

export function Footer() {
  return (
    <footer className="border-t border-[#1f5135]/15 bg-[#1f5135] text-[#fff6e9]">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div>
          <p className="font-serif text-lg font-bold tracking-tight">
            {BRAND.name}
          </p>
          <p className="text-xs text-[#fff6e9]/80">
            {BRAND.location} · {BRAND.hours}
          </p>
        </div>
        <div className="rounded-lg border border-[#fff6e9]/20 bg-[#153924] px-4 py-2.5 text-xs text-[#fff6e9]/90">
          <span className="font-semibold text-[#e8732a]">Demo project:</span>{" "}
          {BRAND.demoNotice}
        </div>
      </div>
    </footer>
  );
}
