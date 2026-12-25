require('dotenv').config();

const { Client } = require('pg');

async function migrateChecklist() {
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
      CREATE TABLE IF NOT EXISTS "public"."checklist_item" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "userId" uuid NOT NULL,
        "platform" character varying(20) NOT NULL,
        "itemId" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_checklist_item_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_checklist_item_user_platform_item"
          UNIQUE ("userId", "platform", "itemId"),
        CONSTRAINT "CHK_checklist_item_platform"
          CHECK ("platform" IN ('Youtube', 'Linkedin', 'Google')),
        CONSTRAINT "FK_checklist_item_user"
          FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE CASCADE
      )
    `);
    await client.query('COMMIT');
    console.log('Checklist table is ready.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

migrateChecklist().catch(error => {
  console.error('Failed to migrate checklist table:', error.message);
  process.exitCode = 1;
});
