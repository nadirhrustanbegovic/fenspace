// An icon from public/icons, shown with <img> (D-46). Each icon has a light-theme and a
// dark-theme file; CSS shows the one that matches the current theme. Icons are decorative,
// so they have empty alt text: the text next to them says what they mean.

type IconProps = {
  name: string;
  size?: number;
  className?: string;
};

export default function Icon({ name, size = 20, className = "" }: IconProps) {
  return (
    <>
      <img
        src={`/icons/${name}.svg`}
        alt=""
        width={size}
        height={size}
        className={`light-only ${className}`}
      />
      <img
        src={`/icons/${name}-dark.svg`}
        alt=""
        width={size}
        height={size}
        className={`dark-only ${className}`}
      />
    </>
  );
}
