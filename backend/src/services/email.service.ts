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
        minute: '2-digit'
      });
    }
  } catch (e) {}
  const safeDate = escapeHtml(formattedDate);

  const subject = `Your Entry Ticket for ${options.eventName} - [${options.registrationId}]`;
  const html = `
        <div style="background-color: #040406; color: #ffffff; padding: 32px 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
          <div style="max-width: 540px; margin: 0 auto; background: #0e0e14; border: 1px solid #ff1f3d33; border-radius: 16px; padding: 32px; box-shadow: 0 10px 30px rgba(0,0,0,0.8);">
            
            <div style="border-bottom: 2px solid #ff1f3d; padding-bottom: 16px; margin-bottom: 24px;">
              <h2 style="color: #ff1f3d; margin: 0; font-size: 22px; letter-spacing: 1px;">NIET E-CELL</h2>
              <p style="color: #a1a1aa; font-size: 13px; margin: 4px 0 0 0;">Official Event Verification Engine</p>
            </div>

            <h1 style="color: #ffffff; font-size: 20px; margin: 0 0 16px 0;">Hello ${safeName},</h1>
            <p style="color: #d4d4d8; font-size: 15px; line-height: 1.6; margin: 0 0 20px 0;">
              Your registration for <strong>${safeEvent}</strong> is confirmed! Your official entry ticket with unique gate verification QR code is attached to this email.
            </p>

            <div style="background-color: #171720; border-radius: 12px; padding: 18px; margin-bottom: 24px; border: 1px solid #272736;">
              <p style="margin: 0 0 8px 0; font-size: 13px; color: #ff1f3d; font-weight: bold;">EVENT DETAILS</p>
              <p style="margin: 0 0 6px 0; font-size: 14px; color: #f4f4f5;"><strong>Registration ID:</strong> ${safeRegId}</p>
              <p style="margin: 0 0 6px 0; font-size: 14px; color: #f4f4f5;"><strong>Date & Time:</strong> ${safeDate}</p>
              <p style="margin: 0; font-size: 14px; color: #f4f4f5;"><strong>Venue:</strong> ${safeVenue}</p>
            </div>

            <div style="background: #2a0b10; border: 1px solid #ff1f3d; border-radius: 10px; padding: 14px; margin-bottom: 24px;">
              <p style="color: #ff8595; font-size: 13px; margin: 0; line-height: 1.5;">
                ⚡ <strong>Important Entry Instructions:</strong> Please keep the attached PDF handy or have the QR code ready on your phone when arriving at the entry desk.
              </p>
            </div>

            <p style="color: #71717a; font-size: 12px; margin: 24px 0 0 0; text-align: center; border-top: 1px solid #262630; padding-top: 16px;">
              Powered by NIET E-CELL Verification Engine &copy; ${new Date().getFullYear()}
            </p>
          </div>
        </div>
      `;

  // 1. Prefer Brevo HTTPS API (works on Railway & all cloud hosts where SMTP ports are blocked)
  if (env.BREVO_API_KEY) {
    try {
      const fromMatch = env.EMAIL_FROM.match(/^(?:"?([^"<]*)"?\s*)?<?([^<>]+@[^<>]+)>?$/);
      const senderName = (fromMatch?.[1] || '').trim() || 'E-Cell NIET';
      const senderEmail = (fromMatch?.[2] || env.EMAIL_FROM).trim();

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
          htmlContent: html,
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
        html,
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
      html,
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
