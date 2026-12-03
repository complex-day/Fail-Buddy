"use client";

import { useEffect, useMemo, useState } from "react";
import { FilterX, Plus } from "lucide-react";
import type { Subject } from "@/lib/supabase";
import SubjectCard from "@/components/SubjectCard";
import SendLetterToggle from "@/components/SendLetterToggle";
import UploadMaterialModal from "@/components/UploadMaterialModal";

interface HomeSubjectExplorerProps {
  subjects: Subject[];
  todayISO: string;
}

const SEMESTER_STORAGE_KEY = "fail_buddy_selected_sem";

export default function HomeSubjectExplorer({
  subjects,
  todayISO,
}: HomeSubjectExplorerProps) {
  const semesters = useMemo(
    () =>
      Array.from(new Set(subjects.map((subject) => subject.semester))).sort(
        (a, b) => a - b
      ),
    [subjects]
  );

  const defaultSemester = useMemo(() => {
    if (semesters.includes(3)) return 3;
    return semesters[0] ?? null;
  }, [semesters]);

  const [selectedSemester, setSelectedSemester] = useState<number | null>(
    defaultSemester
  );
  const [selectedBranch, setSelectedBranch] = useState<string>("All");
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SEMESTER_STORAGE_KEY);
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isInteger(parsed) && semesters.includes(parsed)) {
          setSelectedSemester(parsed);
        }
      }
    } catch {
      // Ignore storage read errors in restricted in-app browsers
    }
  }, [semesters]);

  const activeSemester =
    selectedSemester !== null && semesters.includes(selectedSemester)
      ? selectedSemester
      : defaultSemester;

  const subjectsInSemester = useMemo(() => {
    if (activeSemester === null) return subjects;
    return subjects.filter((subject) => subject.semester === activeSemester);
  }, [subjects, activeSemester]);

  const uniqueBranchesInSem = useMemo(
    () =>
      Array.from(
        new Set(
          subjectsInSemester
            .map((subject) => subject.branch.trim())
            .filter(Boolean)
        )
      ),
    [subjectsInSemester]
  );

  const showBranchFilter = uniqueBranchesInSem.length > 1;
  const branchOptions = useMemo(
    () => (showBranchFilter ? ["All", ...uniqueBranchesInSem] : []),
    [showBranchFilter, uniqueBranchesInSem]
  );

  const activeBranch =
    showBranchFilter && branchOptions.includes(selectedBranch)
      ? selectedBranch
      : "All";

  const filteredSubjects = subjectsInSemester.filter((subject) => {
    return activeBranch === "All" || subject.branch === activeBranch;
  });

  function handleSelectSemester(semester: number) {
    setSelectedSemester(semester);
    setSelectedBranch("All");
    try {
      window.localStorage.setItem(SEMESTER_STORAGE_KEY, String(semester));
    } catch {
      // Ignore storage write errors in restricted in-app browsers
    }
  }

  function handleResetFilters() {
    setSelectedBranch("All");
    setSelectedSemester(defaultSemester);
    if (defaultSemester !== null) {
      try {
        window.localStorage.setItem(
          SEMESTER_STORAGE_KEY,
          String(defaultSemester)
        );
      } catch {
        // Ignore storage write errors in restricted in-app browsers
      }
    }
  }

  return (
    <section aria-label="GTU Subjects" className="mt-5">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {semesters.length > 0 && (
            <div
              className="inline-flex flex-wrap rounded-xl bg-slate-200/70 p-1"
              role="group"
              aria-label="Filter by semester"
            >
              {semesters.map((semester) => {
                const isActive = activeSemester === semester;
                return (
                  <button
                    key={semester}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleSelectSemester(semester)}
                    className={`min-h-[44px] rounded-lg px-3.5 py-2 font-mono text-xs transition cursor-pointer ${
                      isActive
                        ? "bg-white text-slate-900 shadow-xs font-semibold"
                        : "font-medium text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Sem {semester}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsUploadModalOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-200/90 bg-emerald-50/90 px-3 py-2 text-xs font-semibold text-emerald-800 shadow-2xs hover:bg-emerald-100/80 active:scale-[0.98] transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            Upload PYQ / Notes
          </button>
        </div>

        <SendLetterToggle />
      </div>

      {showBranchFilter && (
        <div className="mt-2.5">
          <div
            className="inline-flex flex-wrap rounded-xl bg-slate-200/70 p-1"
            role="group"
            aria-label="Filter by branch"
          >
            {branchOptions.map((branch) => {
              const isActive = activeBranch === branch;
              return (
                <button
                  key={branch}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setSelectedBranch(branch)}
                  className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs transition cursor-pointer ${
                    isActive
                      ? "bg-white text-slate-900 shadow-xs font-semibold"
                      : "font-medium text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {branch}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-3.5 space-y-3">
        {filteredSubjects.length > 0 ? (
          filteredSubjects.map((subject) => (
            <SubjectCard
              key={subject.code}
              subject={subject}
              todayISO={todayISO}
            />
          ))
        ) : (
          <div className="card-elevated rounded-2xl p-6 text-center">
            <FilterX
              className="mx-auto h-6 w-6 text-slate-400"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              No subjects match this filter
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Reset filters to see all available GTU subjects.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 active:scale-[0.98] transition cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>

      <UploadMaterialModal
        isOpen={isUploadModalOpen}
        subjects={subjects}
        onClose={() => setIsUploadModalOpen(false)}
      />
    </section>
  );
}
