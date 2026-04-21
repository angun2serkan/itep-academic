let resendClient = null;

async function getResend() {
  if (!process.env.RESEND_API_KEY) return null;
  if (resendClient) return resendClient;
  const { Resend } = await import('resend');
  resendClient = new Resend(process.env.RESEND_API_KEY);
  return resendClient;
}

const FROM_ADDRESS = process.env.EMAIL_FROM || 'iTEP Speaking <onboarding@resend.dev>';

export async function sendVerificationEmail(to, verifyUrl) {
  const subject = 'Verify your email — iTEP Speaking';
  const html = `
    <div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#0f172a;">
      <h1 style="font-size:20px;margin:0 0 16px;">Verify your email</h1>
      <p style="font-size:14px;line-height:1.6;color:#334155;margin:0 0 20px;">
        Thanks for signing up. Click the button below to verify your email address and unlock 2 free practice sessions.
      </p>
      <p style="margin:0 0 28px;">
        <a href="${verifyUrl}" style="display:inline-block;background:#0ea5e9;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600;font-size:14px;">
          Verify email
        </a>
      </p>
      <p style="font-size:12px;color:#64748b;line-height:1.5;margin:0;">
        Or paste this link in your browser:<br/>
        <span style="word-break:break-all;color:#0ea5e9;">${verifyUrl}</span>
      </p>
      <p style="font-size:12px;color:#94a3b8;margin:24px 0 0;">
        If you didn't create an account, you can safely ignore this email.
      </p>
    </div>
  `;
  const text = `Verify your email: ${verifyUrl}`;
  return send({ to, subject, html, text });
}

async function send({ to, subject, html, text }) {
  const resend = await getResend();
  if (!resend) {
    console.log('\n========== [EMAIL STUB] ==========');
    console.log('To:     ', to);
    console.log('Subject:', subject);
    console.log('Text:   ', text);
    console.log('====================================\n');
    return { ok: true, stub: true };
  }
  try {
    const { data, error } = await resend.emails.send({
      from: FROM_ADDRESS,
      to,
      subject,
      html,
      text,
    });
    if (error) {
      console.error('[email] resend error:', error);
      return { ok: false, error: error.message };
    }
    return { ok: true, id: data?.id };
  } catch (err) {
    console.error('[email] send failed:', err);
    return { ok: false, error: err.message };
  }
}
