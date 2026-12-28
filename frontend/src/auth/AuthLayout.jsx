import { Eye, EyeSlash } from "@phosphor-icons/react";

import "./login.css";

/** Frame of every page shown before signing in: UIT brand on one side, the form on the other. */
export function AuthLayout({ children }) {
  return <main className="auth-screen">
    <section className="auth-intro">
      <div className="auth-brand">
        <img src="/images/uit-mark-official.png" alt="Logo Trường Đại học Công nghệ Thông tin" />
        <div><strong>UIT Career Hub</strong><span>Trường Đại học Công nghệ Thông tin</span></div>
      </div>
      <div className="auth-art">
        <p>Việc làm và thực tập cho sinh viên UIT</p>
        <img src="/images/login-career-journey.webp" width="1050" height="990" alt="" loading="lazy" />
      </div>
    </section>
    <section className="auth-panel">{children}</section>
  </main>;
}

export function PasswordInput({ visible, onToggle, ...props }) {
  return <div className="auth-password"><input type={visible ? "text" : "password"} required {...props} /><button type="button" onClick={onToggle} aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={visible}>{visible ? <EyeSlash size={20} /> : <Eye size={20} />}</button></div>;
}
