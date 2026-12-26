import { useState } from "react";
import { Buildings, Eye, EyeSlash, GraduationCap, SealCheck, ShieldCheck, SpinnerGap } from "@phosphor-icons/react";

import "./login.css";

const demoAccounts = [
  { label: "Sinh viên", icon: GraduationCap, email: "20521067@student.uit.edu.vn", password: "Student@12345" },
  { label: "UIT Admin", icon: ShieldCheck, email: "admin.career@uit.edu.vn", password: "Admin@12345" },
  { label: "Doanh nghiệp", icon: Buildings, email: "recruiter@vng.example", password: "Company@12345" },
];

const registrationPasswordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).+$/;

export function LoginScreen({ onLogin, onRegister }) {
  const [mode, setMode] = useState("login");
  const [fullName, setFullName] = useState("");
  const [studentCode, setStudentCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const showDemoAccounts = import.meta.env.MODE === "development" && import.meta.env.VITE_SHOW_DEMO_ACCOUNTS !== "false";

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "register") {
        if (!registrationPasswordPattern.test(password)) {
          throw new Error("Mật khẩu phải có chữ thường, chữ hoa và chữ số.");
        }
        if (password !== confirmPassword) {
          throw new Error("Mật khẩu xác nhận chưa khớp.");
        }
        await onRegister({ fullName, studentCode, email, password, acceptedTerms });
      } else {
        await onLogin(email, password);
      }
    } catch (requestError) {
      setError(requestError.message || "Không thể đăng nhập.");
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = () => {
    setMode((current) => current === "login" ? "register" : "login");
    setError("");
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
  };

  const selectDemo = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    setError("");
  };

  const registering = mode === "register";
  const errorMessage = error && <div className="auth-error" role="alert">{error}</div>;

  return (
    <main className="auth-screen">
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

      <section className="auth-panel">
        <form key={mode} className="auth-form" onSubmit={submit}>
          <div className="auth-heading"><h1>{registering ? "Đăng ký sinh viên" : "Đăng nhập"}</h1><p>{registering ? "Dùng email sinh viên UIT của bạn." : "Dành cho sinh viên, doanh nghiệp và bộ phận UIT."}</p></div>
          {!registering && errorMessage}
          {registering && <>
            <div className="auth-field"><label htmlFor="register-name">Họ và tên</label><input id="register-name" value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" minLength={2} maxLength={120} required /></div>
            <div className="auth-field"><label htmlFor="register-student-code">Mã số sinh viên</label><input id="register-student-code" inputMode="numeric" pattern="[0-9]{8,12}" title="Mã số sinh viên gồm 8 đến 12 chữ số" value={studentCode} onChange={(event) => setStudentCode(event.target.value.replace(/\D/g, ""))} autoComplete="off" required /></div>
          </>}
          <div className="auth-field"><label htmlFor="login-email">{registering ? "Email sinh viên" : "Email"}</label><input id="login-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required /></div>
          <div className="auth-field">
            <label htmlFor="login-password">Mật khẩu</label>
            <div className="auth-password"><input id="login-password" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={registering ? "new-password" : "current-password"} minLength={registering ? 8 : undefined} aria-describedby={registering ? "register-password-hint" : undefined} required /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={showPassword}>{showPassword ? <EyeSlash size={20} /> : <Eye size={20} />}</button></div>
            {registering && <small id="register-password-hint">Ít nhất 8 ký tự, có chữ hoa, chữ thường và chữ số.</small>}
          </div>
          {registering && <>
            <div className="auth-field"><label htmlFor="register-password-confirmation">Nhập lại mật khẩu</label><input id="register-password-confirmation" type={showPassword ? "text" : "password"} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} required /></div>
            <label className="auth-terms"><input type="checkbox" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} required /><span>Tôi đồng ý dùng thông tin trên để tạo hồ sơ sinh viên trên UIT Career Hub.</span></label>
            {errorMessage}
          </>}
          <button className="auth-submit" type="submit" disabled={submitting}>{submitting ? <><SpinnerGap className="spin" size={20} />Đang xử lý</> : registering ? "Tạo tài khoản" : "Đăng nhập"}</button>

          <div className="auth-foot">
            <p>{registering ? "Đã có tài khoản?" : "Sinh viên chưa có tài khoản?"}<button type="button" onClick={switchMode}>{registering ? "Đăng nhập" : "Đăng ký"}</button></p>
            {!registering && <small>Doanh nghiệp nhận tài khoản từ UIT.</small>}
          </div>

          {!registering && showDemoAccounts && <div className="auth-demo" role="group" aria-label="Tài khoản demo"><span>Tài khoản demo (chỉ hiện trên máy phát triển)</span>{demoAccounts.map((account) => { const Icon = account.icon; return <button type="button" key={account.label} onClick={() => selectDemo(account)}><Icon size={18} />{account.label}</button>; })}</div>}
        </form>
      </section>
    </main>
  );
}

export function SessionLoadingScreen() {
  return <main className="session-loading"><SealCheck size={42} weight="duotone" /><strong>UIT Career Hub</strong><span><SpinnerGap className="spin" size={20} />Đang kiểm tra phiên đăng nhập...</span></main>;
}
