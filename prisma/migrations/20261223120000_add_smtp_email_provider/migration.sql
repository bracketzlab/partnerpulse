-- Add SMTP as a supported sender provider (env-managed via SMTP_* variables).
ALTER TYPE "EmailProvider" ADD VALUE 'SMTP';
