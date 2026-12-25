import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || '发生了意外错误',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen paper-surface flex items-center justify-center p-6 text-[#3A332C]">
          <div className="max-w-md w-full bg-[#FFFDF9] border border-[#E6DDD0] rounded-2xl p-6 space-y-4">
            <h1 className="font-serif text-lg font-semibold">云端同步遇到了小插曲</h1>
            <p className="text-xs text-[#7A7065] leading-relaxed">
              请稍后重试，或点击下方按钮回到切皂手账继续体验（本地记录不会丢失）。
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="min-h-[44px] w-full rounded-xl bg-[#5B7B6B] text-white text-sm font-medium hover:bg-[#4B685A] transition-colors"
            >
              返回切皂手账
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
