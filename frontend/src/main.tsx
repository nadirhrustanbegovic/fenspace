// Entry point: index.html → main.tsx → the page for the current URL (R1 12-15, R3 8).

// global.css comes first so each component's CSS Module can override the shared classes.
import "./global.css";
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import AppLayout from "./components/AppLayout.tsx";
import type { Section } from "./components/AppHeader.tsx";
import AuthLayout from "./components/AuthLayout.tsx";
import PublicLayout from "./components/PublicLayout.tsx";
import { AuthProvider } from "./contexts/AuthContext.tsx";
import { ThemeProvider } from "./contexts/ThemeContext.tsx";
import AdminAudit from "./pages/AdminAudit.tsx";
import AdminCatalog from "./pages/AdminCatalog.tsx";
import AdminCourse from "./pages/AdminCourse.tsx";
import AdminHome from "./pages/AdminHome.tsx";
import AdminOverview from "./pages/AdminOverview.tsx";
import AdminUsers from "./pages/AdminUsers.tsx";
import AskQuestion from "./pages/AskQuestion.tsx";
import CheckEmail from "./pages/CheckEmail.tsx";
import Contributors from "./pages/Contributors.tsx";
import CourseNotes from "./pages/CourseNotes.tsx";
import Courses from "./pages/Courses.tsx";
import DevMailbox from "./pages/DevMailbox.tsx";
import Guidelines from "./pages/Guidelines.tsx";
import Home from "./pages/Home.tsx";
import Landing from "./pages/Landing.tsx";
import Login from "./pages/Login.tsx";
import ModerationQueue from "./pages/ModerationQueue.tsx";
import NotFound from "./pages/NotFound.tsx";
import Person from "./pages/Person.tsx";
import Profile from "./pages/Profile.tsx";
import QaDiscussion from "./pages/QaDiscussion.tsx";
import QaFaq from "./pages/QaFaq.tsx";
import QaOverview from "./pages/QaOverview.tsx";
import QuestionPage from "./pages/QuestionPage.tsx";
import Register from "./pages/Register.tsx";
import Search from "./pages/Search.tsx";
import UploadNotes from "./pages/UploadNotes.tsx";
import Verify from "./pages/Verify.tsx";
import WeekNotesPage from "./pages/WeekNotesPage.tsx";

/** Public page: header with log in and register, footer. */
function publicPage(page: ReactNode) {
  return <PublicLayout>{page}</PublicLayout>;
}

/** Sign-in page: narrow column. */
function authPage(page: ReactNode) {
  return <AuthLayout>{page}</AuthLayout>;
}

/** Signed-in page: app header and navigation; signed-out visitors go to the login page. */
function appPage(section: Section, page: ReactNode) {
  return <AppLayout section={section}>{page}</AppLayout>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={publicPage(<Landing />)} />
            <Route path="/guidelines" element={publicPage(<Guidelines />)} />

            <Route path="/register" element={authPage(<Register />)} />
            <Route path="/login" element={authPage(<Login />)} />
            <Route path="/check-email" element={authPage(<CheckEmail />)} />
            <Route path="/verify/:token" element={authPage(<Verify />)} />
            <Route path="/dev/mailbox" element={publicPage(<DevMailbox />)} />

            <Route path="/dashboard" element={appPage("home", <Home />)} />
            <Route path="/courses" element={appPage("courses", <Courses />)} />
            {/* Every page inside a course belongs to the Courses tab (D-38). */}
            <Route path="/courses/:courseId" element={appPage("courses", <CourseNotes />)} />
            <Route path="/courses/:courseId/notes" element={appPage("courses", <CourseNotes />)} />
            <Route
              path="/courses/:courseId/notes/:offeringId"
              element={appPage("courses", <CourseNotes />)}
            />
            <Route
              path="/courses/:courseId/notes/:offeringId/weeks/:week"
              element={appPage("courses", <WeekNotesPage />)}
            />
            <Route
              path="/courses/:courseId/notes/:offeringId/upload"
              element={appPage("courses", <UploadNotes />)}
            />
            <Route
              path="/courses/:courseId/notes/:offeringId/weeks/:week/upload"
              element={appPage("courses", <UploadNotes />)}
            />
            <Route path="/courses/:courseId/qa" element={appPage("courses", <QaOverview />)} />
            <Route
              path="/courses/:courseId/qa/:offeringId"
              element={appPage("courses", <QaOverview />)}
            />
            <Route
              path="/courses/:courseId/qa/:offeringId/faq"
              element={appPage("courses", <QaFaq />)}
            />
            <Route
              path="/courses/:courseId/qa/:offeringId/discussion"
              element={appPage("courses", <QaDiscussion />)}
            />
            <Route
              path="/courses/:courseId/qa/:offeringId/ask"
              element={appPage("courses", <AskQuestion />)}
            />
            <Route path="/questions/:questionId" element={appPage("courses", <QuestionPage />)} />
            <Route
              path="/contributors"
              element={appPage("contributors", <Contributors period="semester" />)}
            />
            <Route
              path="/contributors/all"
              element={appPage("contributors", <Contributors period="all" />)}
            />
            <Route path="/profile" element={appPage(null, <Profile />)} />
            <Route path="/people/:profileId" element={appPage(null, <Person />)} />
            <Route path="/search" element={appPage(null, <Search />)} />
            <Route path="/search/:query" element={appPage(null, <Search />)} />

            {/* Admin and moderation (D-51): the server checks the role on every request. */}
            <Route path="/admin" element={appPage(null, <AdminHome />)} />
            <Route
              path="/admin/moderation"
              element={appPage(null, <ModerationQueue tab="open" />)}
            />
            <Route
              path="/admin/moderation/hidden"
              element={appPage(null, <ModerationQueue tab="hidden" />)}
            />
            <Route
              path="/admin/moderation/closed"
              element={appPage(null, <ModerationQueue tab="closed" />)}
            />
            <Route path="/admin/users" element={appPage(null, <AdminUsers />)} />
            <Route path="/admin/users/:query" element={appPage(null, <AdminUsers />)} />
            <Route path="/admin/audit" element={appPage(null, <AdminAudit />)} />
            <Route path="/admin/audit/:page" element={appPage(null, <AdminAudit />)} />
            <Route path="/admin/catalog" element={appPage(null, <AdminCatalog />)} />
            <Route
              path="/admin/catalog/courses/:courseId"
              element={appPage(null, <AdminCourse />)}
            />
            <Route
              path="/admin/catalog/offerings/:offeringId/overview"
              element={appPage(null, <AdminOverview />)}
            />

            <Route path="*" element={publicPage(<NotFound />)} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>,
);
