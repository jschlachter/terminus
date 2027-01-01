import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useChangePassword, useMe, usePatchMe, type User, type UserPatch } from '../api';
import { accents, Divider, fieldErrors, FormCard, InputField, optional, SelectField } from '../components/fields';
import { useMessage } from '../components/Message';
import { PageTitle } from '../components/page';
import { PasswordField } from '../components/PasswordField';
import { themes } from '../components/UserMenu';
import { fullName } from '../me';

const startPages: Record<User['startPage'], string> = { today: 'Today', calendar: 'Calendar', issues: 'Issues' };
const issueViews: Record<User['issueView'], string> = { all: 'Everyone’s issues', mine: 'My issues' };

/** The time zones to choose from. Browsers differ in which names they list, so this adds the account's own. */
const zoneOptions = (own: string) =>
  Object.fromEntries([...new Set([own, 'UTC', ...Intl.supportedValuesOf('timeZone')])].sort().map(zone => [zone, zone]));

export function ProfilePage() {
  const me = useMe();
  // Set after registering.
  const welcome = Boolean((useLocation().state as { welcome?: boolean } | null)?.welcome);
  return (
    <>
      <PageTitle>Profile and preferences</PageTitle>
      <h1 className="text-4xl font-bold tracking-tight text-ink-strong">
        {welcome ? `Welcome, ${me.firstName}` : 'Profile and preferences'}
      </h1>
      <p className="mt-2 mb-8 text-sm text-ink-muted">
        {welcome
          ? 'Your account is ready. Check your time zone, and choose how Terminus looks and where it starts, or do it later from the menu.'
          : `Signed in as ${fullName(me)}.`}
      </p>
      <ProfileForm welcome={welcome} />
      <h2 className="mt-12 mb-4 text-lg font-semibold text-ink-strong">Change your password</h2>
      <PasswordForm />
    </>
  );
}

function ProfileForm({ welcome }: { welcome: boolean }) {
  const me = useMe();
  const navigate = useNavigate();
  const messages = useMessage();
  const save = usePatchMe();
  const errors = fieldErrors(save.error);
  const { ring } = accents.indigo;
  // What the fields started with, so that only those that were edited here are sent.
  const [initial, setInitial] = useState(me);

  const onSubmit = (data: FormData, allowLeaving: () => void) => {
    const entered = {
      firstName: optional(data, 'firstName') ?? '',
      lastName: optional(data, 'lastName') ?? '',
      email: optional(data, 'email') ?? '',
      theme: data.get('theme'),
      startPage: data.get('startPage'),
      issueView: data.get('issueView'),
      timeZone: data.get('timeZone'),
    };
    const before = { ...initial, theme: me.theme };
    const patch: UserPatch = Object.fromEntries(
      Object.entries(entered).filter(([name, value]) => value !== before[name as keyof typeof entered]),
    );
    save.mutate(patch, {
      onSuccess: saved => {
        allowLeaving();
        if (welcome) return navigate('/');
        setInitial(saved);
        messages.show('Profile and preferences saved.');
      },
    });
  };

  return (
    <FormCard
      accent="indigo"
      submitLabel="Save"
      cancelLabel={welcome ? 'Skip for now' : undefined}
      pending={save.isPending}
      error={save.error}
      onSubmit={onSubmit}
      onCancel={() => navigate('/')}
    >
      <div>
        <div className="text-sm font-medium text-ink">Username</div>
        <div className="mt-1 text-ink wrap-anywhere">{me.username}</div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <InputField name="firstName" label="First name" required maxLength={100} ring={ring} error={errors.firstName} defaultValue={initial.firstName} autoComplete="given-name" />
        <InputField name="lastName" label="Last name" required maxLength={100} ring={ring} error={errors.lastName} defaultValue={initial.lastName} autoComplete="family-name" />
      </div>
      <InputField name="email" label="Email" type="email" required maxLength={254} ring={ring} error={errors.email} defaultValue={initial.email} autoComplete="email" />
      <Divider />
      <SelectField name="timeZone" label="Time zone" hint="for event times and today’s date" required ring={ring} error={errors.timeZone} defaultValue={initial.timeZone} options={zoneOptions(initial.timeZone)} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* The key makes it follow a choice in the header menu. */}
        <SelectField key={me.theme} name="theme" label="Theme" ring={ring} error={errors.theme} defaultValue={me.theme} options={themes} />
        <SelectField name="startPage" label="Start page" ring={ring} error={errors.startPage} defaultValue={initial.startPage} options={startPages} />
        <SelectField name="issueView" label="Issue list" ring={ring} error={errors.issueView} defaultValue={initial.issueView} options={issueViews} />
      </div>
    </FormCard>
  );
}

function PasswordForm() {
  const me = useMe();
  const messages = useMessage();
  const change = useChangePassword();
  const errors = fieldErrors(change.error);
  const { ring } = accents.indigo;
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [timesChanged, setTimesChanged] = useState(0);
  return (
    <FormCard
      accent="indigo"
      submitLabel="Change password"
      pending={change.isPending}
      error={change.error}
      guard={false}
      onSubmit={() =>
        change.mutate({ currentPassword, newPassword }, {
          onSuccess: () => {
            setCurrentPassword('');
            setNewPassword('');
            setTimesChanged(timesChanged + 1);
            messages.show('Password changed. Any other browsers you were signed in on are now signed out.');
          },
        })
      }
    >
      {/* Tells password managers which account this is. */}
      <input type="text" name="username" autoComplete="username" value={me.username} readOnly hidden />
      <InputField
        name="currentPassword"
        label="Current password"
        type="password"
        required
        ring={ring}
        error={errors.currentPassword}
        autoComplete="current-password"
        value={currentPassword}
        onChange={e => setCurrentPassword(e.target.value)}
      />
      <PasswordField
        key={timesChanged} // Clears the confirmation after a change.
        name="newPassword"
        label="New password"
        ring={ring}
        error={errors.newPassword}
        value={newPassword}
        onChange={setNewPassword}
        about={[me.firstName, me.lastName, me.username, me.email]}
      />
    </FormCard>
  );
}
