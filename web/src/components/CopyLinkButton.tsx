import { useState } from 'react';
import { ActionButton } from './page';

async function copy(text: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  // The clipboard API is missing on plain HTTP, which is how Terminus is often reached.
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  textarea.remove();
}

export function CopyLinkButton() {
  const [label, setLabel] = useState('Copy Link');
  const onClick = async () => {
    try {
      await copy(window.location.href);
      setLabel('Copied!');
    } catch {
      setLabel('Copy failed');
    }
    setTimeout(() => setLabel('Copy Link'), 2000);
  };
  return (
    <ActionButton icon={label === 'Copied!' ? 'check' : 'link'} color="gray" onClick={onClick}>
      {label}
    </ActionButton>
  );
}
