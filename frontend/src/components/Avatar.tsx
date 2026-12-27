import { avatarFile } from "../avatars.ts";
import styles from "./Avatar.module.css";

/**
 * A student's animal avatar, in a light and a dark version like the icons (D-46). It is
 * decorative (empty alt text) where the name is next to it; pass `label` where it stands alone.
 */
export default function Avatar({
  profileId,
  size = 24,
  label = "",
  className = "",
}: {
  profileId: string | null;
  size?: number;
  label?: string;
  className?: string;
}) {
  const file = avatarFile(profileId);
  return (
    <>
      <img
        src={`/avatars/${file}.svg`}
        alt={label}
        width={size}
        height={size}
        className={`light-only ${styles.avatar} ${className}`}
      />
      <img
        src={`/avatars/${file}-dark.svg`}
        alt={label}
        width={size}
        height={size}
        className={`dark-only ${styles.avatar} ${className}`}
      />
    </>
  );
}
