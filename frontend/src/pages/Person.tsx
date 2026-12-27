import { Link, useParams } from "react-router";
import LoadProblem from "../components/LoadProblem.tsx";
import { ProfileLists, ProfileSummary } from "../components/ProfileContent.tsx";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import type { ProfileView } from "../types.ts";

/** A student's public profile (/people/:profileId, D-40). Never shows the email. */
export default function Person() {
  const params = useParams();
  const { state, reload } = useApiData<ProfileView>(
    `/api/people/${encodeURIComponent(params.profileId ?? "")}`,
  );
  usePageTitle(state.status === "success" ? state.data.displayName : "Student profile");

  if (state.status === "loading") {
    return <p className="loading">Loading…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }
  const profile = state.data;
  return (
    <>
      <ProfileSummary profile={profile} heading={true}>
        {profile.isViewer ? (
          <p className="muted">
            This is how other students see your profile.{" "}
            <Link to="/profile">Edit your profile</Link>
          </p>
        ) : null}
      </ProfileSummary>
      <ProfileLists profile={profile} />
    </>
  );
}
