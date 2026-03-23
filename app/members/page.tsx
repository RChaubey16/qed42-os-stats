import type { Metadata } from "next";
import { Users, Clock, ExternalLink } from "lucide-react";
import { fetchOrgMembers, type OrgMember } from "@/lib/org-members";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: "QED42 Team · DrupalOS Stats",
  description: "All Drupal.org members of QED42.",
};

// ─── Avatar helpers ───────────────────────────────────────────────────────────

const AVATAR_PALETTES = [
  { bg: "#dbeafe", text: "#1d4ed8" },
  { bg: "#dcfce7", text: "#15803d" },
  { bg: "#fef9c3", text: "#a16207" },
  { bg: "#fce7f3", text: "#be185d" },
  { bg: "#ede9fe", text: "#6d28d9" },
  { bg: "#ffedd5", text: "#c2410c" },
  { bg: "#e0f2fe", text: "#0369a1" },
  { bg: "#f0fdf4", text: "#166534" },
];

function avatarPalette(username: string) {
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = (hash * 31 + username.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
}

function initials(name: string): string {
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// ─── Member Card ──────────────────────────────────────────────────────────────

function MemberCard({ member }: { member: OrgMember }) {
  const palette = avatarPalette(member.username);
  const init = initials(member.displayName);

  return (
    <a
      href={member.profileUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-start gap-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm transition-all duration-150 hover:border-gray-200 hover:shadow-md hover:-translate-y-px"
    >
      <div className="shrink-0">
        {member.avatarUrl ? (
          <img
            src={member.avatarUrl}
            alt={`${member.displayName}'s avatar`}
            width={56}
            height={56}
            className="size-14 rounded-full object-cover ring-2 ring-white"
          />
        ) : (
          <div
            className="size-14 rounded-full flex items-center justify-center text-sm font-semibold ring-2 ring-white select-none"
            style={{ backgroundColor: palette.bg, color: palette.text }}
          >
            {init}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-900 truncate leading-snug">
              {member.displayName}
            </p>
            <p className="text-xs text-gray-400 truncate">@{member.username}</p>
          </div>
          <ExternalLink className="size-3.5 shrink-0 text-gray-300 mt-0.5 group-hover:text-gray-400 transition-colors" />
        </div>

        {member.jobTitle && (
          <span className="mt-2 inline-block max-w-full truncate rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            {member.jobTitle}
          </span>
        )}

        {member.tenure && (
          <p className="mt-1.5 flex items-center gap-1 text-xs text-gray-400">
            <Clock className="size-3 shrink-0" />
            {member.tenure}
          </p>
        )}
      </div>
    </a>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function MembersPage() {
  const members = await fetchOrgMembers();

  return (
    <div className="flex flex-col flex-1 min-h-screen bg-gray-50">
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">
            QED42 Team
          </h1>
          <p className="text-gray-500 text-sm sm:text-base max-w-xl">
            Drupal.org profiles of everyone at QED42.
          </p>
        </div>

        <div className="mb-6 flex items-center gap-2 text-sm">
          <Users className="size-4 text-blue-500" />
          <span className="font-semibold text-gray-900">{members.length}</span>
          <span className="text-gray-500">members on Drupal.org</span>
        </div>

        {members.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <Users className="size-10 text-gray-300" />
            <p className="text-sm text-gray-500">No members found. Try again later.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {members.map((member) => (
              <MemberCard key={member.uid} member={member} />
            ))}
          </div>
        )}
      </main>
      <Footer endpoint="/node/2149203/users" />
    </div>
  );
}
