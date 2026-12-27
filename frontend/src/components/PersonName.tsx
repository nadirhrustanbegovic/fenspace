import { Link } from "react-router";
import { profilePath } from "../paths.ts";
import Avatar from "./Avatar.tsx";
import styles from "./PersonName.module.css";

/**
 * A student's animal and name, linking to their profile (D-40). Former students have no
 * profile, so their name is plain text.
 */
export default function PersonName({
  name,
  profileId,
  avatarSize = 20,
}: {
  name: string;
  profileId: string | null;
  avatarSize?: number;
}) {
  return (
    <span className={styles.person}>
      <Avatar profileId={profileId} size={avatarSize} className={styles.avatar} />
      {profileId === null ? (
        name
      ) : (
        <Link to={profilePath(profileId)} className={styles.link}>
          {name}
        </Link>
      )}
    </span>
  );
}
