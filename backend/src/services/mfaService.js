const { generateSecret, generateSync, verifySync } = require("otplib");
const QRCode = require("qrcode");

/**
 * Generate or reuse a TOTP secret and create the QR code.
 *
 * IMPORTANT:
 * The same Base32 secret is used for:
 * - Google Authenticator QR
 * - Backend verification
 */
async function generateMfaSecret(email, existingSecret = null) {
    const secret = existingSecret
        ? String(existingSecret).replace(/\s/g, "").toUpperCase()
        : generateSecret();

    const cleanEmail = String(email || "user@example.com")
        .trim()
        .toLowerCase();

    const issuer = "SecureID";

    const otpauthUrl =
        `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(cleanEmail)}` +
        `?secret=${encodeURIComponent(secret)}` +
        `&issuer=${encodeURIComponent(issuer)}` +
        `&algorithm=SHA1` +
        `&digits=6` +
        `&period=30`;

    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
        errorCorrectionLevel: "M",
        margin: 2,
        width: 220
    });

    return {
        secret,
        otpauthUrl,
        qrDataUrl
    };
}

/**
 * Verify a Google Authenticator TOTP code.
 *
 * Configuration:
 * SHA1
 * 6 digits
 * 30 second period
 */
function verifyTotpCode(secret, code) {
    if (!secret || !code) {
        return false;
    }

    const cleanSecret = String(secret)
        .replace(/\s/g, "")
        .toUpperCase()
        .trim();

    const cleanCode = String(code)
        .replace(/\s|-/g, "")
        .trim();

    if (!/^\d{6}$/.test(cleanCode)) {
        return false;
    }

    try {
        const result = verifySync({
            token: cleanCode,
            secret: cleanSecret,

            // Allow one previous and one next 30-second period.
            // This accommodates small clock differences.
            epochTolerance: 30,

            algorithm: "sha1",
            digits: 6,
            period: 30
        });

        return Boolean(result && result.valid);
    } catch (error) {
        console.error("TOTP verification error:", error.message);
        return false;
    }
}

/**
 * Development helper.
 * This allows us to verify that the backend and secret generate
 * the same TOTP algorithm used by the authenticator application.
 */
function generateCurrentTotp(secret) {
    if (!secret) return null;

    try {
        return generateSync({
            secret,
            algorithm: "sha1",
            digits: 6,
            period: 30
        });
    } catch (error) {
        console.error("TOTP generation error:", error.message);
        return null;
    }
}

module.exports = {
    generateMfaSecret,
    verifyTotpCode,
    generateCurrentTotp
};