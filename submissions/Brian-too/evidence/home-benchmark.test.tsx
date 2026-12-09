import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Index from '../pages/Index';
import { getDatabase } from '../data/appDatabase';

vi.mock('@/contexts/AuthContext', () => ({useAuth: () => ({auth: {role: 'student'}})}));
vi.mock('@/contexts/FollowContext', () => ({useFollow: () => ({followedOrgIds: []})}));
vi.mock('@/contexts/ThemeContext', () => ({useTheme: () => ({theme: 'light'})}));
vi.mock('@/components/WeeklyDigest', () => ({default: () => null}));
vi.mock('@/components/CategoryFilter', () => ({default: () => null}));
vi.mock('@/components/BottomNav', () => ({default: () => null}));
vi.mock('@/components/EventCard', () => ({default: ({event}) => <p>{event.title}</p>}));

it('counts catalog reads on cold home mounts', async () => {
  const counts = [];
  for (let i=0; i<10; i++) {
    localStorage.clear();
    const title = getDatabase().events[0].title;
    const get = vi.spyOn(Storage.prototype,'getItem');
    const client = new QueryClient();
    const ui = render(<MemoryRouter><QueryClientProvider client={client}><Index/></QueryClientProvider></MemoryRouter>);
    await waitFor(()=>expect(ui.getByText(title)).toBeTruthy());
    counts.push(get.mock.calls.filter(([key])=>key==='flyer_db_v1').length);
    get.mockRestore();
    cleanup();
    client.clear();
  }
  console.log('Catalog reads:', counts.join(', '));
});
