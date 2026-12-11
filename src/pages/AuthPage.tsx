import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { AuthUser } from '../shared/types.ts';

export function AuthPage() {
  const { setSessionUser, loginWithGoogle, navigate, notify, user } = useApp();
  const [tab, setTab] = useState<'signin' | 'register' | 'staff'>('signin');

  // Sign In form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register form (Customer only)
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhone, setRegPhone] = useState('');

  // Admin bootstrap / passcode
  const [bootstrap, setBootstrap] = useState<{
    envPasscodeEnabled: boolean;
    firstRunClaimed: boolean;
  } | null>(null);
  const [claimName, setClaimName] = useState('');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [passcode, setPasscode] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (user) {
      if (user.role === 'ADMIN') navigate({ page: 'admin' });
      else if (user.role === 'KITCHEN') navigate({ page: 'kitchen' });
      else navigate({ page: 'menu' });
    }
  }, [user, navigate]);

  useEffect(() => {
    fetch('/api/auth/bootstrap-status')
      .then((r) => r.json())
      .then((d: { envPasscodeEnabled: boolean; firstRunClaimed: boolean }) => setBootstrap(d))
      .catch(() => undefined);
  }, []);

  const routeAfterLogin = (loggedIn: AuthUser) => {
    if (loggedIn.role === 'ADMIN') navigate({ page: 'admin' });
    else if (loggedIn.role === 'KITCHEN') navigate({ page: 'kitchen' });
    else navigate({ page: 'menu' });
  };

  const handleGoogle = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      const synced = await loginWithGoogle();
      if (synced) {
        notify('success', `Welcome back, ${synced.name}.`);
        routeAfterLogin(synced);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
        }),
      });
      const data = (await res.json()) as { user?: AuthUser; token?: string; error?: string };
      if (!res.ok || !data.user || !data.token) {
        setErrorMsg(data.error || 'Invalid credentials.');
        return;
      }
      setSessionUser(data.user, data.token);
      notify('success', `Signed in as ${data.user.name}.`);
      routeAfterLogin(data.user);
    } catch {
      setErrorMsg('Network error during sign-in.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName.trim(),
          email: regEmail.trim(),
          password: regPassword,
          phone: regPhone.trim(),
        }),
      });
      const data = (await res.json()) as { user?: AuthUser; token?: string; error?: string };
      if (!res.ok || !data.user || !data.token) {
        setErrorMsg(data.error || 'Registration failed.');
        return;
      }
      setSessionUser(data.user, data.token);
      notify('success', `Welcome to DineDesk, ${data.user.name}!`);
      navigate({ page: 'menu' });
    } catch {
      setErrorMsg('Network error during registration.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/claim-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: claimName.trim(),
          email: claimEmail.trim(),
          password: claimPassword,
        }),
      });
      const data = (await res.json()) as { user?: AuthUser; token?: string; error?: string };
      if (!res.ok || !data.user || !data.token) {
        setErrorMsg(data.error || 'Unable to claim admin access.');
        return;
      }
      setSessionUser(data.user, data.token);
      notify('success', 'Administrator account claimed and verified.');
      navigate({ page: 'admin' });
    } catch {
      setErrorMsg('Network error during admin setup.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasscodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/admin-passcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json()) as { user?: AuthUser; token?: string; error?: string };
      if (!res.ok || !data.user || !data.token) {
        setErrorMsg(data.error || 'Invalid passcode.');
        return;
      }
      setSessionUser(data.user, data.token);
      notify('success', 'Signed in to Admin Portal.');
      navigate({ page: 'admin' });
    } catch {
      setErrorMsg('Network error during passcode sign-in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[520px] mx-auto px-4 py-10 sm:py-14">
      <div className="bg-white border border-[#E4E0D4] rounded-xl p-6 sm:p-8 shadow-sm">
        <div className="text-center mb-6">
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1F1D] mb-1">
            DineDesk Account
          </h1>
          <p className="text-sm text-[#5A635D]">
            Order food, manage reservations, or access staff operations.
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F2EFE7] mb-6">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setErrorMsg('');
            }}
            className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'signin' ? 'bg-white text-[#163C2B] shadow-sm' : 'text-[#5A635D]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setErrorMsg('');
            }}
            className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'register' ? 'bg-white text-[#163C2B] shadow-sm' : 'text-[#5A635D]'
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('staff');
              setErrorMsg('');
            }}
            className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'staff' ? 'bg-white text-[#163C2B] shadow-sm' : 'text-[#5A635D]'
            }`}
          >
            Staff & Admin
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        {tab === 'signin' && (
          <div className="space-y-4">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full py-2.5 px-4 rounded-lg border border-[#D4CFC2] bg-white hover:bg-[#FAF8F3] text-sm font-semibold text-[#1C1F1D] transition-colors min-h-[44px] cursor-pointer"
            >
              Continue with Google
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-[#E4E0D4]" />
              <span className="shrink mx-3 text-xs text-[#5A635D]">or email & password</span>
              <div className="flex-grow border-t border-[#E4E0D4]" />
            </div>

            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 rounded-lg bg-[#163C2B] text-white text-sm font-semibold hover:bg-[#102C1F] min-h-[44px] cursor-pointer"
              >
                {busy ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          </div>
        )}

        {tab === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3.5">
            <p className="text-xs text-[#5A635D]">
              Create a guest account to order food, save delivery addresses, and reserve tables.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="alex@example.com"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                Phone Number (Optional)
              </label>
              <input
                type="tel"
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                placeholder="(555) 234-5678"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A403C] mb-1">
                Password (min 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Create a strong password"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-lg bg-[#163C2B] text-white text-sm font-semibold hover:bg-[#102C1F] min-h-[44px] cursor-pointer"
            >
              {busy ? 'Creating Account...' : 'Create Guest Account'}
            </button>
          </form>
        )}

        {tab === 'staff' && (
          <div className="space-y-5">
            <div className="p-3.5 rounded-lg bg-[#F3F7F4] border border-[#D3E2D8] text-xs text-[#163C2B] flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Kitchen staff sign in with their assigned credentials above on the Sign In tab.
                Restaurant administrators can sign in via authorized Google account or portal
                credentials below.
              </span>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full py-2.5 px-4 rounded-lg border border-[#D4CFC2] bg-white hover:bg-[#FAF8F3] text-sm font-semibold text-[#1C1F1D] min-h-[44px] cursor-pointer"
            >
              Admin Sign In with Google
            </button>

            {bootstrap?.envPasscodeEnabled ? (
              <form onSubmit={handlePasscodeLogin} className="space-y-3 pt-2 border-t border-[#E4E0D4]">
                <label className="block text-xs font-semibold text-[#3A403C]">
                  Environment Admin Passcode
                </label>
                <input
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter server admin passcode"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E0D4] text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#163C2B] text-white text-sm font-semibold cursor-pointer"
                >
                  Unlock Admin Console
                </button>
              </form>
            ) : bootstrap && !bootstrap.firstRunClaimed ? (
              <form
                onSubmit={handleClaimAdmin}
                className="space-y-3 pt-4 border-t border-[#E4E0D4]"
              >
                <p className="text-xs font-semibold text-[#1C1F1D]">
                  First-Run Admin Setup (One-Time Claim)
                </p>
                <p className="text-xs text-[#5A635D]">
                  Sets a local email/password login for the primary workspace administrator without
                  creating duplicate admin accounts. Once claimed, this form locks automatically.
                </p>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={claimName}
                  onChange={(e) => setClaimName(e.target.value)}
                  placeholder="Admin Name"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                />
                <input
                  type="email"
                  required
                  value={claimEmail}
                  onChange={(e) => setClaimEmail(e.target.value)}
                  placeholder="Primary admin email"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={claimPassword}
                  onChange={(e) => setClaimPassword(e.target.value)}
                  placeholder="Choose admin password (8+ chars)"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#E4E0D4] text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#C87D24] text-white text-sm font-semibold hover:bg-[#A86419] cursor-pointer"
                >
                  {busy ? 'Claiming Admin...' : 'Claim Admin Access'}
                </button>
              </form>
            ) : (
              <p className="text-xs text-[#5A635D] text-center pt-2 border-t border-[#E4E0D4]">
                Portal access has been claimed. Use the Sign In tab with your email and password.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
