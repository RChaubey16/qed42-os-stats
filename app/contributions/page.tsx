import type { Metadata } from "next";
import { ContributionViewer } from "@/components/contribution-viewer";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: "Contributions · DrupalOS Stats",
  description:
    "Explore contribution records for any Drupal.org user — code, issues, documentation and more.",
};

export default function ContributionsPage() {
  return (
    <div className="flex flex-col flex-1 min-h-screen bg-gray-50">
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
      <Footer endpoint="/contribution-records-by-organization-by-user" />
    </div>
  );
}
