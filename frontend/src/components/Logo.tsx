// The FENSpace logo in its light-theme (dark ink) and dark-theme (light ink) versions.
// The logo sits inside a link, so its alt text says where the link goes.

type LogoProps = {
  alt?: string;
  height?: number;
};

export default function Logo({ alt = "FENSpace home", height = 40 }: LogoProps) {
  return (
    <>
      <img src="/brand/fenspace-logo.png" alt={alt} height={height} className="light-only" />
      <img src="/brand/fenspace-logo-dark.png" alt={alt} height={height} className="dark-only" />
    </>
  );
}
