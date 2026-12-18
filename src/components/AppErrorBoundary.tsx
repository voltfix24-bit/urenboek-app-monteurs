import React, { Component, type ReactNode } from 'react';
import {
  clearAppCachesAndReload,
  formatErrorSummary,
  tryAutoRecoverChunkError,
} from '@/lib/chunkRecovery';
import { MonteurFoutScherm } from '@/components/monteur/MonteurShell';

/** Monteurschermen en het inlogscherm zetten de ondergrond donker; het foutscherm volgt dat. */
const isDonker = () => typeof document !== 'undefined' && document.body.classList.contains('monteur-dark');

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class AppErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[TerreVolt] App error:', error);
    console.error('[TerreVolt] Component stack:', info.componentStack);
    tryAutoRecoverChunkError(error);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    void clearAppCachesAndReload('/');
  };

  render() {
    if (this.state.hasError) {
      const summary = formatErrorSummary(this.state.error);
      if (isDonker()) {
        return (
          <MonteurFoutScherm volledig tekst="Werkboek liep vast. Wat je al had opgeslagen blijft bewaard. Laad de pagina opnieuw."
            details={<>{import.meta.env.DEV && this.state.error && <span className="block" style={{ color: '#FF9C9C' }}>{this.state.error.message}</span>}{summary && <span>{summary} · v{__APP_VERSION__}</span>}</>}
            acties={[
              { label: 'Opnieuw laden', onClick: this.handleReset, primair: true },
              { label: 'Toch doorgaan', onClick: () => this.setState({ hasError: false, error: null }) },
            ]} />
        );
      }
      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 32,
          background: 'hsl(var(--background))',
          color: 'hsl(var(--foreground))',
          fontFamily: 'DM Sans, system-ui, sans-serif',
        }}>
          <div style={{ fontSize: 56, marginBottom: 16 }}>⚡</div>
          <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
            Er ging iets mis
          </h1>
          <p style={{
            fontSize: 14,
            opacity: 0.7,
            textAlign: 'center',
            maxWidth: 320,
            lineHeight: 1.5,
            marginBottom: 24,
          }}>
            Werkboek liep vast. Wat je al had opgeslagen blijft bewaard. Laad de pagina opnieuw.
          </p>
          {import.meta.env.DEV && this.state.error && (
            <pre style={{
              fontSize: 11,
              padding: 12,
              borderRadius: 8,
              background: 'hsl(var(--muted))',
              color: 'hsl(var(--destructive))',
              maxWidth: '90vw',
              overflow: 'auto',
              marginBottom: 24,
            }}>
              {this.state.error.message}
            </pre>
          )}
          <button
            onClick={this.handleReset}
            style={{
              padding: '12px 28px',
              borderRadius: 12,
              background: 'hsl(var(--primary))',
              color: 'hsl(var(--primary-foreground))',
              border: 'none',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
              marginBottom: 12,
            }}
          >
            Opnieuw laden
          </button>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            style={{
              fontSize: 12,
              color: 'hsl(var(--muted-foreground))',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            Toch doorgaan
          </button>
          {summary && (
            <p style={{
              marginTop: 24,
              fontSize: 11,
              opacity: 0.45,
              textAlign: 'center',
              maxWidth: 320,
              wordBreak: 'break-word',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            }}>
              {summary} · v{__APP_VERSION__}
            </p>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}

export class RouteErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error) {
    console.error('[TerreVolt] Route error:', error);
    tryAutoRecoverChunkError(error);
  }

  render() {
    if (this.state.hasError) {
      const summary = formatErrorSummary(this.state.error);
      if (isDonker()) {
        return (
          <MonteurFoutScherm tekst="Deze pagina kon niet worden geladen. Probeer het opnieuw of ververs Werkboek."
            details={summary ? <span>{summary} · v{__APP_VERSION__}</span> : undefined}
            acties={[
              { label: 'Opnieuw proberen', onClick: () => this.setState({ hasError: false, error: null }), primair: true },
              { label: 'Werkboek verversen', onClick: () => { void clearAppCachesAndReload('/'); } },
            ]} />
        );
      }
      return (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 48,
          textAlign: 'center',
          fontFamily: 'DM Sans, system-ui, sans-serif',
          color: 'hsl(var(--foreground))',
        }}>
          <p style={{ fontSize: 14, opacity: 0.7 }}>
            Deze pagina kon niet worden geladen. Probeer het opnieuw of ververs Werkboek.
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
              style={{
                padding: '8px 16px',
                borderRadius: 10,
                background: 'var(--accent-dark)',
                border: '1px solid var(--planning-border-soft)',
                color: 'hsl(var(--accent-foreground))',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Opnieuw proberen
            </button>
            <button
              onClick={() => { void clearAppCachesAndReload('/'); }}
              style={{
                padding: '8px 16px',
                borderRadius: 10,
                background: 'transparent',
                border: '1px solid var(--planning-border-soft)',
                color: 'hsl(var(--foreground))',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Werkboek verversen
            </button>
          </div>
          {summary && (
            <p style={{
              marginTop: 16,
              fontSize: 11,
              opacity: 0.45,
              maxWidth: 320,
              wordBreak: 'break-word',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            }}>
              {summary} · v{__APP_VERSION__}
            </p>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}
