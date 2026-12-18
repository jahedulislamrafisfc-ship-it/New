import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './components/AuthProvider.tsx';
import './index.css';

interface BoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { hasError: true, message: error.message || 'অপ্রত্যাশিত সমস্যা হয়েছে।' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full min-h-screen w-full flex-col items-center justify-center bg-[#fff5f2] p-6 text-center text-[#2c1621]">
          <div className="mb-3 text-4xl" aria-hidden="true">
            💔
          </div>
          <h1 className="text-xl font-bold">পৃষ্ঠাটি লোড করতে সমস্যা হয়েছে</h1>
          <p className="mt-2 max-w-md text-sm text-[#6f4c5c]">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center rounded-full bg-[#cf4370] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#be3662]"
          >
            আবার রিলোড করুন
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <AuthProvider>
      <App />
    </AuthProvider>
  </AppErrorBoundary>,
);
