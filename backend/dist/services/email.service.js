"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendTicketEmail = sendTicketEmail;
const resend_1 = require("resend");
const env_js_1 = require("../config/env.js");
const resend = new resend_1.Resend(env_js_1.env.RESEND_API_KEY);
/**
 * Escapes HTML characters to prevent XSS in email bodies.
 */
function escapeHtml(text) {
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
async function sendTicketEmail(options) {
    const safeName = escapeHtml(options.participantName);
    const safeEvent = escapeHtml(options.eventName);
    const safeVenue = escapeHtml(options.venue);
    const safeDate = escapeHtml(options.eventDate);
    const safeRegId = escapeHtml(options.registrationId);
    // If in mock or development mode with default test key, log and return simulated success
    if (!env_js_1.env.RESEND_API_KEY || env_js_1.env.RESEND_API_KEY.includes('mock') || env_js_1.env.RESEND_API_KEY === 're_mock_test_key') {
        console.log(`[Email Simulation] Sent ticket PDF to ${options.toEmail} for ${options.participantName} (${options.registrationId})`);
        return {
            success: true,
            messageId: `sim_${Date.now()}_${Math.random().toString(36).substring(7)}`
        };
    }
    try {
        const data = await resend.emails.send({
            from: env_js_1.env.EMAIL_FROM,
            to: [options.toEmail],
            subject: `Your Entry Ticket for ${options.eventName} - [${options.registrationId}]`,
            html: `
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
      `,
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
    }
    catch (err) {
        return {
            success: false,
            error: err.message || 'Unknown Resend error'
        };
    }
}
