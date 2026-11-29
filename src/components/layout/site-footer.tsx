import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t bg-card">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <p className="max-w-prose">
          FENSpace is an independent student project. It is not an official service of the
          International University of Sarajevo, and student contributions are not official course
          information.
        </p>
        <nav aria-label="Footer">
          <ul className="flex gap-4">
            <li>
              <Link
                href="/guidelines"
                className="underline-offset-4 hover:text-foreground hover:underline"
              >
                Community guidelines
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
