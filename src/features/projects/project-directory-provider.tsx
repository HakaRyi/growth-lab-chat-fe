"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/src/features/auth/auth-api";
import { useAuth } from "@/src/features/auth/auth-provider";
import type { ProjectRole } from "@/src/types/database";

export interface StandaloneProjectView {
  id: string;
  projectKey: string;
  name: string;
  description: string | null;
  currentUserRole: ProjectRole;
  archived: boolean;
}

export interface ProjectDirectoryContextValue {
  projects: StandaloneProjectView[];
  loading: boolean;
  refresh: () => Promise<void>;
}

export const ProjectDirectoryContext = createContext<ProjectDirectoryContextValue | null>(null);

export function ProjectDirectoryProvider({ children }: { children: React.ReactNode }) {
  const { accessToken } = useAuth();
  const [projects, setProjects] = useState<StandaloneProjectView[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchProjects = useCallback(async (token: string | null): Promise<StandaloneProjectView[]> => {
    if (!token) return [];
    try {
      const response = await apiFetch("/api/projects", { cache: "no-store" });
      if (!response.ok) return [];
      const body = (await response.json()) as { data?: StandaloneProjectView[] };
      return Array.isArray(body.data) ? body.data : [];
    } catch {
      return [];
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    const loadedProjects = await fetchProjects(accessToken);
    setProjects(loadedProjects);
    setLoading(false);
  }, [accessToken, fetchProjects]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loadedProjects = await fetchProjects(accessToken);
      if (!cancelled) {
        setProjects(loadedProjects);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [accessToken, fetchProjects]);

  const value = useMemo<ProjectDirectoryContextValue>(
    () => ({ projects, loading, refresh }),
    [projects, loading, refresh],
  );

  return <ProjectDirectoryContext.Provider value={value}>{children}</ProjectDirectoryContext.Provider>;
}

export function useSharedProjectDirectory(): ProjectDirectoryContextValue {
  const directory = useContext(ProjectDirectoryContext);
  if (!directory) {
    throw new Error("useSharedProjectDirectory must be used inside ProjectDirectoryProvider");
  }
  return directory;
}
