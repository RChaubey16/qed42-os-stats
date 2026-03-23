import { ContributionViewer } from "@/components/contribution-viewer";

export default function Home() {
  return (
    <div className="flex flex-col flex-1 min-h-screen bg-gray-50">
      {/* Header */}
      <header className="border-b border-gray-200 bg-white sticky top-0 z-10">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <span className="text-sm font-semibold tracking-tight text-gray-900">
            DrupalOS Stats
          </span>
          <span className="text-xs text-gray-400 hidden sm:block">
            drupal.org contribution explorer
          </span>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">
            Contribution Records
          </h1>
          <p className="text-gray-500 text-sm sm:text-base max-w-xl">
            Discover what any Drupal.org contributor has been working on — code,
            documentation, translations, and more.
          </p>
        </div>

        <ContributionViewer />
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-200 bg-white py-4">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 flex items-center justify-between gap-4 flex-wrap">
          <p className="text-xs text-gray-400">
            Data sourced from{" "}
            <span className="text-gray-500">drupal.org</span>
          </p>
          <p className="text-xs text-gray-300">/contribution-records-by-organization-by-user</p>
        </div>
      </footer>
    </div>
  );
}
