import { useState } from "react";
import { supabase } from "../lib/supabase";

interface ResetPasswordViewProps {
  onBackToHome: () => void;
}

export function ResetPasswordView({ onBackToHome }: ResetPasswordViewProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) {
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);

    if (!supabase) {
      setErrorMessage(
        "Supabase environment variables are missing; password reset is unavailable.",
      );
      return;
    }

    if (password.trim().length < 8) {
      setErrorMessage("പാസ്സ്‌വേർഡിന് കുറഞ്ഞത് 8 അക്ഷരങ്ങൾ എങ്കിലും വേണം.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("രണ്ട് പാസ്സ്‌വേർഡുകളും ഒരേപോലെയല്ല.");
      return;
    }

    setIsSubmitting(true);

    try {
      // Confirm an active recovery session exists before calling updateUser.
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        setErrorMessage(
          "റിക്കവറി സെഷൻ കാലഹരണപ്പെട്ടു അല്ലെങ്കിൽ ലഭ്യമല്ല. പുതിയ റീസെറ്റ് ലിങ്ക് ആവശ്യപ്പെടുക.",
        );
        return;
      }

      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMessage(error.message);
        return;
      }

      // Clean up recovery query/hash parameters from the address bar after updating.
      window.history.replaceState({}, "", "/");
      setSuccessMessage(
        "പാസ്സ്‌വേർഡ് വിജയകരമായി അപ്‌ഡേറ്റ് ചെയ്തു. ഇനി പുതിയ പാസ്സ്‌വേർഡ് ഉപയോഗിച്ച് സൈൻ ഇൻ ചെയ്യാം.",
      );
      setPassword("");
      setConfirmPassword("");
    } catch {
      setErrorMessage("പാസ്സ്‌വേർഡ് അപ്‌ഡേറ്റ് ചെയ്യുന്നതിൽ പിശക് സംഭവിച്ചു.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-4 pb-10 pt-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              പുതിയ പാസ്സ്‌വേർഡ് സജ്ജമാക്കുക
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              ഇമെയിൽ ലിങ്കിലൂടെ എത്തിയ ശേഷം നിങ്ങളുടെ പുതിയ പാസ്സ്‌വേർഡ് നൽകുക.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToHome}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            ← Home
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700"
          >
            {errorMessage}
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800"
          >
            <p>{successMessage}</p>
            <button
              type="button"
              onClick={onBackToHome}
              className="mt-2 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Home-ലേക്ക് മടങ്ങുക
            </button>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="new-password"
              className="block text-xs font-semibold text-slate-700"
            >
              പുതിയ പാസ്സ്‌വേർഡ്
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="block text-xs font-semibold text-slate-700"
            >
              പാസ്സ്‌വേർഡ് സ്ഥിരീകരിക്കുക
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {isSubmitting ? "അപ്‌ഡേറ്റ് ചെയ്യുന്നു..." : "പാസ്സ്‌വേർഡ് സേവ് ചെയ്യുക"}
          </button>
        </form>
      </div>
    </section>
  );
}
