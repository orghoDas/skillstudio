export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="shell auth-page"><div className="auth-panel">{children}</div></div>;
}
