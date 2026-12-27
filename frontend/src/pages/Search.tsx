import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import LoadProblem from "../components/LoadProblem.tsx";
import { pluralize } from "../format.ts";
import { useApiData } from "../hooks/useApiData.ts";
import { usePageTitle } from "../hooks/usePageTitle.ts";
import { searchPath, targetPath } from "../paths.ts";
import type { SearchResult, SearchView } from "../types.ts";
import Icon from "../components/Icon.tsx";
import styles from "./Search.module.css";

const MIN_LENGTH = 2;
const MAX_LENGTH = 100;

function ResultGroup({
  id,
  title,
  results,
}: {
  id: string;
  title: string;
  results: SearchResult[];
}) {
  if (results.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={id} className={styles.group}>
      <h2 id={id}>
        {title} <span className={styles.groupCount}>{results.length}</span>
      </h2>
      <ul className={`card ${styles.results}`}>
        {results.map((result) => (
          <li key={result.id} className={styles.result}>
            <Link to={targetPath(result.target)} className={styles.title}>
              {result.title}
            </Link>
            {result.excerpt ? <p className={styles.excerpt}>{result.excerpt}</p> : null}
            <p className={styles.context}>{result.context}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Search (/search and /search/:query, D-40): courses, notes, questions and answers. The query is
 * part of the path, so results can be shared and the back button returns to them.
 */
export default function Search() {
  const params = useParams();
  const navigate = useNavigate();
  const query = (params.query ?? "").trim();
  const [typed, setTyped] = useState(query);
  const [problem, setProblem] = useState<string | null>(null);
  usePageTitle(query === "" ? "Search" : `Search: ${query}`);

  // A new query from the header link or the back button replaces what was typed.
  useEffect(() => {
    setTyped(query);
    if (query === "") {
      document.getElementById("search-query")?.focus();
    }
  }, [query]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const words = typed.trim();
    if (words.length < MIN_LENGTH) {
      setProblem(`Type at least ${MIN_LENGTH} characters.`);
      document.getElementById("search-query")?.focus();
      return;
    }
    setProblem(null);
    navigate(searchPath(words));
  }

  return (
    <>
      <h1 className="page-title">Search</h1>
      <p className="page-description">Find courses, shared notes, questions and answers.</p>

      <form role="search" onSubmit={submit} noValidate className={`card ${styles.form}`}>
        <label htmlFor="search-query" className="form-label">
          Search FENSpace
        </label>
        <div className={styles.row}>
          <input
            id="search-query"
            type="search"
            className={`input ${styles.input}`}
            value={typed}
            maxLength={MAX_LENGTH}
            placeholder="e.g. recursion, midterm, CSX101"
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? "search-query-error" : "search-query-hint"}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button type="submit" className={`button ${styles.button}`}>
            <Icon name="search-on-primary" size={18} /> Search
          </button>
        </div>
        {problem ? (
          <p id="search-query-error" className="form-error">
            {problem}
          </p>
        ) : (
          <p id="search-query-hint" className="form-hint">
            Every word you type has to appear in a result. Accents don't matter.
          </p>
        )}
      </form>

      {query.length >= MIN_LENGTH ? <Results query={query} /> : null}
    </>
  );
}

function Results({ query }: { query: string }) {
  const { state, reload } = useApiData<SearchView>(
    `/api/search?q=${encodeURIComponent(query)}`,
    true,
  );
  if (state.status === "loading") {
    return <p className="loading">Searching…</p>;
  }
  if (state.status === "error") {
    return <LoadProblem error={state.error} httpStatus={state.httpStatus} onRetry={reload} />;
  }
  const view = state.data;
  const total =
    view.courses.length + view.notes.length + view.questions.length + view.answers.length;
  return (
    <>
      <p role="status" className={styles.count}>
        {pluralize(total, "result")} for “{view.query}”
      </p>
      {total === 0 ? (
        <div className="empty-state">
          <h2>Nothing found for “{view.query}”</h2>
          <p>Try fewer or different words. Every word you type has to appear in a result.</p>
          <Link to="/courses" className="button button-outline">
            Browse courses
          </Link>
        </div>
      ) : (
        <>
          <ResultGroup id="results-courses" title="Courses" results={view.courses} />
          <ResultGroup id="results-notes" title="Notes" results={view.notes} />
          <ResultGroup id="results-questions" title="Questions" results={view.questions} />
          <ResultGroup id="results-answers" title="Answers" results={view.answers} />
        </>
      )}
    </>
  );
}
