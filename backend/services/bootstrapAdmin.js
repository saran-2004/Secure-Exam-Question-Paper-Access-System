'use strict';

/**
 * Creates the first admin on server start-up, so a fresh cloud deploy
 * (e.g. Render's free tier, which has no shell to run `npm run seed:admin`)
 * can be logged into straight away.
 *
 * Runs only when ADMIN_EMAIL and ADMIN_PASSWORD are set, and only creates the
 * account if NO admin exists yet. It never changes an existing user's password
 * or role, so it is safe to leave the variables set across restarts.
 */

const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { normalizeEmail, emailProblem, passwordProblems } = require('../utils/validators');

const PLACEHOLDER_PASSWORD = 'ChangeThis!Now2026';

async function bootstrapAdmin() {
  const rawEmail = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!rawEmail || !password) return;

  if (await User.exists({ role: 'admin' })) return;

  const email = normalizeEmail(rawEmail);
  const emailError = emailProblem(email, { enforceDomain: false });
  if (emailError) {
    console.error(`[bootstrap] ADMIN_EMAIL: ${emailError}. No admin created.`);
    return;
  }
  const problems = passwordProblems(password, email);
  if (problems.length) {
    console.error(`[bootstrap] ADMIN_PASSWORD requirements not met: ${problems.join(', ')}. No admin created.`);
    return;
  }
  if (password === PLACEHOLDER_PASSWORD && process.env.NODE_ENV === 'production') {
    console.error('[bootstrap] ADMIN_PASSWORD is still the .env.example placeholder. No admin created.');
    return;
  }

  if (await User.exists({ email })) {
    console.warn(`[bootstrap] ${email} already exists but no admin does. Run "npm run seed:admin" to promote it.`);
    return;
  }

  const name = (process.env.ADMIN_NAME || 'Administrator').trim();
  await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10), role: 'admin' });
  console.log(`[bootstrap] First admin account created: ${email}`);
}

module.exports = bootstrapAdmin;
