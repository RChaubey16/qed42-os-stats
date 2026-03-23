import type { Metadata } from "next";
import { OrgStatsViewer } from "@/components/org-stats-viewer";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: "QED42 Org Stats · DrupalOS Stats",
  description:
    "Organisation-level contribution stats for QED42 on Drupal.org — total credits and project breakdown by period.",
};

export default function HomePage() {
  return (
    <div className="flex flex-col flex-1 min-h-screen bg-gray-50">
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">
            QED42 Stats
          </h1>
          <p className="text-gray-500 text-sm sm:text-base max-w-xl">
            Total credits and project-level breakdown for QED42 on Drupal.org.
          </p>
        </div>
        <OrgStatsViewer />
      </main>
      <Footer endpoint="/contribution-records-by-organization" />
    </div>
  );
}
