// Sends emails (used for the 2-step sign-in code). Owner: Yasasmi.
//
// Real emails need SMTP details in server/.env (see .env.example).
// Without them the server runs in "console mode": the email is printed in the server
// terminal instead, so every member can still sign in as staff on their own laptop.
// Console mode is refused when NODE_ENV=production, so a real deployment can never
// "send" codes to a terminal by accident.
import "dotenv/config";
import nodemailer from "nodemailer";

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;

  const port = Number(SMTP_PORT || 587);
  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465, // 465 = encrypted from the start; 587 upgrades with STARTTLS
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  return transporter;
}

export function emailIsConfigured() {
  return getTransporter() !== null;
}

// Sends one plain-text email. Returns "email" or "console" (where it went).
// Throws an Error with .status = 503 when it cannot be sent.
export async function sendMail({ to, subject, text }) {
  const mailer = getTransporter();

  if (!mailer) {
    if (process.env.NODE_ENV === "production") {
      const error = new Error("Email is not set up on the server.");
      error.status = 503;
      throw error;
    }
    console.log("\n==== EMAIL (console mode: no SMTP set in server/.env) ====");
    console.log(`To:      ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(text);
    console.log("==========================================================\n");
    return "console";
  }

  try {
    await mailer.sendMail({
      from: process.env.MAIL_FROM || `PCI Colombo <${process.env.SMTP_USER}>`,
      to,
      subject,
      text,
    });
    return "email";
  } catch (cause) {
    console.error("Email sending failed:", cause.message);
    const error = new Error("Could not send the email. Please try again.");
    error.status = 502;
    throw error;
  }
}
