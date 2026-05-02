import { createContext, useContext, ReactNode } from "react";
import { useGetMe } from "@workspace/api-client-react";
import { AuthUser } from "@workspace/api-zod";

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  refetch: () => void;
}

const AuthContext = createContext<AuthContextType>({ user: null, isLoading: true, refetch: () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data: user = null, isLoading, refetch } = useGetMe({
    query: {
      retry: false,
      staleTime: 30_000,
    },
  });

  return (
    <AuthContext.Provider value={{ user, isLoading, refetch }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
