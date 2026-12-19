import type { ButtonHTMLAttributes, ReactNode } from 'react';

/**
 * Padrão único de UI do Silicon Age.
 * Preto/vermelho, uma fonte, um raio, um espaçamento, dois botões:
 * primário (vermelho) e secundário (preto). Títulos e frases essenciais.
 */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary';
  children: ReactNode;
};

export function SaButton({ variant = 'secondary', className = '', children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={`sa-btn ${variant === 'primary' ? 'sa-btn-primary' : 'sa-btn-secondary'} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function SaPanel({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`sa-panel sa-radius p-5 text-stone-100 ${className}`}>{children}</div>;
}

export function SaTitle({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <h2 className={`sa-title ${className}`}>{children}</h2>;
}
