# SecureID — Enterprise Identity & Access Management (IAM) System

SecureID is a multi-factor authentication (MFA) and registration system built with Node.js, Express, MongoDB, and modern vanilla JavaScript.

## Features

- 🔐 **Multi-Stage Registration Flow**: Name & Credentials → Email OTP Verification → Mobile SMS OTP Verification → MFA Setup.
- 📱 **Multi-Factor Authentication (MFA)**: Support for TOTP Authenticator Apps (Google Authenticator, Authy), SMS OTP, and Email OTP.
- ⏱️ **Real-Time Backend-Driven OTP Timers**: 3-minute challenge expiration, 30-second resend cooldowns, and remaining attempt counters.
- 🛡️ **Brute-Force & Lockout Protection**: 3 OTP attempts max per challenge; 5 failed password attempts result in a temporary 15-minute account lockout.
- 🔒 **Secure Session Management**: Server-side cookie sessions (`HttpOnly`, `SameSite`, `Secure` in production).
- 🔑 **JWT Access Tokens**: Stateless token issuance (`POST /api/token`) with Bearer token authentication on protected endpoints (`GET /api/protected`).
- 🎨 **Responsive Single Page Application (SPA)**: Unified layout supporting desktop card views and full-screen mobile viewports.
- ☁️ **Vercel Serverless Ready**: Configured with `vercel.json` for deployment.

---

## Technical Architecture & Tech Stack

- **Backend**: Node.js, Express.js, Mongoose (MongoDB Object Modeling), bcryptjs (Password & OTP hashing), express-session, jsonwebtoken.
- **Frontend**: Vanilla HTML5, CSS3, JavaScript (ES6+ State Machine), `qrcode.js` for client-side QR generation.
- **Security Principles**:
  - Hashed OTP storage (raw OTPs are never stored or returned in API responses).
  - Credentials and tokens are handled strictly over HTTP-only sessions or Authorization headers.
  - Zero `alert()` calls on frontend — all error and status notifications render inline or via unobtrusive toasts.

---

## API Endpoints Reference

### Authentication & Registration
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/register` | Initiates user registration and generates initial Email OTP challenge |
| `POST` | `/api/verify-email-otp` | Verifies 6-digit Email OTP and marks email as verified |
| `POST` | `/api/send-email-otp` | Re-sends or creates new Email OTP challenge |
| `POST` | `/api/send-sms-otp` | Sends 6-digit SMS OTP challenge (requires verified email) |
| `POST` | `/api/verify-sms-otp` | Verifies 6-digit SMS OTP, marks mobile as verified, enables MFA |
| `POST` | `/api/setup-mfa` | Generates TOTP secret & `otpauth://` QR URI for authenticator apps |
| `POST` | `/api/verify-mfa` | Verifies initial 6-digit TOTP authenticator code |

### Login & Session
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/login` | Authenticates email & password. Checks lockout; requires MFA if enabled |
| `POST` | `/api/verify-login-otp` | Verifies MFA code (email/SMS/authenticator) to initiate session |
| `GET`  | `/api/me` | Fetches currently authenticated session user profile |
| `POST` | `/api/logout` | Destroys current user session |

### JWT Authorization
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/token` | Issues a 15-minute JWT access token for active session |
| `GET`  | `/api/protected` | Protected endpoint requiring `Authorization: Bearer <token>` |

### Developer Utilities
| Method | Endpoint | Description |
|---|---|---|
| `GET`  | `/api/dev/otp/:challengeId` | Dev-only status inspector for active OTP challenges |

---

## Local Development Setup

### Prerequisites
- Node.js (v18+)
- MongoDB Atlas or local MongoDB instance

### Environment Configuration
Create a `.env` file inside the `backend` directory (refer to `.env.example`):
```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
NODE_ENV=development
SESSION_SECRET=your_session_secret_key
JWT_SECRET=your_jwt_secret_key
ALLOWED_ORIGINS=http://127.0.0.1:5500,http://localhost:5500,http://localhost:3000
```

### Running the Backend
```bash
cd backend
npm install
npm start
```
The server will start on `http://localhost:5000`.

### Running the Frontend
Open `frontend/index.html` using Live Server or serve statically via `npx serve frontend`.

---

## Simulated OTP Delivery
In development mode, generated OTPs are printed to the backend terminal stdout:
```text
================================
[SIMULATED EMAIL]
To: user@example.com
Challenge ID: c48291a1-9a72-4b2a-89bc-9921ab02ef12
OTP: 482913
Expires: 2026-08-25T10:30:00.000Z
================================
```
Copy the 6-digit OTP code directly into the frontend UI boxes to complete verification.

---

## Deployment

### Vercel Deployment
The repository includes a `vercel.json` file in the root directory configured for serverless backend deployment and static frontend serving:
- Backend: `/api/*` routed to `backend/server.js` (@vercel/node)
- Frontend: `/` routed to `frontend/index.html` (@vercel/static)

Set the environment variables (`MONGO_URI`, `SESSION_SECRET`, `JWT_SECRET`, `NODE_ENV=production`) in your Vercel Project Dashboard.
