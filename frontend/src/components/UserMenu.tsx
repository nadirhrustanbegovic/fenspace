import { useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router";
import { useAuth } from "../hooks/useAuth.ts";
import type { Viewer } from "../types.ts";
import Avatar from "./Avatar.tsx";
import styles from "./UserMenu.module.css";

/** Account button in the header: opens a small menu with the profile link and "Log out". */
export default function UserMenu({ viewer }: { viewer: Viewer }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  async function handleSignOut() {
    setSignOutFailed(false);
    if (await signOut()) {
      setOpen(false);
      navigate("/login");
    } else {
      setSignOutFailed(true);
    }
  }

  // Escape closes the menu, as people expect from menus.
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className={styles.menu} onKeyDown={handleKeyDown}>
      <button
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={`Account menu for ${viewer.displayName}`}
        onClick={() => setOpen((previous) => !previous)}
      >
        <span className={styles.avatar}>
          <Avatar profileId={viewer.publicId} size={32} />
        </span>
      </button>
      {open ? (
        <div id="account-menu" className={styles.panel}>
          <p className={styles.who}>
            <strong>{viewer.displayName}</strong>
            <span>{viewer.email}</span>
            <span>{viewer.roleLabel}</span>
          </p>
          <ul className={styles.items}>
            <li>
              <Link to="/profile" className={styles.item} onClick={() => setOpen(false)}>
                Profile
              </Link>
            </li>
            {viewer.canModerate ? (
              <li>
                {/* Only a shortcut: every admin page and route checks the role on the server. */}
                <Link to="/admin" className={styles.item} onClick={() => setOpen(false)}>
                  {viewer.isAdmin ? "Admin and moderation" : "Moderation"}
                </Link>
              </li>
            ) : null}
            <li>
              <button type="button" className={styles.item} onClick={handleSignOut}>
                Log out
              </button>
            </li>
          </ul>
          {signOutFailed ? (
            <p className={styles.error} role="alert">
              Couldn't log out. Check your connection and try again.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
