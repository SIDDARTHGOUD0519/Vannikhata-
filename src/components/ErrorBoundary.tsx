import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

interface State {
  hasError: boolean;
  message: string;
}

function ErrorFallback({ message }: { message: string }) {
  const { t } = useI18n();
  let friendly = message;
  try {
    const parsed = JSON.parse(message) as { error?: string; operationType?: string; path?: string };
    if (parsed.error) {
      friendly = `${parsed.error}${parsed.path ? ` (${parsed.operationType ?? 'op'} on ${parsed.path})` : ''}`;
    }
  } catch {
    // plain message
  }

  return (
    <div className="min-h-screen bg-[#0B1120] text-white flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-2xl p-6 text-center shadow-xl">
        <div className="w-12 h-12 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center mx-auto mb-4">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold mb-2">{t('somethingWentWrong')}</h2>
        <p className="text-sm text-slate-300 mb-5 break-words">{friendly}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          {t('reloadApp')}
        </button>
      </div>
    </div>
  );
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  override render() {
    if (this.state.hasError) {
      return <ErrorFallback message={this.state.message} />;
    }
    return this.props.children;
  }
}
