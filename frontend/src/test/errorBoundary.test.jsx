
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import {
  MemoryRouter,
  Link,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import ErrorBoundary from '../components/ErrorBoundary.jsx';

function BrokenPage({ shouldThrow }) {
  if (shouldThrow) {
    throw new Error('Test component crashed');
  }

  return <h1>Page recovered successfully</h1>;
}

function EventsPage() {
  return <h1>Events page loaded</h1>;
}

function TestApp() {
  const location = useLocation();
  const [shouldThrow, setShouldThrow] = useState(true);

  return (
    <>
      <nav aria-label="Main navigation">
        <Link to="/events">Events</Link>
        <Link to="/broken">Broken page</Link>
      </nav>

      {/* This button stays outside ErrorBoundary */}
      <button onClick={() => setShouldThrow(false)}>
        Fix test page
      </button>

      <ErrorBoundary resetKey={location.key}>
        <Routes>
          <Route
            path="/broken"
            element={<BrokenPage shouldThrow={shouldThrow} />}
          />
          <Route path="/events" element={<EventsPage />} />
        </Routes>
      </ErrorBoundary>
    </>
  );
}

function renderTestApp(initialEntry = '/broken') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <TestApp />
    </MemoryRouter>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('ErrorBoundary', () => {
  test('shows a friendly message when a component crashes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderTestApp();

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument();
  });

  test('keeps the navigation visible when a component crashes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderTestApp();

    expect(screen.getByRole('navigation')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Events' })).toBeInTheDocument();
  });

  test('resets the error when navigating to another page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderTestApp();

    await userEvent.click(screen.getByRole('link', { name: 'Events' }));

    expect(await screen.findByText('Events page loaded')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

    test('does not show technical details in production', () => {
    vi.stubEnv('DEV', false);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderTestApp();

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.queryByText(/Test component crashed/)).not.toBeInTheDocument();
  });

  test('recovers when Try Again is clicked', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderTestApp();

    await userEvent.click(
      screen.getByRole('button', { name: 'Fix test page' })
    );

    await userEvent.click(
      screen.getByRole('button', { name: 'Try Again' })
    );

    expect(
      await screen.findByText('Page recovered successfully')
    ).toBeInTheDocument();
  });
});