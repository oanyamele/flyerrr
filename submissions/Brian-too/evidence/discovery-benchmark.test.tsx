import { render, fireEvent, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { it, vi } from 'vitest';
import Explore from '../pages/Explore';
import { getDatabase } from '../data/appDatabase';

vi.mock('@/components/BottomNav', () => ({default: () => null}));

it('measures discovery of ten persisted titles absent from the seed catalog', async () => {
  localStorage.clear();
  const db = getDatabase();
  const events = Array.from({length:10}, (_, i) => ({
    ...db.events[0], id: 'fixture-' + i, title: 'Campus discovery fixture ' + i
  }));
  localStorage.setItem('flyer_db_v1', JSON.stringify({...db, events: [...events, ...db.events]}));
  const client = new QueryClient();
  const ui = render(<MemoryRouter><QueryClientProvider client={client}><Explore/></QueryClientProvider></MemoryRouter>);
  await ui.findByText('Trending Now');
  let found = 0;
  for (const event of events) {
    fireEvent.change(ui.getByRole('searchbox'), {target:{value:event.title}});
    if (ui.queryByText(event.title)) found++;
  }
  console.log('Persisted titles discovered:', found, '/', events.length);
  cleanup();
  client.clear();
});
