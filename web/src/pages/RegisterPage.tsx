import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useRegister } from '../api';
import { AuthPage, authLinkClass } from '../components/AuthPage';
import { accents, fieldErrors, FormCard, InputField, optional } from '../components/fields';
import { PasswordField } from '../components/PasswordField';
import { currentTheme } from '../theme';

export function RegisterPage() {
  const navigate = useNavigate();
  const register = useRegister();
  const errors = fieldErrors(register.error);
  const { ring } = accents.indigo;
  const [password, setPassword] = useState('');
  const [about, setAbout] = useState({ firstName: '', lastName: '', username: '', email: '' });

  /** Props shared by the fields that the password shouldn't contain. */
  const field = (name: keyof typeof about) => ({
    name,
    ring,
    required: true,
    error: errors[name],
    value: about[name],
    onChange: (e: { target: { value: string } }) => setAbout({ ...about, [name]: e.target.value }),
  });

  return (
    <AuthPage title="Create an account">
      <FormCard
        accent="indigo"
        submitLabel="Create account"
        pending={register.isPending}
        error={register.error}
        guard={false}
        onSubmit={data =>
          register.mutate(
            {
              firstName: about.firstName.trim(),
              lastName: about.lastName.trim(),
              username: about.username.trim(),
              email: about.email.trim(),
              password,
              signupCode: optional(data, 'signupCode'),
              theme: currentTheme(),
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            },
            { onSuccess: () => navigate('/profile', { replace: true, state: { welcome: true } }) },
          )
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <InputField {...field('firstName')} label="First name" maxLength={100} autoComplete="given-name" />
          <InputField {...field('lastName')} label="Last name" maxLength={100} autoComplete="family-name" />
        </div>
        <InputField
          {...field('username')}
          label="Username"
          hint="can’t be changed later"
          minLength={3}
          maxLength={30}
          pattern="[A-Za-z0-9][A-Za-z0-9_\-]*"
          title="Letters, numbers, hyphens and underscores, starting with a letter or number"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />
        <InputField {...field('email')} label="Email" type="email" maxLength={254} autoComplete="email" />
        <PasswordField name="password" label="Password" ring={ring} error={errors.password} value={password} onChange={setPassword} about={Object.values(about)} />
        <InputField name="signupCode" label="Sign-up code" hint="if your team uses one" ring={ring} error={errors.signupCode} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      </FormCard>
      <p className="mt-6 text-sm text-ink-muted">Already have an account? <Link to="/login" className={authLinkClass}>Sign in</Link></p>
    </AuthPage>
  );
}
