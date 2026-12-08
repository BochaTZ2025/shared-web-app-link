import logo from "@/assets/winpari-logo.png";

export function Logo({ size = 36, light = true }: { size?: number; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <img
        src={logo}
        alt="WinPari logo"
        width={size}
        height={size}
        style={{ width: size, height: size }}
      />
      <span
        className={`font-display text-2xl font-extrabold italic leading-none ${light ? "text-nav-foreground" : "text-foreground"}`}
      >
        WinPari
      </span>
    </span>
  );
}
