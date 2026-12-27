import { Link } from "react-router";
import Icon from "./Icon.tsx";
import styles from "../pages/Admin.module.css";

/** "← Admin and moderation" (or another page) at the top of each admin page. */
export default function AdminBack({ to = "/admin", label = "Admin and moderation" }) {
  return (
    <p className={styles.back}>
      <Link to={to}>
        <Icon name="arrow-left-accent" size={16} /> {label}
      </Link>
    </p>
  );
}
