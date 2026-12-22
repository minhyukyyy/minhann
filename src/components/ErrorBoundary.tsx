import React from 'react';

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
        <div className="flex min-h-screen items-center justify-center bg-[#F8F9FB] p-6 text-[#111827] dark:bg-[#0B0F17] dark:text-[#F3F4F6]">
          <div className="w-full max-w-md rounded-xl border border-[#E2E6EC] bg-[#FFFFFF] p-6 text-center shadow-sm dark:border-[#243044] dark:bg-[#131A26]">
            <h1 className="text-lg font-bold">Đã có sự cố hiển thị</h1>
            <p className="mt-2 text-xs leading-relaxed text-[#525B6B] dark:text-[#94A3B8]">
              Dữ liệu học tập của bạn vẫn an toàn. Hãy tải lại trang để tiếp tục.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-[#1E3A8A] px-5 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8]"
            >
              Tải lại ứng dụng
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
