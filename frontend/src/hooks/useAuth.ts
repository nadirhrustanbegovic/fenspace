import { useContext } from "react";
import { AuthContext } from "../contexts/AuthContext.tsx";

/** The signed-in student (or null), plus refresh and sign-out functions. */
export function useAuth() {
  return useContext(AuthContext);
}
