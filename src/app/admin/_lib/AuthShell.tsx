import { Logo } from "@/components/site/Logo";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell" style={{ maxWidth: 560 }}>
      <header className="topbar">
        <Logo tag="Admin" />
      </header>
      <main className="loginwrap" id="main">
        <div className="card">{children}</div>
      </main>
    </div>
  );
}
