import { expect, it, vi } from 'vitest';
import { undo } from '@codemirror/commands';
import { EditorView } from '@codemirror/view';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { ShefEditor } from './ShefEditor';

import * as mapRenderer from './test/maplibre';

function editor() {
  return EditorView.findFromDOM(screen.getByRole('textbox', { name: 'SHEF report text' }))!;
}
function edit(view: EditorView, value: string) {
  act(() => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } }));
}
function selection(view: EditorView) {
  const { from, to } = view.state.selection.main;
  return view.state.sliceDoc(from, to);
}

it('links the header wordmark and footer credit to Cosine Software', () => {
  const { container } = render(<ShefEditor />);
  for (const element of ['header', 'footer']) {
    expect(within(container.querySelector(element)!).getByRole('link', { name: /^cosine software$/i }))
      .toHaveAttribute('href', 'https://cosine-software.github.io/');
  }
});

it('selects the offending minutes and updates the preview when corrected', () => {
  render(<ShefEditor />);
  expect(screen.queryByRole('button', { name: 'Append error example' })).toBeNull();
  const box = editor();
  expect(screen.queryByRole('region', { name: 'Syntax checks' })).toBeNull();
  edit(box, '.A TEST2 20260715 Z DH1260/HG 2.80');
  const checks = within(screen.getByRole('region', { name: 'Report editor' })).getByRole('region', { name: 'Syntax checks' });
  fireEvent.click(within(checks).getByRole('button', { name: /Error .*Minute/ }));
  expect(box.contentDOM).toHaveFocus();
  expect(selection(box)).toBe('60');
  edit(box, box.state.doc.toString().replace('DH1260', 'DH1230'));
  fireEvent.click(screen.getByRole('button', { name: /TEST2 .*12:30 UTC.*River stage/ }));
  expect(selection(box)).toBe('HG 2.80');
  expect(screen.queryByRole('region', { name: 'Syntax checks' })).toBeNull();
});

it('selects a packed .B body value, not its header parameter, and labels the local zone', () => {
  render(<ShefEditor />);
  const input = editor();
  edit(input, '.B TOP 19850305 C DH08/HG/PP\nABC 3/12, XYZ /T\n.END');
  fireEvent.click(screen.getByRole('button', { name: /XYZ .*08:00 C.*0\.001 in/ }));
  expect(selection(input)).toBe('T');
  expect(screen.queryByRole('region', { name: 'Syntax checks' })).toBeNull();
});

it('updates the chart when switching series and selects the exact reading with the keyboard', () => {
  render(<ShefEditor />);
  const box = editor();
  const src = '.E STA 20260101 Z DH12/HG/DIH1/1/2\n.E STA 20260101 Z DH12/TA/DIH1/32/35';
  edit(box, src);
  const dropdown = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Series' });
  expect(dropdown.options).toHaveLength(2);
  fireEvent.change(dropdown, { target: { value: dropdown.options[1]!.value } });
  fireEvent.keyDown(screen.getByRole('button', { name: /Select .*13:00:00 UTC · 35 °F in source/ }), { key: 'Enter' });
  expect(box.contentDOM).toHaveFocus();
  expect(selection(box)).toBe('35');
  edit(box, '.A X3230986 20260101 Z HG 5');
  expect(screen.queryByRole('combobox', { name: 'Series' })).toBeNull();
  expect(within(screen.getByRole('region', { name: 'Decoded observations' })).getByText('32.3° N, 98.6° W')).toBeVisible();
  expect(screen.queryByRole('region', { name: 'Reading trends' })).toBeNull();
  expect(screen.getByRole('region', { name: 'Station map' })).toBeVisible();
  edit(box, src);
  expect(screen.getByRole('combobox', { name: 'Series' })).toBeVisible();
});

it('pages the chart and index without dropping or misaligning source readings', () => {
  render(<ShefEditor />);
  const box = editor();
  const src = '.E STA 20260101 Z HG/DIH1/' + Array.from({ length: 65 }, (_, i) => i).join('/');
  edit(box, src);
  expect(screen.getAllByRole('button', { name: /^Select .* in source$/ })).toHaveLength(60);
  fireEvent.click(screen.getByRole('button', { name: 'Next chart window' }));
  expect(screen.getAllByRole('button', { name: /^Select .* in source$/ })).toHaveLength(5);
  fireEvent.click(screen.getByRole('button', { name: /Select .* · 64 ft in source/ }));
  expect(box.state.selection.main.from).toBe(src.lastIndexOf('64'));
  fireEvent.click(screen.getByRole('button', { name: 'Next observations' }));
  expect(screen.getByText('13–24 of 65')).toBeVisible();
});

it('opens with mapped demo stations, links their latest readings, and removes stale markers on edit', async () => {
  render(<ShefEditor />);
  const map = within(screen.getByRole('region', { name: 'Station map' }));
  const pins = await map.findAllByRole('button', { name: /^Inspect / });
  expect(pins).toHaveLength(3);
  fireEvent.click(pins[2]!);
  const menu = map.getByRole('combobox', { name: 'Mapped station' });
  expect(menu).toHaveValue('X4290789');
  fireEvent.click(map.getByRole('button', { name: 'Locate reading in source' }));
  const input = editor();
  expect(input.contentDOM).toHaveFocus();
  expect(selection(input)).toBe('.18');
  fireEvent.change(menu, { target: { value: 'X4150817' } });
  expect(pins[1]).toHaveAttribute('aria-pressed', 'true');
  edit(input, '.A BAY01 20260715 Z TA 70');
  expect(screen.queryByRole('region', { name: 'Station map' })).toBeNull();
  edit(input, '.A Z3080995 20260715 Z TA 60');
  expect(await screen.findByRole('button', { name: 'Inspect Z3080995 at 30.8° S, 99.5° E' })).toHaveAttribute('aria-pressed', 'true');
});

it('colors SHEF syntax without changing the plain text, including comments and packed stations', () => {
  render(<ShefEditor />);
  const view = editor();
  const src = '.br TOP 20260715 Z DH07/HG/PP\n: Town : ABC 2.5E/12, X3230986 MM/0.2 "a/b"\n.end';
  edit(view, src);
  const tokens = (name: string) => [...view.contentDOM.querySelectorAll('.shef-' + name)].map(el => el.textContent);
  expect(tokens('header')).toEqual(['.br','.end']);
  expect(tokens('station')).toEqual(['TOP','ABC','X3230986']);
  expect(tokens('control')).toEqual(['DH07']);
  expect(tokens('parameter')).toEqual(['HG','PP']);
  expect(tokens('comment')).toEqual([': Town :','"a/b"']);
  expect(tokens('value')).toEqual(['2.5E','12','0.2']);
  expect(tokens('missing')).toEqual(['MM']);
  expect(view.state.doc.toString()).toBe(src);
  edit(view, '.E ABC 20260715 Z MM/DIH1/12\n.E1 MM');
  expect(tokens('parameter')).toEqual(['MM']); // fuel moisture
  expect(tokens('missing')).toEqual(['MM']); // missing fuel-moisture reading
});

it('fits stations and restores the world view without changing the report', async () => {
  const { fitBounds, jumpTo } = mapRenderer;
  render(<ShefEditor />);
  const view = editor(), original = view.state.doc.toString();
  const map = within(screen.getByRole('region', { name: 'Station map' }));
  await map.findByRole('button', { name: /Inspect X4170835/ });
  fireEvent.click(map.getByRole('button', { name: 'World' }));
  expect(jumpTo).toHaveBeenCalledWith({ center: [0, 0], zoom: 0 });
  fitBounds.mockClear();
  fireEvent.keyDown(map.getByLabelText('Detailed station map'), { key: 'Home' });
  expect(fitBounds).toHaveBeenCalledOnce();
  fireEvent.click(map.getByRole('button', { name: 'Station area' }));
  expect(fitBounds).toHaveBeenCalledTimes(2);
  expect(view.state.doc.toString()).toBe(original);
});

it('shows non-blocking and unsupported-field notices, but nothing for an empty draft', () => {
  render(<ShefEditor />);
  const view = editor();
  for (const [src, name] of [
    ['.A ABC 20260715 Z HGIF 1', /Warning .*Forecast/],
    ['.A ABC 20260715 Z QQ 1', /Not checked .*QQ/],
  ] as const) {
    edit(view, src);
    const checks = screen.getByRole('region', { name: 'Syntax checks' });
    expect(within(checks).getByRole('button', { name })).toBeVisible();
  }
  edit(view, '');
  expect(screen.queryByRole('heading', { name: 'Syntax checks' })).toBeNull();
});

it('loads a local file into the editor, refreshes the preview, and can undo the replacement', async () => {
  render(<ShefEditor />);
  const view = editor();
  edit(view, ': my unsaved draft');
  expect(screen.getByText(/paste its contents directly into the editor/i)).toBeVisible();
  const picker = screen.getByLabelText<HTMLInputElement>('SHEF file');
  const click = vi.spyOn(picker, 'click');
  fireEvent.click(screen.getByRole('button', { name: 'Load .shef file' }));
  expect(click).toHaveBeenCalledOnce();
  const file = new File(['.E X3230986 20260101 Z HG/DIH1/1/2\r\n'], 'stage.shef');
  fireEvent.change(picker, { target: { files: [file] } });
  expect(await screen.findByRole('button', { name: /^Inspect X3230986/ })).toBeVisible();
  expect(screen.getByRole('region', { name: 'Reading trends' })).toBeVisible();
  expect(view.state.doc.toString()).toBe('.E X3230986 20260101 Z HG/DIH1/1/2\n');
  act(() => { undo(view); });
  expect(view.state.doc.toString()).toBe(': my unsaved draft');
});

it('preserves the report on cancellation or file read failure', () => {
  render(<ShefEditor />);
  const view = editor(), original = view.state.doc.toString();
  const picker = screen.getByLabelText('SHEF file');
  const read = vi.spyOn(FileReader.prototype, 'readAsText').mockImplementation(function (this: FileReader) {
    this.dispatchEvent(new Event('error'));
  });
  try {
    fireEvent.change(picker, { target: { files: [] } });
    expect(read).not.toHaveBeenCalled();
    fireEvent.change(picker, { target: { files: [new File([], 'unreadable.shef')] } });
    expect(screen.getByRole('alert')).toHaveTextContent('Could not read unreadable.shef');
    expect(view.state.doc.toString()).toBe(original);
  } finally { read.mockRestore(); }
});

it('exports the whole observation table from any page and disables export when no readings remain', async () => {
  const save = vi.spyOn(await import('./downloadText'), 'downloadText').mockImplementation(() => {});
  try {
    render(<ShefEditor />);
    const view = editor();
    edit(view, '.E ABC 20260101 Z HG/DIH1/' + Array.from({ length: 15 }, (_, i) => i).join('/'));
    const table = within(screen.getByRole('region', { name: 'Decoded observations' }));
    fireEvent.click(table.getByRole('button', { name: 'Next observations' }));
    const button = table.getByRole('button', { name: 'Export CSV' });
    fireEvent.click(button);
    expect(save).toHaveBeenCalledOnce();
    const [filename, csv, mime] = save.mock.calls[0]!;
    expect([filename, mime]).toEqual(['observations.csv', 'text/csv']);
    const rows = csv.trimEnd().split('\r\n');
    expect(rows[0]).toMatch(/^\uFEFFstation,/);
    expect(rows.slice(1).map(row => row.split(',')[10])).toEqual(Array.from({ length: 15 }, (_, i) => String(i)));
    edit(view, '');
    expect(button).toBeDisabled();
  } finally { save.mockRestore(); }
});

it('switches table, chart, map and CSV units together while leaving the source alone', async () => {
  const save = vi.spyOn(await import('./downloadText'), 'downloadText').mockImplementation(() => {});
  try {
    render(<ShefEditor />);
    const view = editor();
    const src = '.E X4170835 20260715 Z DH12/TA/DIH1/32.0/DUS/20.00E';
    edit(view, src);
    const mode = screen.getByRole('combobox', { name: 'Observation units' });
    expect(mode).toHaveValue('reported');
    fireEvent.change(mode, { target: { value: 'metric' } });
    expect(screen.getByRole('button', { name: /Air temperature \(TA\) · 0 °C/ })).toBeVisible();
    expect(within(screen.getByRole('region', { name: 'Station map' })).getByText('Air temperature · 20.00 °C')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Select .* · 20\.00 °C · Qualifier E in source/ }));
    expect(selection(view)).toBe('20.00E');
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(save).toHaveBeenLastCalledWith('observations-metric.csv', expect.stringContaining(',20.00,°C,E,'), 'text/csv');
    fireEvent.change(mode, { target: { value: 'customary' } });
    expect(screen.getByRole('button', { name: /Air temperature \(TA\) · 68 °F/ })).toBeVisible();
    expect(within(screen.getByRole('region', { name: 'Station map' })).getByText('Air temperature · 68 °F')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Select .* · 68 °F · Qualifier E in source/ }));
    expect(selection(view)).toBe('20.00E');
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(save).toHaveBeenLastCalledWith('observations-customary.csv', expect.stringContaining(',68,°F,E,'), 'text/csv');
    fireEvent.click(screen.getByRole('button', { name: 'Download .shef' }));
    expect(save).toHaveBeenLastCalledWith('observations.shef', src, 'text/plain');
    fireEvent.change(mode, { target: { value: 'reported' } });
    expect(screen.getByRole('button', { name: /Air temperature \(TA\) · 32.0 °F/ })).toBeVisible();
    expect(view.state.doc.toString()).toBe(src);
  } finally { save.mockRestore(); }
});
