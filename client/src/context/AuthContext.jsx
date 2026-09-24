import { createContext, useCallback, useContext, useEffect, useState } from "react";
import * as authApi from "../api/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authApi
      .getMe()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await authApi.login(email, password);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (name, email, password, urn) => {
    const data = await authApi.register(name, email, password, urn);
    setUser(data.user);
    return data.user;
  }, []);

  const googleSignIn = useCallback(async (credential) => {
    const data = await authApi.googleSignIn(credential);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
  }, []);

  const updateEmail = useCallback(async (email) => {
    const data = await authApi.updateEmail(email);
    setUser(data.user);
    return data.user;
  }, []);

  const updateUrn = useCallback(async (urn) => {
    const data = await authApi.updateUrn(urn);
    setUser(data.user);
    return data.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, googleSignIn, logout, updateEmail, updateUrn }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
