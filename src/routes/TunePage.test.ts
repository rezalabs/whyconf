import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import TunePage from './TunePage.svelte';

const open = (search: string) => {
  window.history.replaceState({}, '', `/${search}`);
  render(TunePage);
};

const listing = () => document.querySelector('.listing')?.textContent ?? '';

describe('Tune page', () => {
  beforeEach(() => window.history.replaceState({}, '', '/'));
  afterEach(cleanup);

  it('shows a configuration on the first visit', () => {
    open('');
    expect(listing()).toContain('shared_buffers = 4GB');
    expect(listing()).not.toContain('io_uring');
  });

  it('applies an example and writes it to the URL', async () => {
    open('');
    await fireEvent.click(screen.getByRole('button', { name: 'a small web server' }));
    expect(listing()).toContain('shared_buffers = 2GB');
    await waitFor(() => expect(window.location.search).toContain('ram=8'));
  });

  it('restores a complete configuration from the URL', () => {
    open('?version=16&os=windows&workload=dw&ram=32&cpus=8&connections=100&storage=nvme');
    expect(listing()).toContain('shared_buffers = 8GB');
    expect(listing()).toContain('max_connections = 100');
  });

  it('explains an invalid value that arrived in a link', () => {
    open('?ram=8&connections=5');
    expect(screen.getByText('Use between 20 and 260,000.')).toBeTruthy();
    expect(screen.getByText(/Correct the marked field/)).toBeTruthy();
  });

  it('reads a unit typed into the memory field', async () => {
    open('');
    const field = screen.getByLabelText('Memory');
    await fireEvent.input(field, { target: { value: '2tb' } });
    await fireEvent.change(field);
    expect(listing()).toContain('shared_buffers = 512GB');
  });

  it('compares with pasted settings and can leave out matching ones', async () => {
    open('?ram=16&cpus=4');
    await fireEvent.click(screen.getByRole('button', { name: 'Compare with my server' }));
    await fireEvent.input(screen.getByLabelText(/Paste the output/), {
      target: { value: 'server_version = 16.4\nshared_buffers = 4GB\nwork_mem = 4MB' },
    });
    expect(screen.getByText(/1 of 2 settings would change/)).toBeTruthy();
    await fireEvent.click(screen.getByLabelText('Leave out settings I already have'));
    expect(listing()).not.toContain('shared_buffers = 4GB');
    await fireEvent.click(screen.getByRole('button', { name: 'Switch to 16' }));
    expect(
      screen.getByText(/in the PostgreSQL 16 manual/, {
        selector: 'a[href*="WORK-MEM"][href*="/16/"]:not([href*="MAINTENANCE"])',
      }),
    ).toBeTruthy();
  });
});
