import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen flex items-center justify-center p-6"
          style={{ background: 'var(--page)', color: 'var(--text-primary)' }}
        >
          <div className="pt-card p-6 max-w-md w-full space-y-4">
            <p className="pt-label" style={{ color: 'var(--danger)' }}>
              VM://SYSTEM.ERROR
            </p>
            <h1 className="text-lg font-bold uppercase">SOMETHING WENT WRONG</h1>
            <p className="text-[12.5px]" style={{ color: 'var(--secondary)' }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="pt-btn pt-btn-primary"
            >
              RELOAD APP
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
