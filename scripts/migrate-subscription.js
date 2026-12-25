require('dotenv').config();

const { Client } = require('pg');

async function migrateSubscription() {
  const requiredConfig = ['DB_HOST', 'DB_USER', 'DB_NAME'];
  const missingConfig = requiredConfig.filter(
    key => !process.env[key] || !process.env[key].trim(),
  );
  if (missingConfig.length > 0) {
    throw new Error(
      `Missing database configuration: ${missingConfig.join(', ')}.`,
    );
  }

  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl:
      process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });

  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      CREATE TABLE IF NOT EXISTS "public"."subscription" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "planName" character varying(20) NOT NULL,
        "status" character varying(20) NOT NULL,
        "durationMonths" integer NOT NULL,
        "creditsGranted" integer NOT NULL,
        "amountCents" integer NOT NULL,
        "checkoutSessionId" character varying(255) NOT NULL,
        "startsAt" TIMESTAMP NOT NULL,
        "expiresAt" TIMESTAMP NOT NULL,
        "userId" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "createdBy" character varying(36),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedBy" character varying(36),
        CONSTRAINT "PK_subscription_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_subscription_checkout_session"
          UNIQUE ("checkoutSessionId"),
        CONSTRAINT "CHK_subscription_plan"
          CHECK ("planName" IN ('Silver', 'Gold', 'Platinum')),
        CONSTRAINT "CHK_subscription_status"
          CHECK ("status" IN ('active', 'scheduled', 'expired')),
        CONSTRAINT "FK_subscription_user"
          FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE CASCADE
      )
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS "IDX_subscription_user_expiration"
      ON "public"."subscription" ("userId", "expiresAt")
    `);
    await client.query('COMMIT');
    console.log('Subscription table is ready.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

migrateSubscription().catch(error => {
  console.error('Failed to migrate subscription table:', error.message);
  process.exitCode = 1;
});
