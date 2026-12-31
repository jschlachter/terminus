import { Link, useNavigate, useSearchParams } from 'react-router';
import { useLogin } from '../api';
import { AuthPage, authLinkClass } from '../components/AuthPage';
import { accents, FormCard, InputField, optional } from '../components/fields';
import { safeNext } from '../me';

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const login = useLogin();
  const { ring } = accents.indigo;
  return (
    <AuthPage title="Sign in">
      <FormCard
        accent="indigo"
        submitLabel="Sign in"
        pending={login.isPending}
        error={login.error}
        guard={false}
        onSubmit={data =>
          login.mutate(
            { login: optional(data, 'login') ?? '', password: data.get('password') as string },
            { onSuccess: () => navigate(safeNext(params.get('next')), { replace: true }) },
          )
        }
      >
        <InputField name="login" label="Username or email" required ring={ring} autoComplete="username" autoCapitalize="none" spellCheck={false} />
        <InputField name="password" label="Password" type="password" required ring={ring} autoComplete="current-password" />
      </FormCard>
      <div className="mt-6 space-y-2 text-sm text-ink-muted">
        <p>New here? <Link to="/register" className={authLinkClass}>Create an account</Link></p>
        <p>Forgot your password? Ask whoever runs this server to reset it.</p>
      </div>
    </AuthPage>
  );
}
