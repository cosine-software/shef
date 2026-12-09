import { expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ShefEditor } from './ShefEditor';

it('selects the offending minutes and updates the preview when corrected', () => {
  render(<ShefEditor />);
  fireEvent.click(screen.getByRole('button', { name: 'Append error example' }));
  fireEvent.click(screen.getByRole('button', { name: /Error .*Minute/ }));
  const box = screen.getByLabelText<HTMLTextAreaElement>('Report text');
  expect(box).toHaveFocus();
  expect(box.value.slice(box.selectionStart, box.selectionEnd)).toBe('60');
  fireEvent.change(box, { target: { value: box.value.replace('DH1260', 'DH1230') } });
  fireEvent.click(screen.getByRole('button', { name: /TEST2 .*12:30 UTC.*River stage/ }));
  expect(box.value.slice(box.selectionStart, box.selectionEnd)).toBe('HG 2.80');
  expect(screen.getByRole('status')).toHaveTextContent('No issues in the supported profile.');
});
