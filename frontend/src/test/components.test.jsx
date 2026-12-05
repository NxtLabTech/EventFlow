import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import EventForm from '../components/EventForm.jsx';
import RegistrationForm from '../components/RegistrationForm.jsx';
import EventCard from '../components/EventCard.jsx';
import EventsList from '../pages/EventsList.jsx';
import EventDetails from '../pages/EventDetails.jsx';
import CreateEvent from '../pages/CreateEvent.jsx';
import EditEvent from '../pages/EditEvent.jsx';

function mockFetch(status, body) {
  globalThis.fetch = vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });
}

afterEach(() => vi.restoreAllMocks());

describe('EventForm', () => {
  test('shows validation errors and does not submit an empty form', async () => {
    const onSubmit = vi.fn();
    render(<EventForm onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole('button', { name: /save event/i }));
    expect(screen.getByText('Title is required')).toBeInTheDocument();
    expect(screen.getByText('Date is required')).toBeInTheDocument();
    expect(screen.getByText('Capacity must be a positive whole number')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('submits cleaned values when valid', async () => {
    const onSubmit = vi.fn().mockResolvedValue();
    render(<EventForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText('Title'), '  Demo Day ');
    await userEvent.type(screen.getByLabelText('Description'), '  Hands-on workshop  ');
    await userEvent.type(screen.getByLabelText('Date'), '2099-01-15');
    await userEvent.type(screen.getByLabelText('Time'), '10:00');
    await userEvent.type(screen.getByLabelText('Location'), 'Online');
    await userEvent.type(screen.getByLabelText('Organizer'), 'Team');
    await userEvent.type(screen.getByLabelText('Capacity'), '25');
    await userEvent.click(screen.getByRole('button', { name: /save event/i }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Demo Day',
        description: 'Hands-on workshop',
        date: '2099-01-15',
        capacity: 25,
      })
    );
  });

  test('validates description max length of 2000 characters', async () => {
    const onSubmit = vi.fn();
    render(<EventForm onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'a'.repeat(2001) } });
    await userEvent.click(screen.getByRole('button', { name: /save event/i }));
    expect(screen.getByText('Description must be at most 2000 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('handles editing an existing event without a description field', async () => {
    const onSubmit = vi.fn().mockResolvedValue();
    render(
      <EventForm
        initialValues={{
          title: 'Legacy Event',
          description: null,
          date: '2099-01-15T00:00:00.000Z',
          time: '10:00',
          location: 'Online',
          organizer: 'Team',
          capacity: 20,
        }}
        onSubmit={onSubmit}
      />
    );
    expect(screen.getByLabelText('Description')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: /save event/i }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ description: '' }));
  });
});

describe('RegistrationForm', () => {
  test('rejects an invalid email without calling the API', async () => {
    mockFetch(201, {});
    render(<RegistrationForm eventId="abc" />);
    await userEvent.type(screen.getByLabelText('Name'), 'Asha');
    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email');
    await userEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  test('shows success message after registering', async () => {
    mockFetch(201, { _id: '1' });
    const onRegistered = vi.fn();
    render(<RegistrationForm eventId="abc" onRegistered={onRegistered} />);
    await userEvent.type(screen.getByLabelText('Name'), 'Asha');
    await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(await screen.findByText('Registration successful!')).toBeInTheDocument();
    expect(onRegistered).toHaveBeenCalled();
  });

  test('shows the server error for a duplicate registration', async () => {
    mockFetch(409, { error: 'This email is already registered for this event' });
    render(<RegistrationForm eventId="abc" />);
    await userEvent.type(screen.getByLabelText('Name'), 'Asha');
    await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already registered');
  });
});

describe('EventsList', () => {
  test('shows the empty state when there are no events', async () => {
    mockFetch(200, []);
    render(<MemoryRouter><EventsList /></MemoryRouter>);
    expect(await screen.findByText('No events yet')).toBeInTheDocument();
  });

  test('shows an error state when the API fails', async () => {
    mockFetch(500, { error: 'Internal server error' });
    render(<MemoryRouter><EventsList /></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Internal server error'));
  });

  test('renders event cards', async () => {
    mockFetch(200, [
      { _id: '1', title: 'Node Meetup', date: '2099-01-15T00:00:00.000Z', time: '18:30', location: 'Hyderabad', organizer: 'Org', capacity: 10 },
    ]);
    render(<MemoryRouter><EventsList /></MemoryRouter>);
    expect(await screen.findByText('Node Meetup')).toBeInTheDocument();
  });
});

describe('EventCard', () => {
  test('links to the event details page', () => {
    const event = { _id: 'xyz', title: 'T', date: '2099-01-15T00:00:00.000Z', time: '09:00', location: 'L', organizer: 'O', capacity: 5 };
    render(<MemoryRouter><EventCard event={event} /></MemoryRouter>);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/events/xyz');
  });
});

describe('EventDetails', () => {
  const event = { _id: 'e1', title: 'Node Meetup', description: '', date: '2099-01-15T00:00:00.000Z', time: '18:30', location: 'L', organizer: 'O', capacity: 5, registrationCount: 0 };

  function renderDetails() {
    render(
      <MemoryRouter initialEntries={['/events/e1']}>
        <Routes><Route path='/events/:id' element={<EventDetails />} /></Routes>
      </MemoryRouter>
    );
  }

  test('shows the not-found state for an unknown event', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({ error: 'Event not found' }) });
    renderDetails();
    expect(await screen.findByText('Event not found')).toBeInTheDocument();
  });

  test('keeps the success message after registering (page refreshes in the background)', async () => {
    let registered = false;
    globalThis.fetch = vi.fn(async (url, opts) => {
      await new Promise((r) => setTimeout(r, 30)); // real network latency makes a loading state visible
      const ok = (body, status = 200) => ({ ok: true, status, json: async () => body });
      if (opts?.method === 'POST') { registered = true; return ok({ _id: 'r1' }, 201); }
      if (url.endsWith('/registrations')) return ok(registered ? [{ _id: 'r1', name: 'Asha', email: 'asha@example.com', registeredAt: '2026-01-01T00:00:00Z' }] : []);
      return ok({ ...event, registrationCount: registered ? 1 : 0 });
    });
    renderDetails();
    await userEvent.type(await screen.findByLabelText('Name'), 'Asha');
    await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(await screen.findByText('Registration successful!')).toBeInTheDocument();
    expect(await screen.findByText('asha@example.com')).toBeInTheDocument();
    expect(screen.getByText('Registration successful!')).toBeInTheDocument();
  });

  test('displays the event description clearly when provided', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      const ok = (body) => ({ ok: true, status: 200, json: async () => body });
      if (url.endsWith('/registrations')) return ok([]);
      return ok({ ...event, description: 'First line\nSecond line' });
    });
    renderDetails();
    expect(await screen.findByText(/First line/)).toHaveTextContent('First line Second line');
    expect(screen.queryByText('No description provided.')).not.toBeInTheDocument();
  });

  test('gracefully handles existing events without a description', async () => {
    const legacyEvent = { ...event };
    delete legacyEvent.description;
    globalThis.fetch = vi.fn(async (url) => {
      const ok = (body) => ({ ok: true, status: 200, json: async () => body });
      if (url.endsWith('/registrations')) return ok([]);
      return ok(legacyEvent);
    });
    renderDetails();
    expect(await screen.findByText('No description provided.')).toBeInTheDocument();
    expect(screen.queryByText(/undefined/i)).not.toBeInTheDocument();
  });
});

describe('CreateEvent', () => {
  test('creates an event with an optional description and navigates to details', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ _id: 'e-new', title: 'Workshop' }),
    });
    render(
      <MemoryRouter initialEntries={['/events/new']}>
        <Routes>
          <Route path="/events/new" element={<CreateEvent />} />
          <Route path="/events/:id" element={<div>Event detail route</div>} />
        </Routes>
      </MemoryRouter>
    );

    await userEvent.type(screen.getByLabelText('Title'), 'Workshop');
    await userEvent.type(screen.getByLabelText('Description'), 'Bring a laptop');
    await userEvent.type(screen.getByLabelText('Date'), '2099-02-10');
    await userEvent.type(screen.getByLabelText('Time'), '14:00');
    await userEvent.type(screen.getByLabelText('Location'), 'Room 101');
    await userEvent.type(screen.getByLabelText('Organizer'), 'NxtLab');
    await userEvent.type(screen.getByLabelText('Capacity'), '30');
    await userEvent.click(screen.getByRole('button', { name: /create event/i }));

    expect(await screen.findByText('Event detail route')).toBeInTheDocument();
    const [, reqInit] = globalThis.fetch.mock.calls[0];
    expect(JSON.parse(reqInit.body)).toMatchObject({
      title: 'Workshop',
      description: 'Bring a laptop',
    });
  });
});

describe('EditEvent', () => {
  const existing = {
    _id: 'e1',
    title: 'Node Meetup',
    description: 'Initial notes',
    date: '2099-01-15T00:00:00.000Z',
    time: '18:30',
    location: 'Hyderabad',
    organizer: 'Org',
    capacity: 25,
  };

  function renderEdit() {
    render(
      <MemoryRouter initialEntries={['/events/e1/edit']}>
        <Routes>
          <Route path="/events/:id/edit" element={<EditEvent />} />
          <Route path="/events/:id" element={<div>Updated event route</div>} />
        </Routes>
      </MemoryRouter>
    );
  }

  test('pre-populates and updates the event description', async () => {
    globalThis.fetch = vi.fn(async (_url, opts) => ({
      ok: true,
      status: 200,
      json: async () => (opts?.method === 'PUT' ? { ...existing, description: 'Updated notes' } : existing),
    }));

    renderEdit();
    const descriptionInput = await screen.findByLabelText('Description');
    expect(descriptionInput).toHaveValue('Initial notes');
    await userEvent.clear(descriptionInput);
    await userEvent.type(descriptionInput, 'Updated notes');
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByText('Updated event route')).toBeInTheDocument();
    const putCall = globalThis.fetch.mock.calls.find(([, opts]) => opts?.method === 'PUT');
    expect(JSON.parse(putCall[1].body)).toMatchObject({ description: 'Updated notes' });
  });

  test('allows adding a description to an existing event that has none', async () => {
    const legacy = { ...existing };
    delete legacy.description;
    globalThis.fetch = vi.fn(async (_url, opts) => ({
      ok: true,
      status: 200,
      json: async () => (opts?.method === 'PUT' ? { ...legacy, description: 'Added later' } : legacy),
    }));

    renderEdit();
    const descriptionInput = await screen.findByLabelText('Description');
    expect(descriptionInput).toHaveValue('');
    await userEvent.type(descriptionInput, 'Added later');
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByText('Updated event route')).toBeInTheDocument();
    const putCall = globalThis.fetch.mock.calls.find(([, opts]) => opts?.method === 'PUT');
    expect(JSON.parse(putCall[1].body)).toMatchObject({ description: 'Added later' });
  });
});
