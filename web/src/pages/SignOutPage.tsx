import { useEffect, useRef } from 'react';
import { Link, Navigate } from 'react-router';
import { useLogout } from '../api';
import { AuthPage, authLinkClass } from '../components/AuthPage';
import { LoadStatus } from '../components/page';

/** Signs out. It is a page so that leaving a form with unsaved changes warns first, while still signed in. */
export function SignOutPage() {
  const { mutate, isSuccess, error } = useLogout();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    mutate();
  }, [mutate]);
  if (isSuccess) return <Navigate to="/login" replace />;
  return (
    <AuthPage title={error ? 'Not signed out' : 'Signing out'}>
      <LoadStatus error={error} />
      {error && (
        <div className="flex gap-6 text-sm">
          <button type="button" onClick={() => mutate()} className={authLinkClass}>Try again</button>
          <Link to="/" className={authLinkClass}>Go back to the app</Link>
        </div>
      )}
    </AuthPage>
  );
}
