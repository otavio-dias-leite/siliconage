import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Erro inesperado no motor gráfico ou nuvem.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Silicon Age ErrorBoundary caught:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#09060e] text-[#f3ecfc] flex items-center justify-center p-6">
          <div className="gothic-frame max-w-md w-full p-6 text-center space-y-4">
            <h1 className="font-gothic text-xl font-bold text-[#f87171]">
              Falha no Núcleo do Silício
            </h1>
            <p className="text-sm text-[#c7b9de] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="gothic-slot-active bg-[#8f182a] px-5 py-2.5 font-gothic text-sm font-bold text-white cursor-pointer"
            >
              Recarregar Jogo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
