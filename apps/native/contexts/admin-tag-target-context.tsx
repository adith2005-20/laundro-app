import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";

import { authClient } from "@/lib/auth-client";

type AdminTagTarget = {
  id: string;
  name: string;
  registrationNumber: string;
} | null;

type AdminTagTargetContextValue = {
  target: AdminTagTarget;
  setTarget: (target: AdminTagTarget) => void;
  clearTarget: () => void;
};

const AdminTagTargetContext = createContext<AdminTagTargetContextValue | null>(null);

export function AdminTagTargetProvider({ children }: PropsWithChildren) {
  const { data: session } = authClient.useSession();
  const [target, setTargetState] = useState<AdminTagTarget>(null);
  const role = (session?.user as { role?: "student" | "worker" | "admin" } | undefined)?.role;

  useEffect(() => {
    if (!session?.user || role !== "admin") {
      setTargetState(null);
    }
  }, [role, session?.user]);

  const value = useMemo<AdminTagTargetContextValue>(() => ({
    target,
    setTarget(targetValue) {
      setTargetState(targetValue);
    },
    clearTarget() {
      setTargetState(null);
    },
  }), [target]);

  return (
    <AdminTagTargetContext.Provider value={value}>
      {children}
    </AdminTagTargetContext.Provider>
  );
}

export function useAdminTagTarget() {
  const value = useContext(AdminTagTargetContext);

  if (!value) {
    throw new Error("useAdminTagTarget must be used inside AdminTagTargetProvider");
  }

  return value;
}
