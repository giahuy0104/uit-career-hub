import { useRef, useState } from "react";
import { Check, SpinnerGap } from "@phosphor-icons/react";

import { AuthLayout, PasswordInput } from "./AuthLayout.jsx";
import { passwordPattern } from "./LoginScreen.jsx";

export function CompanyActivationScreen({ token, activate, onDone }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const form = useRef(null);
  const weak = password.length < 8 || !passwordPattern.test(password);
  const mismatch = confirmation !== password;
  const weakError = submitted && password !== "" && weak;
  // Shown while typing, not on blur: a line appearing on blur moves the form under the next click.
  const mismatchError = confirmation !== "" && mismatch && (submitted || confirmation.length >= password.length);

  const submit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    if (weak || mismatch) return form.current.querySelector(weak ? "#activation-password" : "#activation-confirmation").focus();
    setBusy(true);
    setError("");
    try {
      await activate(token, password);
      setComplete(true);
    } catch (requestError) {
      setError(requestError?.message || "Liên kết kích hoạt không hợp lệ hoặc đã hết hạn.");
    } finally {
      setBusy(false);
    }
  };

  if (complete) return <AuthLayout><div className="auth-form" role="status">
    <span className="auth-done" aria-hidden="true"><Check size={26} /></span>
    <div className="auth-heading"><h1>Tài khoản đã sẵn sàng</h1><p>Đăng nhập bằng email UIT cấp và mật khẩu mới.</p></div>
    <button type="button" className="auth-submit" onClick={onDone}>Đến trang đăng nhập</button>
  </div></AuthLayout>;

  return <AuthLayout><form className="auth-form" ref={form} onSubmit={submit}>
    <div className="auth-heading"><h1>Kích hoạt tài khoản</h1><p>Đặt mật khẩu cho tài khoản doanh nghiệp UIT cấp cho bạn.</p></div>
    <div className="auth-field">
      <label htmlFor="activation-password">Mật khẩu mới</label>
      <PasswordInput id="activation-password" autoComplete="new-password" visible={showPassword} onToggle={() => setShowPassword(!showPassword)} value={password} onChange={(event) => setPassword(event.target.value)} aria-invalid={weakError} aria-describedby="activation-password-hint" />
      <small id="activation-password-hint" className={weakError ? "auth-invalid" : ""}>Ít nhất 8 ký tự, có chữ hoa, chữ thường và chữ số.</small>
    </div>
    <div className="auth-field">
      <label htmlFor="activation-confirmation">Nhập lại mật khẩu</label>
      <input id="activation-confirmation" type={showPassword ? "text" : "password"} autoComplete="new-password" required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} aria-invalid={mismatchError} aria-describedby={mismatchError ? "activation-confirmation-error" : undefined} />
      {mismatchError && <small id="activation-confirmation-error" className="auth-invalid">Mật khẩu nhập lại chưa khớp.</small>}
    </div>
    <label className="auth-terms"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} required /><span>Tôi xác nhận đây là tài khoản được UIT cấp và sẽ giữ kín thông tin đăng nhập.</span></label>
    {error && <div className="auth-error" role="alert">{error}</div>}
    <button className="auth-submit" type="submit" disabled={busy}>{busy ? <><SpinnerGap className="spin" size={20} />Đang xử lý</> : "Kích hoạt tài khoản"}</button>
    <p className="auth-note">Liên kết chỉ dùng được một lần. Hết hạn thì liên hệ UIT để nhận liên kết mới.</p>
  </form></AuthLayout>;
}
