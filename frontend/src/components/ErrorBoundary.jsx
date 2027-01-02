
import { Component } from 'react';
import { Link } from 'react-router-dom';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);

    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Error caught by ErrorBoundary:', error, errorInfo);
  }

  componentDidUpdate(prevProps) {
    // Reset the error when the route changes.
    if (
      this.state.hasError &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({
        hasError: false,
        error: null,
      });
    }
  }

  handleRetry = () => {
    this.setState({
      hasError: false,
      error: null,
    });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-white p-8 text-center"
        >
          <h1 className="text-xl font-semibold text-slate-800">
            Something went wrong
          </h1>

          <p className="mt-2 text-sm text-slate-600">
            Sorry, something unexpected happened. Please try again.
          </p>

          {import.meta.env.DEV && this.state.error && (
            <pre className="mt-4 overflow-auto rounded bg-slate-100 p-3 text-left text-xs text-red-700">
              {this.state.error.stack || this.state.error.message}
            </pre>
          )}

          <div className="mt-5 flex justify-center gap-4">
            <button
              type="button"
              onClick={this.handleRetry}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Try Again
            </button>

            <Link
              to="/events"
              className="rounded-md px-4 py-2 text-sm font-medium text-indigo-600 underline"
            >
              Go to Events
            </Link>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
