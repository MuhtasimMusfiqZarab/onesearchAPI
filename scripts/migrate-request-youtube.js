require('dotenv').config();

const { Client } = require('pg');

async function migrateRequestYoutube() {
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
  let transactionStarted = false;
  try {
    const duplicateUrls = await client.query(`
      SELECT "channel_url", COUNT(*)::integer AS count
      FROM "public"."youtube"
      GROUP BY "channel_url"
      HAVING COUNT(*) > 1
      ORDER BY "channel_url"
      LIMIT 20
    `);
    if (duplicateUrls.rows.length > 0) {
      const urls = duplicateUrls.rows
        .map(row => `${row.channel_url} (${row.count})`)
        .join(', ');
      throw new Error(
        `Duplicate YouTube channel_url values must be resolved before migration: ${urls}.`,
      );
    }

    await client.query(`
      ALTER TYPE "public"."request_status_enum"
      ADD VALUE IF NOT EXISTS 'completed'
    `);

    await client.query('BEGIN');
    transactionStarted = true;
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_youtube_channel_url"
      ON "public"."youtube" ("channel_url")
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS "public"."request_youtube" (
        "requestId" uuid NOT NULL,
        "youtubeId" uuid NOT NULL,
        CONSTRAINT "PK_request_youtube"
          PRIMARY KEY ("requestId", "youtubeId"),
        CONSTRAINT "FK_request_youtube_request"
          FOREIGN KEY ("requestId")
          REFERENCES "public"."request"("id")
          ON DELETE CASCADE,
        CONSTRAINT "FK_request_youtube_youtube"
          FOREIGN KEY ("youtubeId")
          REFERENCES "public"."youtube"("id")
          ON DELETE CASCADE
      )
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS "IDX_request_youtube_youtubeId"
      ON "public"."request_youtube" ("youtubeId")
    `);

    await client.query('COMMIT');
    transactionStarted = false;
    console.log(
      'Request-YouTube relation, channel_url uniqueness, and completed status are ready.',
    );
  } catch (error) {
    if (transactionStarted) {
      await client.query('ROLLBACK');
    }
    throw error;
  } finally {
    await client.end();
  }
}

migrateRequestYoutube().catch(error => {
  console.error('Failed to migrate request-YouTube relation:', error.message);
  process.exitCode = 1;
});
