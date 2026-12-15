import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import {
  FileUploadField,
  fileSizeText,
  fileTypesText,
  type FileChange,
} from './file-upload-field.js';

function Harness({
  current = null,
  kind = 'image' as const,
  onChange = vi.fn(),
}: {
  current?: { url: string; name?: string | null } | null;
  kind?: 'image' | 'file';
  onChange?: (change: FileChange) => void;
}) {
  const [value, setValue] = React.useState<FileChange>({ kind: 'keep' });
  return (
    <FileUploadField
      id="f"
      label="Picture"
      purpose="belt-image"
      kind={kind}
      current={current}
      value={value}
      onChange={(change) => {
        setValue(change);
        onChange(change);
      }}
    />
  );
}

describe('<FileUploadField>', () => {
  it('describes the allowed types and size from the purpose', () => {
    render(<Harness />);
    expect(screen.getByText('PNG, JPEG, WebP, or SVG, at most 1 MB.')).toBeInTheDocument();
    expect(screen.getByText('No picture')).toBeInTheDocument();
    expect(screen.getByLabelText('Picture')).toHaveAttribute(
      'accept',
      'image/png,image/jpeg,image/webp,image/svg+xml',
    );
  });

  it('shows the saved picture and offers to replace or remove it', async () => {
    const onChange = vi.fn();
    render(<Harness current={{ url: 'http://api/files/a.png' }} onChange={onChange} />);
    expect(screen.getByTestId('f-preview')).toHaveAttribute('src', 'http://api/files/a.png');
    await userEvent.click(screen.getByRole('button', { name: 'Remove picture' }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'remove' });
    expect(screen.getByText('No picture')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose picture' })).toBeInTheDocument();
  });

  it('passes on an allowed file and refuses others before anything is sent', async () => {
    const onChange = vi.fn();
    render(<Harness kind="file" onChange={onChange} />);
    const user = userEvent.setup({ applyAccept: false });
    const input = screen.getByLabelText('Picture');

    await user.upload(input, new File(['GIF89a'], 'x.gif', { type: 'image/gif' }));
    expect(screen.getByText('Choose a file of type PNG, JPEG, WebP, or SVG.')).toBeInTheDocument();
    await user.upload(
      input,
      new File([new Uint8Array(1024 * 1024 + 1)], 'x.png', { type: 'image/png' }),
    );
    expect(screen.getByText('The file is over 1 MB.')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    const ok = new File(['png'], 'belt.png', { type: 'image/png' });
    await user.upload(input, ok);
    expect(onChange).toHaveBeenCalledWith({ kind: 'set', file: ok });
    expect(screen.getByTestId('f-current')).toHaveTextContent('belt.png');
    expect(screen.queryByText('The file is over 1 MB.')).toBeNull();
  });
});

describe('fileTypesText / fileSizeText', () => {
  it('reads naturally in each language', () => {
    expect(fileTypesText(['image/png', 'application/pdf'], 'sv')).toBe('PNG eller PDF');
    expect(fileSizeText(1024 * 1024, 'en')).toBe('1 MB');
    expect(fileSizeText(250 * 1024, 'en')).toBe('250 kB');
    expect(fileSizeText(500, 'en')).toBe('500 byte');
  });
});
