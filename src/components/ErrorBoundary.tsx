import React from 'react';
import { DoodleCloudRain } from './DoodleIcons';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="pastel-paper-bg flex min-h-screen items-center justify-center p-6 text-[#4E3629] dark:text-[#FDF3E7]">
          <div className="w-full max-w-md rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-8 text-center shadow-[0_10px_32px_-12px_rgba(170,105,91,0.2)] dark:border-[#523E33] dark:bg-[#2E231D]">
            <DoodleCloudRain className="mx-auto mb-3 h-16 w-20" />
            <h1 className="text-lg font-extrabold">Ôi, có chút sự cố hiển thị</h1>
            <p className="mt-2 text-xs leading-relaxed text-[#735343] dark:text-[#D8BFA9]">
              Dữ liệu học tập của bạn vẫn an toàn. Hãy tải lại trang để tiếp tục nhé.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-full bg-[#DD5A28] px-6 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#C74B1C] dark:bg-[#FFB76D] dark:text-[#2E1E14] dark:hover:bg-[#FFC785]"
            >
              Tải lại minhann
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
