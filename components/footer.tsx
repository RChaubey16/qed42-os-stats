export function Footer({ endpoint }: { endpoint: string }) {
  return (
    <footer className="border-t border-gray-200 bg-white py-4">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 flex items-center justify-between gap-4 flex-wrap">
        <p className="text-xs text-gray-400">
          Data sourced from <span className="text-gray-500">drupal.org</span>
        </p>
        <p className="text-xs text-gray-300">{endpoint}</p>
      </div>
    </footer>
  );
}
