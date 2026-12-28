import { useQuery } from '@tanstack/react-query';
import { type ComponentProps, useId, useState } from 'react';
import { issuesQuery } from '../api';
import { namesOf, suggest } from '../issues';
import { InputField } from './fields';

/** Suggests known names for the text in the input that has this list. */
export function NameList({ id, text }: { id: string; text: string }) {
  const { data: issues = [] } = useQuery(issuesQuery);
  return (
    <datalist id={id}>
      {suggest(namesOf(issues), text).map(name => <option key={name} value={name} />)}
    </datalist>
  );
}

/** A text field that suggests known names. It follows defaultValue until someone types. */
export function NameField({ defaultValue = '', value, onChange, ...field }: Omit<ComponentProps<typeof InputField>, 'value' | 'defaultValue'> & {
  value?: string;
  defaultValue?: string;
}) {
  const listId = useId();
  const [typed, setTyped] = useState<string>();
  const text = value ?? typed ?? defaultValue;
  return (
    <div>
      <InputField
        {...field}
        value={text}
        onChange={e => {
          setTyped(e.target.value);
          onChange?.(e);
        }}
        list={listId}
        autoComplete="off"
        placeholder="Name or email"
      />
      <NameList id={listId} text={text} />
    </div>
  );
}
