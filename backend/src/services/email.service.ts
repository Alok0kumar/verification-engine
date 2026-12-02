import { Resend } from 'resend';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const resend = new Resend(env.RESEND_API_KEY);

const smtpTransporter =
  env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : env.SMTP_PORT === 465,
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        },
        pool: true,
        maxConnections: 3,
        maxMessages: 100,
      })
    : null;

export interface SendTicketEmailOptions {
  toEmail: string;
  participantName: string;
  eventName: string;
  eventDate: string;
  venue: string;
  pdfBuffer: Buffer;
  registrationId: string;
}

/**
 * Escapes HTML characters to prevent XSS in email bodies.
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Sends participant ticket email with PDF attachment using Resend.
 */
export async function sendTicketEmail(options: SendTicketEmailOptions): Promise<{
  success: boolean;
  messageId?: string;
  error?: string;
}> {
  const safeName = escapeHtml(options.participantName);
  const safeEvent = escapeHtml(options.eventName);
  const safeVenue = escapeHtml(options.venue);
  const safeRegId = escapeHtml(options.registrationId);

  let formattedDate = options.eventDate;
  try {
    const d = new Date(options.eventDate);
    if (!isNaN(d.getTime())) {
      formattedDate = d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata'
      });
    }
  } catch (e) {}
  const safeDate = escapeHtml(formattedDate);

  const subject = `Your Entry Pass for ${options.eventName} - [${options.registrationId}]`;
  const textBody = [
    `Hello ${options.participantName},`,
    ``,
    `Your official entry gate pass for ${options.eventName} (${options.registrationId}) is attached as a PDF.`,
    ``,
    `Date & Time: ${formattedDate}`,
    `Venue: ${options.venue}`,
    ``,
    `Please keep the attached PDF pass ready at the verification gate. Entry is on a first-come, first-served basis.`,
    ``,
    `Best regards,`,
    `E-Cell NIET`
  ].join('\n');

  // 1. Prefer Brevo HTTPS API (works on Railway & all cloud hosts where SMTP ports are blocked)
  if (env.BREVO_API_KEY) {
    try {
      let senderName = 'E-Cell NIET';
      let senderEmail = env.EMAIL_FROM.trim();
      const angleStart = senderEmail.indexOf('<');
      const angleEnd = senderEmail.indexOf('>');
      if (angleStart !== -1 && angleEnd > angleStart) {
        const parsedName = senderEmail.slice(0, angleStart).replace(/^"|"$/g, '').trim();
        if (parsedName) senderName = parsedName;
        senderEmail = senderEmail.slice(angleStart + 1, angleEnd).trim();
      }

      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': env.BREVO_API_KEY,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: options.toEmail, name: options.participantName }],
          subject,
          textContent: textBody,
          attachment: [
            {
              name: `Ticket-${options.registrationId}.pdf`,
              content: options.pdfBuffer.toString('base64'),
            },
          ],
        }),
      });

      const data: any = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return {
          success: false,
          error: data?.message || `Brevo API error (${resp.status})`,
        };
      }

      return {
        success: true,
        messageId: data?.messageId,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Unknown Brevo API error',
      };
    }
  }

  // 2. Fallback to SMTP (local dev / hosts that allow outbound SMTP ports)
  if (smtpTransporter) {
    try {
      const info = await smtpTransporter.sendMail({
        from: env.EMAIL_FROM || `E-Cell NIET <${env.SMTP_USER}>`,
        to: options.toEmail,
        subject,
        text: textBody,
        attachments: [
          {
            filename: `Ticket-${options.registrationId}.pdf`,
            content: options.pdfBuffer,
            contentType: 'application/pdf',
          }
        ]
      });

      return {
        success: true,
        messageId: info.messageId
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Unknown SMTP error'
      };
    }
  }

  // 2. If in mock or development mode with default test key, log and return simulated success
  if (!env.RESEND_API_KEY || env.RESEND_API_KEY.includes('mock') || env.RESEND_API_KEY === 're_mock_test_key') {
    console.log(`[Email Simulation] Sent ticket PDF to ${options.toEmail} for ${options.participantName} (${options.registrationId})`);
    return {
      success: true,
      messageId: `sim_${Date.now()}_${Math.random().toString(36).substring(7)}`
    };
  }

  // 3. Fallback to Resend API
  try {
    const data = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: [options.toEmail],
      subject,
      text: textBody,
      attachments: [
        {
          filename: `Ticket-${options.registrationId}.pdf`,
          content: options.pdfBuffer,
        }
      ]
    });

    if (data.error) {
      return { success: false, error: data.error.message };
    }

    return {
      success: true,
      messageId: data.data?.id
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Unknown Resend error'
    };
  }
}
