import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { UserAccount } from '../types';
import { resolveAuthenticatedAccount } from '../services/firestoreSync';

interface FirebaseContextValue {
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  cloudAccount: UserAccount | null;
  isLoggingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<UserAccount | null>;
  signOutFirebase: () => Promise<void>;
  refreshCloudProfile: () => Promise<UserAccount | null>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(undefined);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudAccount, setCloudAccount] = useState<UserAccount | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshCloudProfile = useCallback(async (): Promise<UserAccount | null> => {
    const activeUser = auth.currentUser;
    if (!activeUser) {
      setCloudAccount(null);
      return null;
    }
    const resolved = await resolveAuthenticatedAccount(activeUser);
    setCloudAccount(resolved);
    return resolved;
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const resolved = await resolveAuthenticatedAccount(user);
          setCloudAccount(resolved);
          setAuthError(null);
        } catch (err) {
          console.error('Erro ao carregar perfil Firebase:', err);
          setAuthError('Não foi possível sincronizar o perfil na nuvem.');
        }
      } else {
        setCloudAccount(null);
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<UserAccount | null> => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setFirebaseUser(cred.user);
      const resolved = await resolveAuthenticatedAccount(cred.user);
      setCloudAccount(resolved);
      return resolved;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Inicio de sessão cancelado antes de concluir.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('O navegador bloqueou a janela de autenticação Google. Permita popups para este site.');
      } else {
        setAuthError('Falha ao autenticar com a conta Google. Tente novamente.');
      }
      console.error('Firebase Google Sign-In error:', err);
      return null;
    } finally {
      setIsLoggingIn(false);
    }
  }, []);

  const signOutFirebase = useCallback(async (): Promise<void> => {
    try {
      await signOut(auth);
      setFirebaseUser(null);
      setCloudAccount(null);
      setAuthError(null);
    } catch (err) {
      console.error('Firebase Sign-Out error:', err);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        authReady,
        cloudAccount,
        isLoggingIn,
        authError,
        signInWithGoogle,
        signOutFirebase,
        refreshCloudProfile,
        clearAuthError,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase deve ser usado dentro de <FirebaseProvider>');
  }
  return ctx;
}
