import nodemailer from "nodemailer";

function createTransporter() {
  const { MAIL_HOST, MAIL_PORT, MAIL_USER, MAIL_PASSWORD, MAIL_FROM } = process.env;
  if (!MAIL_HOST || !MAIL_PORT || !MAIL_FROM) {
    throw new Error("Email delivery is not configured. Set MAIL_HOST, MAIL_PORT, and MAIL_FROM.");
  }
  if (Boolean(MAIL_USER) !== Boolean(MAIL_PASSWORD)) {
    throw new Error("Set both MAIL_USER and MAIL_PASSWORD, or leave both blank for unauthenticated SMTP.");
  }

  const transporter = nodemailer.createTransport({
    host: MAIL_HOST,
    port: Number(MAIL_PORT),
    secure: Number(MAIL_PORT) === 465,
    requireTLS: process.env.MAIL_REQUIRE_TLS === "true",
    ...(MAIL_USER && MAIL_PASSWORD
      ? { auth: { user: MAIL_USER, pass: MAIL_PASSWORD } }
      : {}),
  });
  return transporter;
}

const messages = {
  en: {
    verification: {
      subject: "Your LabCheck verification code",
      prompt: "Your LabCheck email verification code is",
    },
    reset: {
      subject: "Your LabCheck password reset code",
      prompt: "Your LabCheck password reset code is",
    },
    expiry: "This code expires in 15 minutes. If you did not request it, you can ignore this email.",
    text: (prompt, code) => `${prompt} ${code}. It expires in 15 minutes.`,
  },
  hy: {
    verification: {
      subject: "LabCheck-ի հաստատման կոդը",
      prompt: "LabCheck-ի ձեր էլ․ փոստի հաստատման կոդը՝",
    },
    reset: {
      subject: "LabCheck-ի գաղտնաբառի վերականգնման կոդը",
      prompt: "LabCheck-ի ձեր գաղտնաբառի վերականգնման կոդը՝",
    },
    expiry: "Կոդը վավեր է 15 րոպե։ Եթե այն չեք խնդրել, կարող եք անտեսել այս նամակը։",
    text: (prompt, code) => `${prompt} ${code}։ Կոդը վավեր է 15 րոպե։`,
  },
};

async function sendCode(email, code, language, kind) {
  const locale = language === "hy" ? "hy" : "en";
  const message = messages[locale];
  const { subject, prompt } = message[kind];
  const transporter = createTransporter();
  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to: email,
    subject,
    text: message.text(prompt, code),
    html: `<div lang="${locale}"><p>${prompt}${locale === "en" ? ":" : ""}</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${code}</p><p>${message.expiry}</p></div>`,
  });
}

export function sendVerificationCode(email, code, language) {
  return sendCode(email, code, language, "verification");
}

export function sendPasswordResetCode(email, code, language) {
  return sendCode(email, code, language, "reset");
}
